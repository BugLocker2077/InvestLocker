import {
  ArrowLeftRight,
  CalendarClock,
  CreditCard,
  Keyboard,
  LayoutDashboard,
  Play,
  Repeat,
  Shield,
  TrendingUp,
} from "lucide-react";
import { BrandLogo } from "@/components/brand/BrandLogo";
import { Badge, Button, Card } from "@/components/ui/primitives";
import type { PageId } from "@/types/finance";

interface GuidePageProps {
  onStartTour: () => void;
  onNavigate: (page: PageId) => void;
}

const GUIDE_SECTIONS: {
  title: string;
  page: PageId;
  icon: typeof LayoutDashboard;
  summary: string;
  bullets: string[];
}[] = [
  {
    title: "1. Resumo Mensal (Dashboard)",
    page: "dashboard",
    icon: LayoutDashboard,
    summary:
      "Visão consolidada do mês escolhido no seletor do topo, combinando avulsas, fixas e parcelas.",
    bullets: [
      "KPIs: Receitas, Despesas Totais (com quebra Avulsas / Fixas / Parcelas), Saldo e % Poupado.",
      "Gráficos opcionais em Configurações: Rosca de Despesas por Categoria, Composição Empilhada (Avulsas/Fixas/Parcelas) e Mini-Carteira de Investimentos.",
      "Mascote Companheiro (Locky, Athena ou BitPig): reage aos seus números reais no Dashboard e/ou flutuante no canto da tela.",
      "Em Configurações, troque temas, layouts (Executivo, Bento, Editorial) ou desative animações quando preferir.",
    ],
  },
  {
    title: "2. Lançamentos (Receitas & Despesas)",
    page: "transactions",
    icon: ArrowLeftRight,
    summary:
      "Registre receitas e gastos pontuais do dia a dia com filtro por mês, tipo e busca.",
    bullets: [
      "Use 'Nova Receita' ou 'Nova Despesa' ou pressione Ctrl+K e digite 'gasto 45,90 ifood'.",
      "Excluiu algo sem querer? Um aviso com botão 'Desfazer' aparece no canto inferior esquerdo.",
      "Valores são armazenados em centavos no SQLite local para evitar erros de arredondamento.",
    ],
  },
  {
    title: "3. Fixos & Recorrentes (Receitas e Despesas)",
    page: "recurring",
    icon: Repeat,
    summary:
      "Cadastre Salário, Vale Alimentação, assinaturas, aluguel e contas mensais contínuas.",
    bullets: [
      "Escolha entre Receita Fixa (Salário, VA, aluguel recebido) ou Despesa Fixa (assinaturas, aluguel, internet).",
      "Tudo que estiver ativo entra automaticamente no Resumo Mensal e na Projeção de até 60 meses.",
      "Ao cancelar um serviço ou encerrar uma renda, preencha o Mês de Fim para encerrar nos meses futuros sem perder o histórico.",
    ],
  },
  {
    title: "4. Parcelamentos & Projeção Mensal",
    page: "installments",
    icon: CreditCard,
    summary:
      "Controle compras parceladas e empréstimos com projeção automática até 60 meses.",
    bullets: [
      "Informe Valor Total, Nº de Parcelas e mês da 1ª parcela — o valor mensal e as datas são calculados automaticamente.",
      "Na aba Metas & Caixinhas, crie objetivos com prazo (Reserva, Viagem, Carro) e acompanhe quanto falta por mês.",
      "Na aba Projeção Mensal, acompanhe o fluxo futuro completo (Receitas, Avulsas, Fixas, Parcelas e Saldo).",
    ],
  },
  {
    title: "5. Investimentos, Cripto, Preço Médio & Proventos",
    page: "investments",
    icon: TrendingUp,
    summary:
      "5 sub-carteiras independentes (Valorização, Dividendos, FIIs, Renda Fixa e Cripto) + PM e calendário de proventos.",
    bullets: [
      "Cada sub-carteira fecha 100% de % Meta sozinha; a % Efetiva é redistribuída automaticamente apenas entre ativos com status 'Comprar'.",
      "Informe o Preço Médio (PM) no ativo para ver automaticamente o Lucro/Prejuízo real (R$ e %) por ativo e por sub-carteira.",
      "Na sub-carteira Cripto, digite BTC, ETH, SOL, USDT etc. para buscar a cotação ao vivo em BRL via Binance/CoinGecko.",
      "As cotações (BCB, Dólar, B3 e Cripto) atualizam automaticamente em segundo plano ao abrir o app (a cada 30 min) — você pode desligar em Configurações.",
      "Na aba Proventos, importe o Excel (.xlsx) ou CSV de Proventos da Área do Investidor B3, ou lance manualmente para ver o calendário mensal e maiores pagadores.",
      "Use a barra de filtros em cada sub-carteira para buscar por ticker/nome, filtrar por Status ou 'Abaixo do Teto' e ordenar os ativos.",
      "Digite um valor em 'Aporte (R$)' no Simulador para calcular quantas cotas comprar de cada ativo respeitando o Preço Teto.",
    ],
  },
  {
    title: "6. Segurança, Backup (.ilock) & Importadores",
    page: "settings",
    icon: Shield,
    summary:
      "Proteja seus dados localmente, importe extratos bancários/B3 e mantenha backups criptografados.",
    bullets: [
      "Ative o bloqueio por PIN/Senha (Argon2id) em Configurações e guarde sua Chave de Recuperação única (ILOCK-XXXX) para o caso de esquecer a senha.",
      "Se perder a senha e a chave, há uma opção de Reset de Emergência na tela de bloqueio (e você pode restaurar de um backup .ilock).",
      "Exporte ou restaure um backup completo .ilock (AES-256-GCM) para guardar na nuvem com segurança.",
      "Importe extratos bancários (.OFX — Nubank, Inter, Itaú, BB, BTG) com auto-categorização e proteção contra duplicatas.",
      "Importe sua Posição da Área do Investidor B3 (.CSV) para sincronizar quantidades e preços automaticamente.",
      "O app verifica automaticamente no GitHub Releases se há nova versão disponível ao abrir.",
    ],
  },
];

