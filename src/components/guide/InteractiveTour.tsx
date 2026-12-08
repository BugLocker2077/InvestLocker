import {
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Database,
  Search,
  Sparkles,
  X,
} from "lucide-react";
import { Badge, Button } from "@/components/ui/primitives";
import type { PageId } from "@/types/finance";

export interface TourStep {
  id: string;
  page: PageId;
  title: string;
  badge: string;
  body: string;
  tip: string;
  actionLabel?: string;
  actionType?: "demo" | "palette";
}

export const TOUR_STEPS: TourStep[] = [
  {
    id: "welcome",
    page: "dashboard",
    title: "Bem-vindo ao InvestLocker",
    badge: "Passo 1 de 8",
    body: "Este é o seu Resumo Mensal. Ele consolida automaticamente todas as receitas, despesas avulsas, despesas fixas e parcelas do mês escolhido lá no topo.",
    tip: "Se o banco ainda estiver vazio, clique no botão abaixo para carregar dados fictícios e ver os gráficos ganhando vida!",
    actionLabel: "Carregar Dados Demo",
    actionType: "demo",
  },
  {
    id: "transactions",
    page: "transactions",
    title: "Lançamentos (Receitas & Despesas)",
    badge: "Passo 2 de 8",
    body: "Registre aqui gastos e entradas pontuais (supermercado, salário, freelance, Pix). Você pode filtrar por mês ou ver todos os períodos e buscar por qualquer palavra.",
    tip: "Todos os valores são salvos em centavos (INTEGER) no SQLite local para evitar erros de arredondamento.",
  },
  {
    id: "recurring",
    page: "recurring",
    title: "Despesas Fixas / Recorrentes",
    badge: "Passo 3 de 8",
    body: "Cadastre assinaturas, aluguel, internet ou consórcios uma única vez. Basta definir o Mês de Início (e um Mês de Fim opcional) que o app inclui o custo automaticamente em todos os meses ativos.",
    tip: "Se cancelar uma assinatura no futuro, basta preencher o Mês de Fim — seu histórico passado continua intacto!",
  },
  {
    id: "installments",
    page: "installments",
    title: "Parcelamentos & Alívio de Parcelas",
    badge: "Passo 4 de 8",
    body: "Compras parceladas e empréstimos entram aqui com Valor Total, Número de Parcelas e mês da 1ª parcela. O InvestLocker projeta cada parcela e monta a Linha do Tempo de Alívio no Dashboard.",
    tip: "Assim você enxerga exatamente em qual mês sua despesa fixa vai cair e quanto dinheiro vai sobrar.",
  },
  {
    id: "projection",
    page: "projection",
    title: "Projeção Mensal (até 60 meses)",
    badge: "Passo 5 de 8",
    body: "A Projeção Mensal junta avulsas + fixas + parcelas futuras mês a mês, substituindo a aba 'Histórico Mensal' da planilha sem precisar arrastar fórmulas.",
    tip: "Use o seletor no canto superior direito para alternar entre 12, 24, 36 ou 60 meses à frente.",
  },
  {
    id: "investments",
    page: "investments",
    title: "4 Sub-carteiras & Simulador de Aporte",
    badge: "Passo 6 de 8",
    body: "Valorização, Dividendos, FIIs e Renda Fixa fecham 100% de % Meta de forma independente. Clique em 'Atualizar Cotações' para buscar B3 + Selic/CDI/IPCA/Dólar, e digite um valor em 'Aporte (R$)' para ver quantas cotas comprar respeitando o Preço Teto.",
    tip: "Ao adicionar um ativo, basta digitar o ticker (ex: BBAS3 ou KNCR11) que o app busca o nome e a cotação automaticamente! Clique no badge de Status na tabela para alternar entre Comprar / Aguardar / Evitar.",
  },
  {
    id: "command-palette",
    page: "dashboard",
    title: "Atalho Rápido (Ctrl+K)",
    badge: "Passo 7 de 8",
    body: "De qualquer tela do app, aperte Ctrl+K para abrir a Paleta de Comandos. Você pode navegar, buscar tickers ou lançar uma despesa digitando apenas: 'gasto 45,90 ifood' e apertando Enter.",
    tip: "Experimente clicar no botão abaixo para abrir o Ctrl+K agora mesmo!",
    actionLabel: "Testar Ctrl+K",
    actionType: "palette",
  },
  {
    id: "settings",
    page: "settings",
    title: "Temas, Segurança (.ilock) e Importadores",
    badge: "Passo 8 de 8",
    body: "Em Configurações você alterna entre os 4 temas e 3 layouts, ativa o bloqueio por PIN/Senha (Argon2id + Ctrl+L), importa extratos bancários (.OFX sem duplicatas), importa posição da B3 (.CSV), exporta backups criptografados (.ilock AES-256) e checa atualizações.",
    tip: "Dica final: aperte Alt+P a qualquer momento para ativar o Modo Privacidade e ocultar todos os valores em R$.",
  },
];

