# CHANGELOG

## 2026-12-23 (publicação no GitHub)

- **Decisão/alteração:** repositório público criado no GitHub como `wgrbiss-spec/opencode-go-guard` e branch `main` enviada (`push` com credencial apenas na requisição, sem token gravado no remote). Conteúdo remoto conferido via API (7 arquivos da raiz). Esta entrada registra a publicação; nenhum código alterado.
- **Motivo:** pedido do usuário para publicar o guard no GitHub após o preparo (anonimização, LICENSE, `git init`).
- **Arquivos afetados:** `opencode-go-guard-v0.2.0/CHANGELOG.md` (esta entrada); repositório remoto `wgrbiss-spec/opencode-go-guard` (branch `main`).
- **Limitações:** credencial usada na publicação foi exposta na conversa e deve ser revogada/rotacionada pelo usuário; pushes futuros exigem nova autenticação (`gh` ou token/SSH).

## 2026-12-23 (preparo para publicação no GitHub: caminhos anonimizados, LICENSE, git init)

- **Decisão/alteração:** preparo da pasta para publicação: (1) caminhos absolutos com o nome do usuário removidos — `README.md` passou a usar `~/.config/opencode/plugins/opencode-go-guard` e as duas menções históricas neste CHANGELOG passaram a `~`/`~/002/opencode_WORKSPACE`; (2) criado `LICENSE` (texto MIT correspondente ao campo `license` do `package.json`); (3) `git init` na pasta, branch `main` e arquivos no stage (`git add -A`, `node_modules` fora pelo `.gitignore`). Nenhum commit ainda: a máquina não tem `user.name`/`user.email` do usuário (sem `~/.gitconfig`; a única identidade encontrada em outro repo local é de terceiro e não foi usada). Criação do repositório remoto/push não executados: CLI `gh` não instalada nesta máquina.
- **Motivo:** pedido do usuário para fazer os itens de preparo para publicação no GitHub.
- **Arquivos afetados:** `opencode-go-guard-v0.2.0/README.md`, `opencode-go-guard-v0.2.0/CHANGELOG.md` (esta entrada e anonimizações), `opencode-go-guard-v0.2.0/LICENSE` (criado), `opencode-go-guard-v0.2.0/.git/` (criado pelo `git init`).
- **Limitações:** commit inicial e push pendentes — falta configurar `user.name`/`user.email` (ou informar nome/e-mail para `-c` pontual), criar o repositório `opencode-go-guard` no GitHub (interface web ou instalar o `gh`) e adicionar o remote. Linha de copyright da `LICENSE` usa “The opencode-go-guard contributors” como placeholder, ajustável ao nome desejado.

## 2026-12-23 (versão no nome da pasta: opencode-go-guard-v0.2.0)

- **Decisão/alteração:** pasta do projeto no workspace renomeada de `opencode-go-guard/` para `opencode-go-guard-v0.2.0/` (versão do `package.json`), via `mv`, seguindo o mesmo padrão aplicado ao `opencode-workspace-setter-v0.1.0`. Somente a pasta do workspace foi renomeada; a cópia instalada em `~/.config/opencode/plugins/opencode-go-guard/` (a que o config carrega) não foi tocada.
- **Motivo:** pedido do usuário para colocar a versão no nome da pasta também do guard.
- **Arquivos afetados:** `002/opencode_WORKSPACE/opencode-go-guard-v0.2.0/` (pasta renomeada), `002/opencode_WORKSPACE/opencode-go-guard-v0.2.0/CHANGELOG.md` (esta entrada).

## 2026-12-23 (workspace da sessão definido no OpenCode)

- **Decisão/alteração:** diretório de trabalho desta sessão do OpenCode movido de `~` para `~/002/opencode_WORKSPACE` (session move), de modo que novas sessões abertas a partir daqui partem do workspace real do usuário. Nenhum arquivo de código ou config alterado; apenas o diretório da sessão e este registro.
- **Motivo:** pedido do usuário para definir o workspace no OpenCode, evitando recriar a pasta de projeto na home.
- **Arquivos afetados:** `002/opencode_WORKSPACE/opencode-go-guard/CHANGELOG.md` (esta entrada); diretório da sessão (harness OpenCode, sem arquivo de projeto).

## 2026-12-23 (correção de workspace: pasta movida para ~/002/opencode_WORKSPACE)

- **Decisão/alteração:** pasta de projeto movida de `~/opencode-go-guard/` (criada assumindo a home como workspace) para `~/002/opencode_WORKSPACE/opencode-go-guard/`, após o usuário indicar que o workspace correto é `~/002/opencode_WORKSPACE`. Movimentação com `mv` (sem alteração de conteúdo): após a mudança, `node --check index.js` OK, `diff` do `index.js` contra o plugin instalado sem diferenças e origem removida. Demais limitações da entrada anterior seguem válidas.
- **Motivo:** correção do local da pasta de projeto para o workspace real informado pelo usuário.
- **Arquivos afetados:** `002/opencode_WORKSPACE/opencode-go-guard/` (pasta inteira movida: `index.js`, `package.json`, `package-lock.json`, `README.md`, `.gitignore`, `CHANGELOG.md` — esta entrada).

## 2026-12-23 (criação da pasta de projeto no workspace)

- **Decisão/alteração:** criada a pasta de projeto `~/opencode-go-guard/` no workspace, com cópia byte a byte de `index.js` e `package.json` do plugin local `~/.config/opencode/plugins/opencode-go-guard/` (diff conferido, sem alteração de lógica), mais `README.md` (documentação das proteções, opções e limitações já existentes no cabeçalho do código), `.gitignore` (`node_modules/`) e este `CHANGELOG.md`. `package-lock.json` copiado junto para reproduzir a instalação de `@opencode/plugin`; `node_modules/` não copiado. Nenhuma configuração do OpenCode alterada nesta etapa (o registro no `opencode.jsonc` continua apontando para a cópia em `~/.config/opencode/plugins/`).
- **Motivo:** pedido do usuário para criar uma pasta de projeto no workspace com as melhorias de proteções/retentativas do OpenCode Go, separada da cópia instalada em `~/.config/opencode/plugins/`.
- **Arquivos afetados:** `opencode-go-guard/index.js` (criado, cópia), `opencode-go-guard/package.json` (criado, cópia), `opencode-go-guard/package-lock.json` (criado, cópia), `opencode-go-guard/README.md` (criado), `opencode-go-guard/.gitignore` (criado), `opencode-go-guard/CHANGELOG.md` (criado, esta entrada).
- **Limitações:** pasta criada sem repositório Git e sem publicação (GitHub/npm não solicitados); a cópia instalada em `~/.config/opencode/plugins/opencode-go-guard/` permanece a versão em uso, independente desta pasta de projeto.
