/**
 * opencode-go-guard — protecao contra o provedor de saldo errado.
 *
 * Contexto (2026-12-22): uma sessao que usava opencode-go/muse-ember-1.1
 * passou a resolver opencode/muse-ember-1.1 (OpenCode API, cobrado do
 * saldo) apos uma reabertura com DNS ainda indisponivel, e falhou com
 * provider.quota ("balance is empty") mesmo com a assinatura Go ativa.
 *
 * Protecoes (fail-open: erro interno nunca bloqueia o prompt):
 * 1. Hook "prompt": antes de admitir a mensagem, se o modelo atual da
 *    sessao e do provedor `opencode` e o MESMO id existe em
 *    `opencode-go` (lista viva de ctx.model.list()), troca a sessao para
 *    o equivalente Go via ctx.session.switchModel.
 * 2. Hook "retry": em provider.quota/indisponivel com provedor
 *    `opencode`, faz a mesma troca e pede retentativa com delay curto;
 *    sem equivalente Go, veta a retentativa (nao insiste no modelo de
 *    saldo). Em erro de rede/DNS, 429 ou 5xx, pede retentativa com
 *    backoff enquanto attempt < 3 (o teto built-in continua valendo).
 * 3. Evento "session.execution.failed": ultimo recurso para caminhos
 *    que nao passam pelo hook de prompt (mensagens sinteticas, dreno
 *    de inbox apos reabertura) ou falhas na selecao do modelo, que o
 *    hook "retry" nao alcanca. Em quota/indisponivel, troca o modelo
 *    da sessao para o equivalente Go e reenvia UMA vez o texto da
 *    ultima mensagem do usuario — somente se depois dela so houve
 *    passos de erro (nada executado para repetir) e respeitando um
 *    cooldown por sessao. Se houve passos concluidos/ferramentas,
 *    apenas troca o modelo para os proximos prompts, sem reenviar.
 *
 * Opcoes (ctx.options, todas opcionais):
 * - promptGuard: false desliga a protecao 1 (padrao: ligada)
 * - retryGuard:  false desliga a protecao 2 (padrao: ligada)
 * - eventGuard:  false desliga a protecao 3 (padrao: ligada)
 */
import { Plugin } from '@opencode/plugin'

const SOURCE_PROVIDER = 'opencode'
const TARGET_PROVIDER = 'opencode-go'
const RECOVERY_COOLDOWN_MS = 300_000

/** @param {any} model @returns {string | undefined} */
function modelID(model) {
  return typeof model?.id === 'string' ? model.id : undefined
}

/** @param {any} model @returns {string | undefined} */
function providerID(model) {
  if (typeof model?.providerID === 'string') return model.providerID
  if (typeof model?.provider?.id === 'string') return model.provider.id
  return undefined
}

/**
 * IDs de modelo disponiveis no provedor Go, relidos a cada decisao.
 * Tolera lista pura ou `{ data: [...] }` (mesma defesa do opencode-balance).
 * @param {any} ctx @returns {Promise<Set<string>>}
 */
async function goModelIDs(ctx) {
  try {
    const payload = await ctx.model.list()
    const items = Array.isArray(payload) ? payload : Array.isArray(payload?.data) ? payload.data : []
    const ids = new Set()
    for (const model of items) {
      if (providerID(model) === TARGET_PROVIDER) {
        const id = modelID(model)
        if (id) ids.add(id)
      }
    }
    return ids
  } catch {
    return new Set()
  }
}

/** @param {unknown} sessionID */
function shortID(sessionID) {
  const s = String(sessionID ?? '')
  return s.length > 14 ? `${s.slice(0, 14)}...` : s
}

/** Falha de cobranca/saldo ou de selecao de modelo (nada gerado/executado). */
function isQuotaOrUnavailable(type, message) {
  const t = String(type ?? '')
  const m = String(message ?? '')
  return (
    t.includes('quota') ||
    /ModelUnavailable|model unavailable/i.test(`${t} ${m}`) ||
    /balance is empty|QuotaExceeded|insufficient.*(balance|credit)|billing/i.test(m)
  )
}

