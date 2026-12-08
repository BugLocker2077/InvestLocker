# Política de Privacidade — InvestLocker

O **InvestLocker** foi projetado com arquitetura **100% local-first**:

- **Nenhum dado financeiro sai do seu computador:** lançamentos, despesas fixas, parcelamentos, posições de carteira, senhas/PINs e configurações ficam armazenados exclusivamente no banco SQLite local (`investlocker.db`).
- **Zero telemetria e zero rastreamento:** o aplicativo não coleta analytics, não envia logs remotos e não exige cadastro ou conta em nuvem.
- **Conexões de rede opcionais (somente sob demanda):**
  - Ao clicar em **Atualizar Cotações** ou buscar um ticker, o app consulta apenas APIs públicas de mercado (Banco Central do Brasil — SGS, Yahoo Finance e, opcionalmente, `brapi.dev` caso você informe seu próprio token). Nenhuma quantidade investida ou dado pessoal é enviado nessas requisições.
  - Ao clicar em **Verificar Atualizações**, o app consulta apenas os metadados públicos do GitHub Releases de `BugLocker2077/InvestLocker`.
- **Backups criptografados (`.ilock`):** gerados localmente com **Argon2id + AES-256-GCM** usando uma senha escolhida exclusivamente por você.
