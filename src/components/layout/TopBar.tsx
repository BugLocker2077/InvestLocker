import { ChevronLeft, ChevronRight, DollarSign, Eye, EyeOff, Lock, Search } from "lucide-react";
import { WindowControls } from "@/components/layout/WindowControls";
import { Button } from "@/components/ui/primitives";
import { MONTH_NAMES } from "@/lib/format";
import type { PageId } from "@/types/finance";

interface TopBarProps {
  activePage: PageId;
  year: number;
  month: number;
  onChangePeriod: (year: number, month: number) => void;
  privacyMode: boolean;
  onTogglePrivacy: () => void;
  onOpenCommandPalette: () => void;
  lockEnabled: boolean;
  onLockNow: () => void;
  usdRate?: number | null;
  onClickUsd: () => void;
}

const PAGE_TITLES: Record<PageId, { title: string; subtitle: string }> = {
  dashboard: {
    title: "Resumo Mensal",
    subtitle: "Visão consolidada do seu orçamento e parcelas",
  },
  transactions: {
    title: "Lançamentos",
    subtitle: "Receitas e despesas avulsas registradas",
  },
  recurring: {
    title: "Fixos & Recorrentes",
    subtitle: "Receitas e despesas mensais automáticas na projeção",
  },
  installments: {
    title: "Parcelamentos & Empréstimos",
    subtitle: "Compras parceladas com projeção automática mês a mês",
  },
  projection: {
    title: "Projeção Mensal",
    subtitle: "Histórico completo e fluxo futuro (lançamentos + fixas + parcelas)",
  },
  goals: {
    title: "Metas & Caixinhas",
    subtitle: "Objetivos financeiros com progresso visual e planejamento mensal",
  },
  investments: {
    title: "Carteira & Investimentos",
    subtitle: "5 sub-carteiras independentes (incl. Cripto), preço médio, proventos e simulador",
  },
  guide: {
    title: "Como Usar & Tour Interativo",
    subtitle: "Guia passo a passo de todas as telas, fórmulas e atalhos do InvestLocker",
  },
  settings: {
    title: "Configurações",
    subtitle: "Temas, estilos de layout, mercado, segurança, backup e atualizações",
  },
};

export function TopBar({
  activePage,
  year,
  month,
  onChangePeriod,
  privacyMode,
  onTogglePrivacy,
  onOpenCommandPalette,
  lockEnabled,
  onLockNow,
  usdRate,
  onClickUsd,
}: TopBarProps) {
  const meta = PAGE_TITLES[activePage];
  const showPeriodPicker =
    activePage !== "settings" &&
    activePage !== "investments" &&
    activePage !== "goals" &&
    activePage !== "guide";

  const stepMonth = (delta: number) => {
    const idx = year * 12 + (month - 1) + delta;
    const nextY = Math.floor(idx / 12);
    const nextM = ((idx % 12) + 12) % 12 + 1;
    onChangePeriod(nextY, nextM);
  };

  const goToday = () => {
    const now = new Date();
    onChangePeriod(now.getFullYear(), now.getMonth() + 1);
  };

  return (
    <header
      data-tauri-drag-region
      className="flex h-14 shrink-0 select-none items-center justify-between gap-4 border-b border-[var(--border-subtle)] bg-[var(--bg-sidebar)]/95 px-5 backdrop-blur-md"
    >
      <div data-tauri-drag-region className="min-w-0 flex-1">
        <h1
          data-tauri-drag-region
          className="truncate text-[15px] font-semibold tracking-tight text-[var(--text-primary)]"
        >
          {meta.title}
        </h1>
        <p
          data-tauri-drag-region
          className="hidden truncate text-[11px] text-[var(--text-muted)] sm:block"
        >
          {meta.subtitle}
        </p>
      </div>

      <div className="flex shrink-0 items-center gap-2">
        {/* Live USD/BRL Pill */}
        <button
          type="button"
          onClick={onClickUsd}
          title={
            usdRate
              ? "Cotação Dólar (USD/BRL) — clique para abrir Carteira / atualizar"
              : "Clique para atualizar cotações (Dólar + B3 + BCB)"
          }
          className="hidden items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 py-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--accent)] hover:text-[var(--text-primary)] xl:inline-flex cursor-pointer"
        >
          <DollarSign className="h-3 w-3 text-[var(--accent)]" />
          <span className="text-[var(--text-muted)]">USD</span>
          <span className="font-num font-semibold text-[var(--text-primary)]">
            {usdRate ? `R$ ${usdRate.toFixed(2).replace(".", ",")}` : "—"}
          </span>
        </button>

        {showPeriodPicker && (
          <>
            <div className="flex items-center rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] p-0.5">
              <button
                onClick={() => stepMonth(-1)}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                title="Mês anterior"
              >
                <ChevronLeft className="h-4 w-4" />
              </button>

              <select
                value={month}
                onChange={(e) => onChangePeriod(year, Number(e.target.value))}
                className="h-7 bg-transparent px-1.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                {MONTH_NAMES.map((name, i) => (
                  <option
                    key={name}
                    value={i + 1}
                    className="bg-[var(--bg-card)] text-[var(--text-primary)]"
                  >
                    {name}
                  </option>
                ))}
              </select>

              <select
                value={year}
                onChange={(e) => onChangePeriod(Number(e.target.value), month)}
                className="h-7 bg-transparent px-1.5 text-xs font-medium text-[var(--text-primary)] focus:outline-none cursor-pointer"
              >
                {[2025, 2026, 2027, 2028, 2029, 2030].map((y) => (
                  <option
                    key={y}
                    value={y}
                    className="bg-[var(--bg-card)] text-[var(--text-primary)]"
                  >
                    {y}
                  </option>
                ))}
              </select>

              <button
                onClick={() => stepMonth(1)}
                className="flex h-7 w-7 items-center justify-center rounded-md text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                title="Próximo mês"
              >
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>

            <Button variant="ghost" size="sm" onClick={goToday}>
              Hoje
            </Button>
          </>
        )}

        <Button
          variant="secondary"
          size="sm"
          onClick={onOpenCommandPalette}
          title="Paleta de comandos e lançamento rápido (Ctrl+K)"
          className="gap-1.5 text-xs text-[var(--text-secondary)]"
        >
          <Search className="h-3.5 w-3.5" />
          <span className="hidden md:inline">Buscar</span>
          <kbd className="rounded bg-[var(--bg-card)] px-1 py-0.5 text-[10px] text-[var(--text-muted)]">
            Ctrl+K
          </kbd>
        </Button>

        <Button
          variant="ghost"
          size="icon"
          onClick={onTogglePrivacy}
          title={privacyMode ? "Mostrar valores (Alt+P)" : "Ocultar valores (Alt+P)"}
        >
          {privacyMode ? (
            <EyeOff className="h-4 w-4 text-[var(--warning)]" />
          ) : (
            <Eye className="h-4 w-4" />
          )}
        </Button>

        {lockEnabled && (
          <Button
            variant="ghost"
            size="icon"
            onClick={onLockNow}
            title="Bloquear Cofre (Ctrl+L)"
          >
            <Lock className="h-4 w-4" />
          </Button>
        )}

        <WindowControls />
      </div>
    </header>
  );
}