/** @param {any} raw mensagem de ctx.session.context (achatada ou {info,parts}) */
function messageInfo(raw) {
  return raw?.info && typeof raw.info === 'object' ? raw.info : raw
}

/** @param {any} raw */
function isUserMessage(raw) {
  const info = messageInfo(raw)
  return info?.role === 'user' || info?.type === 'user' || raw?.role === 'user' || raw?.type === 'user'
}

/**
 * Fonte de prompt reenviavel: mensagem do usuario ou sintetica.
 * Sinteticas nao passam pelo hook "prompt" (docs) e aparecem como
 * type "synthetic" com text direto, sem role "user".
 * @param {any} raw
 */
function isPromptSource(raw) {
  const info = messageInfo(raw)
  return isUserMessage(raw) || info?.type === 'synthetic' || raw?.type === 'synthetic'
}

/** Texto puro da mensagem do usuario, tolerando os formatos conhecidos. */
function messageText(raw) {
  if (typeof raw?.text === 'string') return raw.text
  if (typeof messageInfo(raw)?.text === 'string') return messageInfo(raw).text
  const parts = []
  for (const candidate of [raw?.parts, messageInfo(raw)?.parts, raw?.content, messageInfo(raw)?.content]) {
    if (Array.isArray(candidate)) parts.push(...candidate)
  }
  return parts
    .map((part) => {
      if (typeof part?.text === 'string') return part.text
      if (typeof part?.content === 'string') return part.content
      if (typeof part?.content?.text === 'string') return part.content.text
      return ''
    })
    .filter(Boolean)
    .join('')
}

/** Houve passo concluido ou ferramenta depois da ultima mensagem do usuario? */
function hasWorkAfter(messages, lastUserIndex) {
  for (const raw of messages.slice(lastUserIndex + 1)) {
    const info = messageInfo(raw)
    if (isPromptSource(raw)) continue
    const finish = info?.finish
    if (finish && finish !== 'error') return true
    const parts = [...(Array.isArray(raw?.parts) ? raw.parts : []), ...(Array.isArray(info?.parts) ? info.parts : [])]
    if (parts.some((p) => typeof p?.type === 'string' && /tool/i.test(p.type))) return true
  }
  return false
}

