# opencode-go-guard

Plugin local do OpenCode (servidor V2) que evita que uma sessão caia no provedor `opencode` (cobrado do saldo) quando o modelo equivalente existe no provedor `opencode-go` (assinatura Go).

Cenário que motivou o plugin (2026-12-22): uma sessão que usava `opencode-go/muse-ember-1.1` passou a resolver `opencode/muse-ember-1.1` após uma reabertura com DNS ainda indisponível, e falhou com `provider.quota` ("balance is empty") mesmo com a assinatura Go ativa.

## Proteções

Todas fail-open: erro interno do plugin nunca bloqueia o prompt.

1. **Hook `prompt`** — antes de admitir a mensagem, se o modelo da sessão é do provedor `opencode` e o mesmo ID existe em `opencode-go` (lista viva de `ctx.model.list()`), troca a sessão para o equivalente Go via `ctx.session.switchModel`.
2. **Hook `retry`** — em quota/indisponível no provedor `opencode`, faz a mesma troca e pede retentativa com delay de 1s; sem equivalente Go, veta a retentativa. Em erro de rede/DNS, 429 ou 5xx, pede retentativa com backoff enquanto `attempt < 3` (rede/5xx: 2s/5s; 429: 5s/15s), respeitando o teto built-in.
3. **Evento `session.execution.failed`** — último recurso para caminhos sem hook de prompt (mensagens sintéticas, dreno pós-reabertura) e falhas na seleção do modelo: em quota/indisponível, troca o modelo para o Go e reenvia uma única vez a última pergunta somente se nenhum passo concluído/ferramenta a seguiu, com cooldown de 5 min por sessão. Se houve trabalho, só troca o modelo para os próximos prompts.

A equivalência de modelos é dinâmica (`ctx.model.list()`, mesmo ID nos dois provedores), nunca uma lista fixa.

## Opções (`ctx.options`, todas opcionais)

- `promptGuard: false` — desliga a proteção 1 (padrão: ligada)
- `retryGuard: false` — desliga a proteção 2 (padrão: ligada)
- `eventGuard: false` — desliga a proteção 3 (padrão: ligada)

## Uso local

O plugin está registrado em `~/.config/opencode/opencode.jsonc` pelo caminho absoluto:

```jsonc
"~/.config/opencode/plugins/opencode-go-guard"
```

Em outra máquina, copie esta pasta e ajuste o caminho (ou publique em GitHub/npm e carregue pelo nome do pacote).

## Limitações conhecidas

- O ramo rede/429/5xx do hook `retry` foi implementado, mas não foi forçado ponta a ponta em teste (não derrubar rede/gateway de propósito); comprovados em teste real foram a guarda de prompt e a recuperação por evento em quota/indisponível.
- A corrida de DNS na partida não foi reproduzida de propósito; a mitigação é o modelo padrão Go no config + a guarda consultar o registry no momento do prompt. Retentar a carga de provedor no boot continua sendo comportamento do núcleo, não do plugin.
- A recuperação por evento pode deixar a pergunta duplicada visível na sessão — só ocorre no fallback e só quando nada foi executado após a pergunta original.