interface InteractiveTourProps {
  active: boolean;
  stepIndex: number;
  onStepChange: (nextIndex: number) => void;
  onClose: () => void;
  onLoadDemo: () => Promise<void>;
  onOpenPalette: () => void;
}

export function InteractiveTour({
  active,
  stepIndex,
  onStepChange,
  onClose,
  onLoadDemo,
  onOpenPalette,
}: InteractiveTourProps) {
  if (!active) return null;
  const step = TOUR_STEPS[stepIndex] ?? TOUR_STEPS[0];
  const isFirst = stepIndex === 0;
  const isLast = stepIndex === TOUR_STEPS.length - 1;

  return (
    <div className="fixed right-6 bottom-6 z-40 w-full max-w-md">
      <div className="card-vault-hero border-[var(--accent)] p-5 shadow-2xl">
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2">
            <Sparkles className="h-4 w-4 text-[var(--accent)]" />
            <Badge tone="positive">{step.badge}</Badge>
          </div>
          <button
            onClick={onClose}
            className="rounded-md p-1 text-[var(--text-muted)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            title="Fechar tour"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <h3 className="mt-2.5 text-sm font-bold text-[var(--text-primary)]">
          {step.title}
        </h3>
        <p className="mt-1.5 text-xs leading-relaxed text-[var(--text-secondary)]">
          {step.body}
        </p>

        <div className="mt-3 rounded-lg bg-[var(--bg-muted)]/70 px-3 py-2 text-[11px] leading-relaxed text-[var(--text-secondary)]">
          <span className="font-semibold text-[var(--accent)]">Dica: </span>
          {step.tip}
        </div>

        {step.actionLabel && step.actionType && (
          <div className="mt-3">
            <Button
              variant="secondary"
              size="sm"
              onClick={async () => {
                if (step.actionType === "demo") {
                  await onLoadDemo();
                } else if (step.actionType === "palette") {
                  onOpenPalette();
                }
              }}
            >
              {step.actionType === "demo" ? (
                <Database className="h-3.5 w-3.5" />
              ) : (
                <Search className="h-3.5 w-3.5" />
              )}
              {step.actionLabel}
            </Button>
          </div>
        )}

        {/* Progress dots + navigation */}
        <div className="mt-4 flex items-center justify-between border-t border-[var(--border-subtle)] pt-3">
          <div className="flex items-center gap-1">
            {TOUR_STEPS.map((s, i) => (
              <button
                key={s.id}
                onClick={() => onStepChange(i)}
                className="h-1.5 rounded-full transition-all cursor-pointer"
                style={{
                  width: i === stepIndex ? "18px" : "6px",
                  backgroundColor:
                    i === stepIndex ? "var(--accent)" : "var(--border-strong)",
                }}
                title={s.title}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {!isFirst && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => onStepChange(stepIndex - 1)}
              >
                <ArrowLeft className="h-3.5 w-3.5" />
                Anterior
              </Button>
            )}
            {!isLast ? (
              <Button size="sm" onClick={() => onStepChange(stepIndex + 1)}>
                Próximo
                <ArrowRight className="h-3.5 w-3.5" />
              </Button>
            ) : (
              <Button size="sm" onClick={onClose}>
                <CheckCircle2 className="h-3.5 w-3.5" />
                Concluir Tour
              </Button>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