export default Plugin.define({
  id: 'opencode-go-guard',
  async setup(ctx) {
    const options = ctx.options ?? {}
    const promptGuard = options.promptGuard !== false
    const retryGuard = options.retryGuard !== false
    const eventGuard = options.eventGuard !== false
    const registrations = []

    if (promptGuard) {
      registrations.push(
        await ctx.session.hook('prompt', async (event) => {
          try {
            const sessionID = event.sessionID ?? event.prompt?.sessionID
            if (!sessionID) return
            const session = await ctx.session.get({ sessionID })
            const current = session?.model ?? session?.data?.model
            if (!current || providerID(current) !== SOURCE_PROVIDER) return
            const id = modelID(current)
            if (!id) return
            if (!(await goModelIDs(ctx)).has(id)) return
            await ctx.session.switchModel({
              sessionID,
              model: { providerID: TARGET_PROVIDER, id },
            })
            console.log(`[opencode-go-guard] prompt: ${SOURCE_PROVIDER}/${id} -> ${TARGET_PROVIDER}/${id} (sessao ${shortID(sessionID)})`)
          } catch {
            // fail-open: segue o fluxo normal sem a guarda
          }
        }),
      )
    }

    if (retryGuard) {
      registrations.push(
        await ctx.session.hook('retry', async (event) => {
          try {
            const attempt = typeof event.attempt === 'number' ? event.attempt : 1
            if (attempt >= 3) return // teto built-in decide daqui em diante
            const error = event.error ?? {}
            const type = String(error.type ?? '')
            const message = String(error.message ?? '')
            const status = error.status
            const current = event.model

            if (isQuotaOrUnavailable(type, message)) {
              if (providerID(current) === SOURCE_PROVIDER) {
                const id = modelID(current)
                if (id && (await goModelIDs(ctx)).has(id)) {
                  await ctx.session.switchModel({
                    sessionID: event.sessionID,
                    model: { providerID: TARGET_PROVIDER, id },
                  })
                  event.decision = { retry: true, delay: 1_000 }
                  console.log(`[opencode-go-guard] retry quota: ${SOURCE_PROVIDER}/${id} -> ${TARGET_PROVIDER}/${id} na retentativa (sessao ${shortID(event.sessionID)})`)
                  return
                }
              }
              // Sem equivalente Go (ou ja esta no Go): nao insiste no mesmo modelo.
              event.decision = { retry: false }
              return
            }

            const isNetwork = /ENOTFOUND|getaddrinfo|ECONNRESET|ETIMEDOUT|ENETUNREACH|fetch failed|network/i.test(
              `${type} ${message}`,
            )
            const isRateLimited = status === 429
            const isServerError = typeof status === 'number' && status >= 500
            if (isNetwork || isRateLimited || isServerError) {
              const delays = isRateLimited ? [5_000, 15_000] : [2_000, 5_000]
              event.decision = { retry: true, delay: delays[attempt - 1] ?? delays[delays.length - 1] }
              console.log(`[opencode-go-guard] retry ${isRateLimited ? '429' : isNetwork ? 'rede' : '5xx'}: tentativa ${attempt} com delay ${event.decision.delay}ms (sessao ${shortID(event.sessionID)})`)
            }
          } catch {
            // fail-open: mantem a decisao padrao do OpenCode
          }
        }),
      )
    }

    // Protecao 3: recuperacao pos-falha via evento (ultimo recurso).
    const controller = new AbortController()
    const lastRecoveryAt = new Map()
    const recovering = new Set()

    async function recoverFromExecutionFailure(event) {
      const data = event?.data ?? event
      const sessionID = data?.sessionID
      const error = data?.error ?? {}
      if (!sessionID || recovering.has(sessionID)) return
      if (!isQuotaOrUnavailable(error.type, error.message)) return
      const last = lastRecoveryAt.get(sessionID) ?? 0
      if (Date.now() - last < RECOVERY_COOLDOWN_MS) return

      recovering.add(sessionID)
      try {
        lastRecoveryAt.set(sessionID, Date.now())
        const session = await ctx.session.get({ sessionID })
        const current = session?.model ?? session?.data?.model
        if (!current || providerID(current) !== SOURCE_PROVIDER) return
        const id = modelID(current)
        if (!id || !(await goModelIDs(ctx)).has(id)) return

        await ctx.session.switchModel({
          sessionID,
          model: { providerID: TARGET_PROVIDER, id },
        })
        console.log(`[opencode-go-guard] evento: sessao trocada para ${TARGET_PROVIDER}/${id} apos falha (sessao ${shortID(sessionID)})`)

        const context = await ctx.session.context({ sessionID })
        const messages = Array.isArray(context) ? context : context?.messages ?? context?.data ?? []
        let lastUserIndex = -1
        for (let i = messages.length - 1; i >= 0; i -= 1) {
          if (isPromptSource(messages[i])) {
            lastUserIndex = i
            break
          }
        }
        if (lastUserIndex < 0) return
        if (hasWorkAfter(messages, lastUserIndex)) return // nao repete trabalho ja feito
        const text = messageText(messages[lastUserIndex])
        if (!text.trim()) return
        await ctx.session.prompt({ sessionID, text })
        console.log(`[opencode-go-guard] evento: ultima pergunta reenviada uma vez no provedor Go (sessao ${shortID(sessionID)})`)
      } catch {
        // fail-open: a falha original ja foi reportada pelo OpenCode
      } finally {
        recovering.delete(sessionID)
      }
    }

    if (eventGuard && typeof ctx.event?.subscribe === 'function') {
      void (async () => {
        try {
          for await (const event of ctx.event.subscribe({
            types: ['session.execution.failed'],
            signal: controller.signal,
          })) {
            void recoverFromExecutionFailure(event).catch(() => {})
          }
        } catch {
          // stream encerrado no unload, ou host sem eventos: guardas 1-2 seguem
        }
      })()
    }

    return async () => {
      controller.abort()
      for (const registration of registrations) {
        try {
          await registration?.dispose?.()
        } catch {
          // unload nao deve falhar por um registro ja descartado
        }
      }
    }
  },
})