const SHORTCUTS = [
  { keys: "Ctrl + K", desc: "Abrir Paleta de Comandos (navegar, buscar ativo ou lançar gasto/receita por texto)" },
  { keys: "Alt + P", desc: "Ativar / desativar Modo Privacidade (oculta valores em R$ e percentuais)" },
  { keys: "Ctrl + L", desc: "Bloquear o Cofre imediatamente (quando o PIN/senha estiver ativado)" },
  { keys: "Clique Direito", desc: "Menu contextual em linhas de tabela (Editar / Status / Excluir) e atalhos globais" },
];

export function GuidePage({ onStartTour, onNavigate }: GuidePageProps) {
  return (
    <div className="mx-auto max-w-5xl space-y-6 pb-10">
      {/* Hero Banner with Interactive Tour CTA */}
      <div className="card-vault-hero card-padding flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-start gap-3.5">
          <BrandLogo size="lg" className="h-11 w-11 rounded-xl" />
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-[var(--text-primary)]">
                Guia Completo do InvestLocker
              </h2>
              <Badge tone="positive">100% Offline &amp; Privado</Badge>
            </div>
            <p className="mt-1 max-w-xl text-xs leading-relaxed text-[var(--text-secondary)]">
              Aprenda a usar cada módulo do app ou faça o <strong>Tour Interativo Guiado</strong>{" "}
              para percorrer todas as telas passo a passo com dicas práticas.
            </p>
          </div>
        </div>

        <Button onClick={onStartTour}>
          <Play className="h-4 w-4" />
          Iniciar Tour Interativo
        </Button>
      </div>

      {/* Keyboard Shortcuts Card */}
      <Card>
        <div className="mb-3 flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-[var(--accent)]" />
          <h3 className="text-sm font-semibold text-[var(--text-primary)]">
            Atalhos de Teclado
          </h3>
        </div>
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          {SHORTCUTS.map((s) => (
            <div
              key={s.keys}
              className="flex items-center justify-between gap-3 rounded-lg bg-[var(--bg-muted)]/60 px-3 py-2"
            >
              <span className="text-xs text-[var(--text-secondary)]">{s.desc}</span>
              <kbd className="font-num shrink-0 rounded border border-[var(--border-strong)] bg-[var(--bg-card)] px-2 py-0.5 text-[11px] font-semibold text-[var(--text-primary)]">
                {s.keys}
              </kbd>
            </div>
          ))}
        </div>
      </Card>

      {/* Module-by-module cards */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        {GUIDE_SECTIONS.map((sec) => {
          const Icon = sec.icon;
          return (
            <Card key={sec.title} className="flex flex-col justify-between">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                      <Icon className="h-4 w-4" />
                    </div>
                    <h3 className="text-sm font-semibold text-[var(--text-primary)]">
                      {sec.title}
                    </h3>
                  </div>
                </div>
                <p className="mt-2 text-xs text-[var(--text-secondary)]">
                  {sec.summary}
                </p>
                <ul className="mt-3 space-y-1.5 text-xs text-[var(--text-muted)]">
                  {sec.bullets.map((b) => (
                    <li key={b} className="flex gap-2">
                      <span className="text-[var(--accent)]">•</span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="mt-4 flex justify-end border-t border-[var(--border-subtle)] pt-3">
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => onNavigate(sec.page)}
                >
                  Abrir tela →
                </Button>
              </div>
            </Card>
          );
        })}
      </div>

      {/* Quick link to Projection */}
      <Card className="flex flex-wrap items-center justify-between gap-3 py-3">
        <div className="flex items-center gap-2.5 text-xs text-[var(--text-secondary)]">
          <CalendarClock className="h-4 w-4 text-[var(--accent)]" />
          <span>
            Quer visualizar seus próximos 12 a 60 meses com todas as fixas e parcelas projetadas?
          </span>
        </div>
        <Button variant="secondary" size="sm" onClick={() => onNavigate("projection")}>
          Ver Projeção Mensal
        </Button>
      </Card>
    </div>
  );
}
