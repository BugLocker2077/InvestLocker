<p align="center">
  <img src="./public/logo.svg" alt="InvestLocker Logo" width="84" height="84" />
</p>

<h1 align="center">InvestLocker</h1>

<p align="center">
  <strong>Cofre desktop 100% local, privado e open source para Finanças Pessoais, Projeção Mensal e Rebalanceamento de Investimentos.</strong>
</p>

<p align="center">
  <img alt="Tauri v2" src="https://img.shields.io/badge/Tauri-v2-24C8DB?style=flat-square&logo=tauri&logoColor=white" />
  <img alt="Rust" src="https://img.shields.io/badge/Rust-SQLite%20Local-000000?style=flat-square&logo=rust&logoColor=white" />
  <img alt="React + TypeScript" src="https://img.shields.io/badge/React%2019-TypeScript%20%2B%20Tailwind%20v4-38BDF8?style=flat-square&logo=react&logoColor=white" />
  <img alt="License AGPL-3.0" src="https://img.shields.io/badge/License-AGPL--3.0-10B981?style=flat-square" />
</p>

---

## Sobre o Projeto

O **InvestLocker** nasceu como um projeto pessoal de **aprendizado e autoaprimoramento** em desenvolvimento desktop moderno (**Tauri v2 + Rust + SQLite + React + TypeScript + Tailwind CSS v4**), partindo de uma planilha pessoal de finanças e investimentos e evoluindo para um aplicativo nativo leve (~4,4 MB no instalador Windows).

Apesar de ter foco em estudo e evolução contínua, o aplicativo já está **totalmente funcional para uso real no dia a dia**, rodando **100% offline e local-first** — sem servidor externo, sem cadastro, sem telemetria e sem assinatura.

> *Todas as capturas de tela abaixo utilizam exclusivamente **dados fictícios de demonstração**.*

---

## Capturas de Tela

### Resumo Mensal & Mascote Interativo
![Resumo Mensal — InvestLocker](./docs/screenshots/dashboard.png)

### Carteira de Investimentos & Indicadores (BCB / Dólar)
![Carteira & Alocação — InvestLocker](./docs/screenshots/investments.png)

### Simulador de Aporte com Preço Teto & Rebalanceamento
![Simulador de Aporte — InvestLocker](./docs/screenshots/simulator.png)

---

## Funcionalidades

### Orçamento & Fluxo de Caixa
- **Resumo Mensal Personalizável:** escolha entre **3 estilos de layout** (*Executivo Clássico*, *Bento Grid 12 colunas* e *Editorial Financeiro*) e **4 temas de cores** (*InvestLocker Signature*, *Editorial Warm*, *Minimal Clean* e *Pro Terminal*), podendo reordenar e ativar/desativar blocos e gráficos opcionais (*Rosca de Despesas*, *Composição Avulsas/Fixas/Parcelas* e *Mini-Carteira*).
- **Lançamentos (Receitas & Despesas):** filtros por mês/período, tipo e busca instantânea, com todos os valores armazenados em **centavos (`INTEGER`)** no SQLite para precisão absoluta e **Toast com "Desfazer"** ao excluir itens.
- **Despesas Fixas / Recorrentes:** cadastre assinaturas e custos mensais com mês de início e fim opcional (preservando todo o histórico passado ao cancelar um serviço).
- **Parcelamentos & Linha do Tempo de Alívio:** projeção automática mês a mês de compras parceladas e empréstimos, mostrando exatamente em qual mês cada dívida termina e quanto libera no orçamento.
- **Projeção Mensal (12 a 60 meses):** visão consolidada de avulsas + fixas + parcelas futuras.
- **Metas & Caixinhas:** crie objetivos financeiros (Reserva de Emergência, Viagem, Setup, etc.) com barra de progresso, prazo e cálculo de quanto guardar por mês.

### Investimentos & Mercado
- **4 Sub-carteiras 100% Independentes:** *Ações — Valorização*, *Ações — Dividendos*, *Fundos Imobiliários (FIIs)* e *Renda Fixa*. Cada aba fecha 100% de `% Meta` sozinha e redistribui `% Efetiva` automaticamente entre ativos com status `Comprar`.
- **Simulador de Aporte em Tempo Real:** informe quanto vai aportar (`R$`) e veja exatamente quantas cotas comprar de cada ativo respeitando `% Efetiva` e `Preço Teto`.
- **Alerta Global de Renda Fixa:** acompanha automaticamente quanto falta para atingir sua meta de Renda Fixa sobre o patrimônio total (padrão 10%, editável).
- **Cotações B3 + BCB + Dólar com Cache Offline:** busca Selic, CDI, IPCA e IGP-M direto da API oficial do Banco Central, Dólar (`USD/BRL`) sempre visível na TopBar e cotações + nome automático ao digitar o ticker (`BBAS3`, `KNCR11`, etc.) via Yahoo Finance ou token opcional da `brapi.dev`.

### Segurança ("Locker"), Importadores & Experiência Desktop
- **Bloqueio do Cofre (PIN / Senha com Argon2id):** tela de bloqueio opcional ao abrir o app, tranca rápida com `Ctrl+L`, **Chave de Recuperação única (`ILOCK-XXXX`)** e opção de **Reset de Emergência**.
- **Backup Criptografado (`.ilock`):** exportação e restauração completa do banco com **AES-256-GCM + Argon2id** em Rust puro.
- **Importadores 100% Locais:**
  - **Extrato Bancário (`.OFX`):** compatível com Nubank, Inter, Itaú, Bradesco, BB, Santander e BTG, com auto-categorização e **proteção contra duplicatas (`FITID`)**.
  - **Posição da Área do Investidor B3 (`.CSV`):** sincroniza quantidades e preços automaticamente.
  - **Planilha CSV (Excel / Google Sheets):** importação e exportação compatível com Excel PT-BR.
- **Atalhos & UI Nativa:** janela **Frameless** integrada, **Paleta de Comandos (`Ctrl+K`)** com lançamento rápido por texto (ex: `gasto 45,90 ifood`), **Modo Privacidade (`Alt+P`)**, **Menu de Contexto customizado** no botão direito, **Tour Interativo Guiado**, **Mascote Companheiro** (com Easter Egg escondido do criador!) e **checagem automática de atualizações** no GitHub Releases.

---

## Como Rodar Localmente (Desenvolvimento)

Pré-requisitos no Windows:
- **Node.js 20+**
- **Rust (`rustup`)** + **Visual Studio Build Tools** (`MSVC C++` + `Windows SDK`)

```powershell
npm install
npm run tauri dev
```

Para gerar o instalador Windows (`.exe` NSIS em Português-BR com seleção de diretório):
```powershell
npm run tauri build -- --bundles nsis
```

---

## Code Signing Policy (SignPath Foundation)

Free code signing provided by [SignPath.io](https://signpath.io/), certificate by [SignPath Foundation](https://signpath.org/).

- **Author, Committer & Reviewer:** [BugLocker](mailto:LostByteX@gmail.com) ([BugLocker2077](https://github.com/BugLocker2077))
- **Privacy Policy:** Veja [PRIVACY.md](./PRIVACY.md) — o InvestLocker é 100% local-first e não transmite nenhum dado financeiro ou pessoal do usuário.
- Todos os instaladores oficiais são construídos de forma reproduzível via GitHub Actions a partir de tags `v*` neste repositório público.

---

## Licença

Distribuído sob a licença **GNU Affero General Public License v3.0 (`AGPL-3.0-only`)**. Veja [LICENSE](./LICENSE) para mais detalhes.
