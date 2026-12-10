import { useEffect, useState } from "react";
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarCheck2,
  ChevronRight,
  PiggyBank,
  ShieldCheck,
  Sparkles,
  Wallet,
} from "lucide-react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { MascotAvatar } from "@/components/mascot/MascotAvatar";
import { MASCOT_META, type MascotSpeech } from "@/components/mascot/mascotEngine";
import { Badge, Button, Card } from "@/components/ui/primitives";
import { formatCents, formatMonthYear, formatPercent } from "@/lib/format";
import type {
  DashboardStyleId,
  DashboardWidgetConfig,
  InstallmentReliefItem,
  InvestmentAsset,
  MascotCharacterId,
  MascotModeId,
  MonthlyHistoryPoint,
  MonthlySummary,
} from "@/types/finance";

interface DashboardPageProps {
  year: number;
  month: number;
  summary: MonthlySummary;
  history: MonthlyHistoryPoint[];
  reliefItems: InstallmentReliefItem[];
  assets: InvestmentAsset[];
  fixedIncomeTargetPct: number;
  privacyMode: boolean;
  dashboardStyle: DashboardStyleId;
  widgets: DashboardWidgetConfig[];
  mascotCharacter: MascotCharacterId;
  mascotMode: MascotModeId;
  mascotSpeeches: MascotSpeech[];
  animationsEnabled: boolean;
  onLoadDemo: () => void;
  onOpenSettings: () => void;
  onOpenInvestments: () => void;
}

const CHART_PALETTE = [
  "#10b981",
  "#3b82f6",
  "#f59e0b",
  "#8b5cf6",
  "#f43f5e",
  "#06b6d4",
  "#ec4899",
  "#64748b",
];

export function DashboardPage({
  year,
  month,
  summary,
  history,
  reliefItems,
  assets,
  fixedIncomeTargetPct,
  privacyMode,
  dashboardStyle,
  widgets,
  mascotCharacter,
  mascotMode,
  mascotSpeeches,
  animationsEnabled,
  onLoadDemo,
  onOpenSettings,
  onOpenInvestments,
}: DashboardPageProps) {
  const [speechIdx, setSpeechIdx] = useState(0);
  const orderedWidgets = [...widgets].sort((a, b) => a.order - b.order);
  const isVisible = (id: DashboardWidgetConfig["id"]) =>
    widgets.find((w) => w.id === id)?.visible ?? false;
  const showDashboardMascot =
    (mascotMode === "dashboard" || mascotMode === "both") && isVisible("mascot");

  // Auto-rotate mascot tips every 14s
  useEffect(() => {
    if (!showDashboardMascot || !animationsEnabled || mascotSpeeches.length <= 1) {
      return;
    }
    const timer = window.setInterval(() => {
      setSpeechIdx((i) => (i + 1) % mascotSpeeches.length);
    }, 14000);
    return () => window.clearInterval(timer);
  }, [showDashboardMascot, animationsEnabled, mascotSpeeches.length]);

  const isEmpty =
    summary.totalIncomeCents === 0 &&
    summary.totalExpenseCents === 0 &&
    summary.overallIncomeCents === 0 &&
    summary.overallExpenseCents === 0;

  const chartData = history.map((h) => ({
    label: h.label,
    receitas: h.incomeCents / 100,
    despesas: h.expenseCents / 100,
    avulsas: h.variableExpenseCents / 100,
    fixas: h.fixedCents / 100,
    parcelas: h.installmentCents / 100,
    saldo: h.balanceCents / 100,
  }));

  const expenseDonutData = summary.expensesByCategory.map((c, i) => ({
    name: c.category,
    value: c.totalCents / 100,
    color: CHART_PALETTE[i % CHART_PALETTE.length],
  }));

  const portfolioDonutData = [
    { id: "acoes_valorizacao", name: "Valorização", color: "#3b82f6" },
    { id: "acoes_dividendos", name: "Dividendos", color: "#10b981" },
    { id: "fiis", name: "FIIs", color: "#8b5cf6" },
    { id: "renda_fixa", name: "Renda Fixa", color: "#f59e0b" },
    { id: "cripto", name: "Cripto", color: "#06b6d4" },
  ]
    .map((p) => ({
      ...p,
      cents: assets
        .filter((a) => a.portfolio === p.id)
        .reduce((acc, a) => acc + Math.round(a.currentPriceCents * a.quantity), 0),
    }))
    .map((p) => ({ ...p, value: p.cents / 100 }));

  const totalWealthCents = portfolioDonutData.reduce((s, p) => s + p.cents, 0);
  const fixedIncomeCents =
    portfolioDonutData.find((p) => p.id === "renda_fixa")?.cents ?? 0;
  const missingFixedCents = Math.max(
    0,
    Math.round(totalWealthCents * fixedIncomeTargetPct) - fixedIncomeCents,
  );

  const renderMascotCard = (key: string) => {
    if (!showDashboardMascot || mascotSpeeches.length === 0) return null;
    const current = mascotSpeeches[speechIdx % mascotSpeeches.length];
    const meta = MASCOT_META[mascotCharacter];
    const badgeTone =
      current.mood === "angry"
        ? "negative"
        : current.mood === "worried"
          ? "warning"
          : "positive";

    return (
      <div
        key={key}
        className="card-vault-hero card-padding flex min-h-[112px] flex-wrap items-center justify-between gap-4"
      >
        <div className="flex min-w-0 flex-1 items-center gap-4">
          <button
            type="button"
            onClick={() =>
              mascotSpeeches.length > 1 &&
              setSpeechIdx((i) => (i + 1) % mascotSpeeches.length)
            }
            title="Clique no mascote para ver outra dica"
            className="shrink-0 rounded-xl transition-transform hover:scale-105 active:scale-95 cursor-pointer"
          >
            <MascotAvatar character={mascotCharacter} mood={current.mood} size={66} />
          </button>
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-bold text-[var(--text-primary)]">
                {meta.name}
              </span>
              <span className="text-[11px] text-[var(--text-muted)]">
                • {meta.role}
              </span>
              <Badge tone={badgeTone}>{current.badge}</Badge>
            </div>
            <div className="mt-1 truncate text-sm font-semibold text-[var(--text-primary)]">
              {current.title}
            </div>
            <p className="mt-0.5 line-clamp-2 min-h-[2.25rem] max-w-2xl text-xs leading-relaxed text-[var(--text-secondary)]">
              {current.message}
            </p>
          </div>
        </div>

        {mascotSpeeches.length > 1 && (
          <Button
            variant="secondary"
            size="sm"
            className="shrink-0"
            onClick={() => setSpeechIdx((i) => (i + 1) % mascotSpeeches.length)}
          >
            Próxima dica ({(speechIdx % mascotSpeeches.length) + 1}/{mascotSpeeches.length})
            <ChevronRight className="h-3.5 w-3.5" />
          </Button>
        )}
      </div>
    );
  };

  const renderExpenseDonutCard = (key: string) => (
    <Card key={key}>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Rosca de Despesas por Categoria
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Distribuição visual do mês ({formatMonthYear(year, month)})
          </p>
        </div>
        <span className="font-num text-xs font-bold text-[var(--danger)]">
          {formatCents(summary.totalExpenseCents, privacyMode)}
        </span>
      </div>
      {expenseDonutData.length === 0 ? (
        <p className="py-10 text-center text-xs text-[var(--text-muted)]">
          Sem despesas registradas neste mês.
        </p>
      ) : (
        <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
          <div className="h-48 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={expenseDonutData}
                  dataKey="value"
                  nameKey="name"
                  innerRadius={48}
                  outerRadius={76}
                  paddingAngle={2}
                >
                  {expenseDonutData.map((d) => (
                    <Cell key={d.name} fill={d.color} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{
                    backgroundColor: "var(--bg-card)",
                    borderColor: "var(--border-strong)",
                    borderRadius: "0.625rem",
                    color: "var(--text-primary)",
                    fontSize: "12px",
                  }}
                  formatter={(v: number) =>
                    formatCents(Math.round(v * 100), privacyMode)
                  }
                />
              </PieChart>
            </ResponsiveContainer>
          </div>
          <div className="space-y-2">
            {expenseDonutData.slice(0, 6).map((d) => (
              <div key={d.name} className="flex items-center justify-between text-xs">
                <span className="flex items-center gap-2 truncate text-[var(--text-primary)]">
                  <span
                    className="h-2.5 w-2.5 shrink-0 rounded-full"
                    style={{ backgroundColor: d.color }}
                  />
                  <span className="truncate">{d.name}</span>
                </span>
                <span className="font-num text-[var(--text-secondary)]">
                  {formatCents(Math.round(d.value * 100), privacyMode)}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </Card>
  );

  const renderExpenseBreakdownCard = (key: string) => (
    <Card key={key}>
      <div className="mb-3 flex items-center justify-between">
        <div>
          <h2 className="text-sm font-semibold text-[var(--text-primary)]">
            Composição das Despesas (Avulsas vs Fixas vs Parcelas)
          </h2>
          <p className="text-xs text-[var(--text-muted)]">
            Veja o peso de cada tipo de gasto ao longo de 12 meses
          </p>
        </div>
      </div>
      <div className="h-52 w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
            <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
            <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
            <YAxis tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => (privacyMode ? "••" : `R$${v}`)} />
            <Tooltip
              contentStyle={{
                backgroundColor: "var(--bg-card)",
                borderColor: "var(--border-strong)",
                borderRadius: "0.625rem",
                color: "var(--text-primary)",
                fontSize: "12px",
              }}
              formatter={(v: number, name: string) => [
                formatCents(Math.round(v * 100), privacyMode),
                name === "avulsas" ? "Avulsas" : name === "fixas" ? "Fixas" : "Parcelas",
              ]}
            />
            <Bar dataKey="avulsas" stackId="a" fill="#f43f5e" maxBarSize={26} />
            <Bar dataKey="fixas" stackId="a" fill="#8b5cf6" maxBarSize={26} />
            <Bar dataKey="parcelas" stackId="a" fill="#f59e0b" radius={[4, 4, 0, 0]} maxBarSize={26} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </Card>
  );

  const renderPortfolioDonutCard = (key: string) => {
    const activePie = portfolioDonutData.filter((d) => d.value > 0);
    return (
      <Card key={key}>
        <div className="mb-3 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-[var(--text-primary)]">
              Mini-Carteira de Investimentos
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              {missingFixedCents > 0
                ? `Faltam ${formatCents(missingFixedCents, privacyMode)} em Renda Fixa (meta ${(fixedIncomeTargetPct * 100).toFixed(0)}%)`
                : `Patrimônio total alocado nas 4 sub-carteiras`}
            </p>
          </div>
          <Button variant="ghost" size="sm" onClick={onOpenInvestments}>
            Abrir Carteira →
          </Button>
        </div>

        {activePie.length === 0 ? (
          <p className="py-10 text-center text-xs text-[var(--text-muted)]">
            Nenhum ativo com posição cadastrada ainda.
          </p>
        ) : (
          <div className="grid grid-cols-1 items-center gap-3 sm:grid-cols-2">
            <div className="h-48 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={activePie}
                    dataKey="value"
                    nameKey="name"
                    innerRadius={48}
                    outerRadius={76}
                    paddingAngle={3}
                  >
                    {activePie.map((d) => (
                      <Cell key={d.id} fill={d.color} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-strong)",
                      borderRadius: "0.625rem",
                      color: "var(--text-primary)",
                      fontSize: "12px",
                    }}
                    formatter={(v: number) =>
                      formatCents(Math.round(v * 100), privacyMode)
                    }
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-2">
              <div className="border-b border-[var(--border-subtle)] pb-2">
                <div className="text-[11px] text-[var(--text-muted)]">Patrimônio Total</div>
                <div className="font-num text-lg font-bold text-[var(--accent)]">
                  {formatCents(totalWealthCents, privacyMode)}
                </div>
              </div>
              {portfolioDonutData.map((d) => (
                <div key={d.id} className="flex items-center justify-between text-xs">
                  <span className="flex items-center gap-2 text-[var(--text-primary)]">
                    <span
                      className="h-2.5 w-2.5 rounded-full"
                      style={{ backgroundColor: d.color }}
                    />
                    {d.name}
                  </span>
                  <span className="font-num text-[var(--text-secondary)]">
                    {formatCents(d.cents, privacyMode)}
                  </span>
                </div>
              ))}
            </div>
          </div>
        )}
      </Card>
    );
  };

  const committedPct =
    summary.totalIncomeCents > 0
      ? Math.min(
          100,
          Math.round((summary.totalExpenseCents / summary.totalIncomeCents) * 100),
        )
      : summary.totalExpenseCents > 0
        ? 100
        : 0;

  // Previous month comparison from history window
  const prevMonthPoint = (() => {
    const prevIdx = year * 12 + (month - 1) - 1;
    const py = Math.floor(prevIdx / 12);
    const pm = ((prevIdx % 12) + 12) % 12 + 1;
    return history.find((h) => h.year === py && h.month === pm) ?? null;
  })();

  const calcDeltaPct = (curr: number, prev: number | undefined): number | null => {
    if (prev == null || prev <= 0 || curr === prev) return null;
    return ((curr - prev) / prev) * 100;
  };

  const incomeDeltaPct = calcDeltaPct(
    summary.totalIncomeCents,
    prevMonthPoint?.incomeCents,
  );
  const expenseDeltaPct = calcDeltaPct(
    summary.totalExpenseCents,
    prevMonthPoint?.expenseCents,
  );

  const renderDeltaBadge = (delta: number | null, invertGood = false) => {
    if (delta === null || privacyMode) return null;
    const up = delta > 0;
    const good = invertGood ? !up : up;
    return (
      <span
        className="font-num ml-1.5 inline-flex items-center rounded px-1.5 py-0.5 text-[10px] font-semibold"
        style={{
          backgroundColor: good ? "var(--accent-soft)" : "var(--danger-soft)",
          color: good ? "var(--accent)" : "var(--danger)",
        }}
      >
        {up ? "↑" : "↓"} {Math.abs(delta).toFixed(0)}% vs mês ant.
      </span>
    );
  };

  const emptyBanner = isEmpty ? (
    <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-dashed border-[var(--border-strong)] bg-[var(--bg-card)] p-4">
      <div className="flex items-center gap-3">
        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
          <Sparkles className="h-4 w-4" />
        </div>
        <div>
          <div className="text-sm font-semibold text-[var(--text-primary)]">
            Seu cofre local está pronto!
          </div>
          <div className="text-xs text-[var(--text-muted)]">
            Cadastre seus lançamentos ou carregue dados fictícios para testar os temas e layouts.
          </div>
        </div>
      </div>
      <div className="flex items-center gap-2">
        <Button variant="secondary" size="sm" onClick={onOpenSettings}>
          Testar Estilos
        </Button>
        <Button size="sm" onClick={onLoadDemo}>
          Carregar Demo
        </Button>
      </div>
    </div>
  ) : null;

  /* =========================================================
     STYLE 1: BENTO GRID COFRE (Respeita a ordem de widgets!)
     ========================================================= */
  if (dashboardStyle === "bento") {
    const renderBentoWidget = (w: DashboardWidgetConfig) => {
      if (!w.visible) return null;
      switch (w.id) {
        case "mascot":
          return renderMascotCard(w.id);
        case "expense_donut":
          return renderExpenseDonutCard(w.id);
        case "expense_breakdown_chart":
          return renderExpenseBreakdownCard(w.id);
        case "portfolio_donut":
          return renderPortfolioDonutCard(w.id);
        case "kpis":
          return (
            <section key={w.id} className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <div className="card-vault-hero card-padding flex flex-col justify-between lg:col-span-6">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="inline-flex items-center gap-1.5 rounded-full bg-[var(--accent-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--accent)]">
                      <ShieldCheck className="h-3.5 w-3.5" />
                      Balanço de {formatMonthYear(year, month)}
                    </div>
                    <div
                      className="font-num mt-4 text-4xl font-bold tracking-tight"
                      style={{
                        color:
                          summary.balanceCents >= 0
                            ? "var(--text-primary)"
                            : "var(--danger)",
                      }}
                    >
                      {formatCents(summary.balanceCents, privacyMode)}
                    </div>
                    <p className="mt-1 text-xs text-[var(--text-muted)]">
                      {summary.balanceCents >= 0
                        ? `Você poupou ${formatPercent(summary.savingsRate, privacyMode)} da sua renda neste mês.`
                        : "Suas despesas ultrapassaram a receita registrada no período."}
                    </p>
                  </div>
                  <div className="text-right">
                    <div className="text-[11px] text-[var(--text-muted)]">
                      Taxa de Poupança
                    </div>
                    <div className="font-num mt-0.5 text-xl font-bold text-[var(--accent)]">
                      {formatPercent(summary.savingsRate, privacyMode)}
                    </div>
                  </div>
                </div>
                <div className="mt-5">
                  <div className="mb-1.5 flex items-center justify-between text-[11px]">
                    <span className="text-[var(--text-secondary)]">
                      Comprometimento da renda
                    </span>
                    <span className="font-num font-semibold text-[var(--text-primary)]">
                      {privacyMode ? "••%" : `${committedPct}%`}
                    </span>
                  </div>
                  <div className="h-2 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${committedPct}%`,
                        backgroundColor:
                          committedPct > 85 ? "var(--danger)" : "var(--accent)",
                      }}
                    />
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:col-span-6">
                <Card className="flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Entradas
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                      <ArrowUpRight className="h-4 w-4" />
                    </span>
                  </div>
                  <div>
                    <div className="font-num mt-3 text-2xl font-bold text-[var(--accent)]">
                      {formatCents(summary.totalIncomeCents, privacyMode)}
                    </div>
                    <div className="mt-1">{renderDeltaBadge(incomeDeltaPct, false)}</div>
                    <div className="mt-2 space-y-1 border-t border-[var(--border-subtle)] pt-2">
                      {summary.incomesByCategory.slice(0, 2).map((c) => (
                        <div
                          key={c.category}
                          className="flex justify-between text-[11px] text-[var(--text-muted)]"
                        >
                          <span className="truncate">{c.category}</span>
                          <span className="font-num">
                            {formatCents(c.totalCents, privacyMode)}
                          </span>
                        </div>
                      ))}
                      {summary.incomesByCategory.length === 0 && (
                        <span className="text-[11px] text-[var(--text-muted)]">
                          Sem entradas no mês
                        </span>
                      )}
                    </div>
                  </div>
                </Card>

                <Card className="flex flex-col justify-between">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-medium text-[var(--text-secondary)]">
                      Saídas Totais
                    </span>
                    <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-[var(--danger-soft)] text-[var(--danger)]">
                      <ArrowDownRight className="h-4 w-4" />
                    </span>
                  </div>
                  <div>
                    <div className="font-num mt-3 text-2xl font-bold text-[var(--danger)]">
                      {formatCents(summary.totalExpenseCents, privacyMode)}
                    </div>
                    <div className="mt-1">{renderDeltaBadge(expenseDeltaPct, true)}</div>
                    <div className="mt-2 space-y-1 border-t border-[var(--border-subtle)] pt-2 text-[11px] text-[var(--text-muted)]">
                      <div className="flex justify-between">
                        <span>Avulsas</span>
                        <span className="font-num">
                          {formatCents(summary.variableExpenseCents, privacyMode)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span>Fixas + Parcelas</span>
                        <span className="font-num">
                          {formatCents(
                            summary.fixedExpenseCents + summary.installmentExpenseCents,
                            privacyMode,
                          )}
                        </span>
                      </div>
                    </div>
                  </div>
                </Card>
              </div>
            </section>
          );
        case "trend_chart":
          return (
            <Card key={w.id} className="flex h-full flex-col justify-between">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Fluxo Mensal &amp; Projeção
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Evolução de receitas, despesas e saldo
                  </p>
                </div>
                <Badge tone="neutral">12 meses</Badge>
              </div>
              <div className="h-64 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                    <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
                    <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => (privacyMode ? "••" : `R$${v}`)} />
                    <Tooltip
                      contentStyle={{
                        backgroundColor: "var(--bg-card)",
                        borderColor: "var(--border-strong)",
                        borderRadius: "0.75rem",
                        color: "var(--text-primary)",
                        fontSize: "12px",
                      }}
                      formatter={(value: number, name: string) => [
                        formatCents(Math.round(value * 100), privacyMode),
                        name === "receitas" ? "Receitas" : name === "despesas" ? "Despesas" : "Saldo",
                      ]}
                    />
                    <Bar dataKey="receitas" fill="var(--accent)" radius={[5, 5, 0, 0]} maxBarSize={22} />
                    <Bar dataKey="despesas" fill="var(--danger)" radius={[5, 5, 0, 0]} maxBarSize={22} />
                    <Line type="monotone" dataKey="saldo" stroke="var(--info)" strokeWidth={2} dot={{ r: 2.5 }} />
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </Card>
          );
        case "categories":
          return (
            <Card key={w.id} className="flex h-full flex-col">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Onde foi o dinheiro
                </h2>
                <span className="font-num text-xs font-semibold text-[var(--danger)]">
                  {formatCents(summary.totalExpenseCents, privacyMode)}
                </span>
              </div>
              {summary.expensesByCategory.length === 0 ? (
                <div className="flex flex-1 items-center justify-center py-10 text-center text-xs text-[var(--text-muted)]">
                  Nenhuma despesa neste mês.
                </div>
              ) : (
                <div className="space-y-3">
                  {summary.expensesByCategory.slice(0, 6).map((item) => {
                    const pct =
                      summary.totalExpenseCents > 0
                        ? (item.totalCents / summary.totalExpenseCents) * 100
                        : 0;
                    return (
                      <div key={item.category}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="truncate font-medium text-[var(--text-primary)]">
                            {item.category}
                          </span>
                          <span className="font-num text-[var(--text-secondary)]">
                            {formatCents(item.totalCents, privacyMode)}
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <div
                            className="h-full rounded-full bg-[var(--danger)]"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          );
        case "relief_timeline":
          return (
            <Card key={w.id} className="flex h-full flex-col">
              <div className="mb-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <CalendarCheck2 className="h-4 w-4 text-[var(--accent)]" />
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Alívio de Parcelas
                  </h2>
                </div>
                <Badge tone="positive">{reliefItems.length} ativo(s)</Badge>
              </div>
              {reliefItems.length === 0 ? (
                <div className="flex flex-1 items-center justify-center py-6 text-center text-xs text-[var(--text-muted)]">
                  Nenhum parcelamento ativo a partir deste mês.
                </div>
              ) : (
                <div className="space-y-2">
                  {reliefItems.slice(0, 4).map((item) => (
                    <div
                      key={item.installmentId}
                      className="flex items-center justify-between rounded-lg bg-[var(--bg-muted)]/60 px-3 py-2"
                    >
                      <div className="min-w-0 pr-2">
                        <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                          {item.description}
                        </div>
                        <div className="text-[11px] text-[var(--text-muted)]">
                          Última em {item.lastPaymentLabel} • faltam {item.remainingInstallments}x
                        </div>
                      </div>
                      <div className="shrink-0 text-right">
                        <div className="font-num text-xs font-bold text-[var(--accent)]">
                          +{formatCents(item.monthlyCents, privacyMode)}/mês
                        </div>
                        <div className="text-[11px] text-[var(--text-secondary)]">
                          livre {item.reliefLabel}
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </Card>
          );
        case "overall_totals":
          return (
            <Card key={w.id} className="flex h-full flex-col justify-between">
              <h2 className="mb-3 text-sm font-semibold text-[var(--text-primary)]">
                Acumulado até {formatMonthYear(year, month)}
              </h2>
              <div className="space-y-2.5">
                <div className="flex items-center justify-between rounded-lg bg-[var(--bg-muted)]/50 px-3 py-2.5">
                  <span className="text-xs text-[var(--text-secondary)]">Total Receitas</span>
                  <span className="font-num text-sm font-bold text-[var(--accent)]">
                    {formatCents(summary.overallIncomeCents, privacyMode)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg bg-[var(--bg-muted)]/50 px-3 py-2.5">
                  <span className="text-xs text-[var(--text-secondary)]">Total Despesas</span>
                  <span className="font-num text-sm font-bold text-[var(--danger)]">
                    {formatCents(summary.overallExpenseCents, privacyMode)}
                  </span>
                </div>
                <div className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] px-3 py-2.5">
                  <span className="text-xs font-semibold text-[var(--text-primary)]">Saldo Acumulado</span>
                  <span
                    className="font-num text-sm font-bold"
                    style={{
                      color:
                        summary.overallBalanceCents >= 0
                          ? "var(--accent)"
                          : "var(--danger)",
                    }}
                  >
                    {formatCents(summary.overallBalanceCents, privacyMode)}
                  </span>
                </div>
              </div>
            </Card>
          );
      }
    };

    const bentoSpan = (id: DashboardWidgetConfig["id"]): string => {
      switch (id) {
        case "kpis":
        case "mascot":
          return "lg:col-span-12";
        case "trend_chart":
          return "lg:col-span-8";
        case "categories":
          return "lg:col-span-4";
        case "relief_timeline":
          return "lg:col-span-7";
        case "overall_totals":
          return "lg:col-span-5";
        case "expense_donut":
        case "expense_breakdown_chart":
        case "portfolio_donut":
          return "lg:col-span-6";
      }
    };

    return (
      <div className="space-y-4">
        {emptyBanner}
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          {orderedWidgets.map((w) => {
            const node = renderBentoWidget(w);
            if (!node) return null;
            return (
              <div key={w.id} className={bentoSpan(w.id)}>
                {node}
              </div>
            );
          })}
        </div>
      </div>
    );
  }

  /* =========================================================
     STYLE 2: EDITORIAL FINANCEIRO (Respeita a ordem de widgets!)
     ========================================================= */
  if (dashboardStyle === "editorial") {
    const renderEditorialWidget = (w: DashboardWidgetConfig) => {
      if (!w.visible) return null;
      switch (w.id) {
        case "mascot":
          return renderMascotCard(w.id);
        case "expense_donut":
          return renderExpenseDonutCard(w.id);
        case "expense_breakdown_chart":
          return renderExpenseBreakdownCard(w.id);
        case "portfolio_donut":
          return renderPortfolioDonutCard(w.id);
        case "kpis":
          return (
            <section key={w.id} className="border-b border-[var(--border-subtle)] pb-6">
              <div className="text-xs font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Resumo de {formatMonthYear(year, month)}
              </div>
              <div className="mt-2 flex flex-wrap items-end justify-between gap-6">
                <div>
                  <div
                    className="font-num text-5xl font-bold tracking-tight"
                    style={{
                      color:
                        summary.balanceCents >= 0
                          ? "var(--text-primary)"
                          : "var(--danger)",
                    }}
                  >
                    {formatCents(summary.balanceCents, privacyMode)}
                  </div>
                  <p className="mt-2 text-sm text-[var(--text-secondary)]">
                    Saldo líquido do mês •{" "}
                    <span className="font-num font-semibold text-[var(--accent)]">
                      {formatPercent(summary.savingsRate, privacyMode)} poupado
                    </span>
                  </p>
                </div>

                <div className="flex flex-wrap gap-8">
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Entradas</div>
                    <div className="font-num mt-0.5 text-xl font-semibold text-[var(--accent)]">
                      {formatCents(summary.totalIncomeCents, privacyMode)}
                    </div>
                    {renderDeltaBadge(incomeDeltaPct, false)}
                  </div>
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Saídas</div>
                    <div className="font-num mt-0.5 text-xl font-semibold text-[var(--danger)]">
                      {formatCents(summary.totalExpenseCents, privacyMode)}
                    </div>
                    {renderDeltaBadge(expenseDeltaPct, true)}
                  </div>
                  <div>
                    <div className="text-xs text-[var(--text-muted)]">Fixas + Parcelas</div>
                    <div className="font-num mt-0.5 text-xl font-semibold text-[var(--text-primary)]">
                      {formatCents(
                        summary.fixedExpenseCents + summary.installmentExpenseCents,
                        privacyMode,
                      )}
                    </div>
                  </div>
                </div>
              </div>
            </section>
          );
        case "trend_chart":
          return (
            <section key={w.id}>
              <div className="mb-3 flex items-baseline justify-between">
                <h2 className="text-base font-semibold text-[var(--text-primary)]">
                  Curva de Receitas e Despesas
                </h2>
                <span className="text-xs text-[var(--text-muted)]">Janela de 12 meses</span>
              </div>
              <Card className="p-4">
                <div className="h-64 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                      <defs>
                        <linearGradient id="incGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--accent)" stopOpacity={0.35} />
                          <stop offset="95%" stopColor="var(--accent)" stopOpacity={0} />
                        </linearGradient>
                        <linearGradient id="expGrad" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor="var(--danger)" stopOpacity={0.28} />
                          <stop offset="95%" stopColor="var(--danger)" stopOpacity={0} />
                        </linearGradient>
                      </defs>
                      <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
                      <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => (privacyMode ? "••" : `R$${v}`)} />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--bg-card)",
                          borderColor: "var(--border-strong)",
                          borderRadius: "0.75rem",
                          color: "var(--text-primary)",
                          fontSize: "12px",
                        }}
                        formatter={(value: number, name: string) => [
                          formatCents(Math.round(value * 100), privacyMode),
                          name === "receitas" ? "Receitas" : "Despesas",
                        ]}
                      />
                      <Area type="monotone" dataKey="receitas" stroke="var(--accent)" strokeWidth={2.5} fill="url(#incGrad)" />
                      <Area type="monotone" dataKey="despesas" stroke="var(--danger)" strokeWidth={2.5} fill="url(#expGrad)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </Card>
            </section>
          );
        case "categories":
          return (
            <section key={w.id}>
              <h2 className="mb-3 text-base font-semibold text-[var(--text-primary)]">
                Principais Despesas
              </h2>
              <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {summary.expensesByCategory.length === 0 ? (
                  <p className="py-6 text-xs text-[var(--text-muted)]">
                    Sem despesas registradas neste mês.
                  </p>
                ) : (
                  summary.expensesByCategory.map((c) => {
                    const pct =
                      summary.totalExpenseCents > 0
                        ? (c.totalCents / summary.totalExpenseCents) * 100
                        : 0;
                    return (
                      <div
                        key={c.category}
                        className="flex items-center justify-between py-3 text-sm"
                      >
                        <span className="font-medium text-[var(--text-primary)]">
                          {c.category}
                        </span>
                        <span className="font-num text-[var(--text-secondary)]">
                          {formatCents(c.totalCents, privacyMode)}{" "}
                          <span className="text-xs text-[var(--text-muted)]">
                            ({pct.toFixed(0)}%)
                          </span>
                        </span>
                      </div>
                    );
                  })
                )}
              </div>
            </section>
          );
        case "relief_timeline":
          return (
            <section key={w.id}>
              <h2 className="mb-3 text-base font-semibold text-[var(--text-primary)]">
                Próximas Parcelas a Quitar
              </h2>
              <div className="divide-y divide-[var(--border-subtle)] border-t border-[var(--border-subtle)]">
                {reliefItems.length === 0 ? (
                  <p className="py-6 text-xs text-[var(--text-muted)]">
                    Nenhum parcelamento ativo.
                  </p>
                ) : (
                  reliefItems.map((item) => (
                    <div
                      key={item.installmentId}
                      className="flex items-center justify-between py-3 text-sm"
                    >
                      <div>
                        <div className="font-medium text-[var(--text-primary)]">
                          {item.description}
                        </div>
                        <div className="text-xs text-[var(--text-muted)]">
                          Livre em {item.reliefLabel} • {item.remainingInstallments}x restantes
                        </div>
                      </div>
                      <span className="font-num font-semibold text-[var(--accent)]">
                        +{formatCents(item.monthlyCents, privacyMode)}/mês
                      </span>
                    </div>
                  ))
                )}
              </div>
            </section>
          );
        case "overall_totals":
          return (
            <section key={w.id} className="border-t border-[var(--border-subtle)] pt-5">
              <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Receitas Acumuladas</div>
                  <div className="font-num mt-1 text-xl font-bold text-[var(--accent)]">
                    {formatCents(summary.overallIncomeCents, privacyMode)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Despesas Acumuladas</div>
                  <div className="font-num mt-1 text-xl font-bold text-[var(--danger)]">
                    {formatCents(summary.overallExpenseCents, privacyMode)}
                  </div>
                </div>
                <div>
                  <div className="text-xs text-[var(--text-muted)]">Saldo Acumulado</div>
                  <div
                    className="font-num mt-1 text-xl font-bold"
                    style={{
                      color:
                        summary.overallBalanceCents >= 0
                          ? "var(--accent)"
                          : "var(--danger)",
                    }}
                  >
                    {formatCents(summary.overallBalanceCents, privacyMode)}
                  </div>
                </div>
              </div>
            </section>
          );
      }
    };

    return (
      <div className="mx-auto max-w-5xl space-y-7">
        {emptyBanner}
        {orderedWidgets.map((w) => renderEditorialWidget(w))}
      </div>
    );
  }

  /* =========================================================
     STYLE 3: EXECUTIVO CLASSICO (Ordenavel via Configuracoes)
     ========================================================= */
  const renderExecutiveWidget = (w: DashboardWidgetConfig) => {
    if (!w.visible) return null;

    switch (w.id) {
      case "mascot":
        return renderMascotCard(w.id);

      case "expense_donut":
        return renderExpenseDonutCard(w.id);

      case "expense_breakdown_chart":
        return renderExpenseBreakdownCard(w.id);

      case "portfolio_donut":
        return renderPortfolioDonutCard(w.id);

      case "kpis":
        return (
          <section key={w.id} className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Receitas ({formatMonthYear(year, month)})
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <ArrowUpRight className="h-4 w-4" />
                </div>
              </div>
              <div className="font-num mt-3 text-2xl font-bold text-[var(--text-primary)]">
                {formatCents(summary.totalIncomeCents, privacyMode)}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-1 text-xs text-[var(--text-muted)]">
                <span>{summary.incomesByCategory.length} categoria(s)</span>
                {renderDeltaBadge(incomeDeltaPct, false)}
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Despesas Totais
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--danger-soft)] text-[var(--danger)]">
                  <ArrowDownRight className="h-4 w-4" />
                </div>
              </div>
              <div className="font-num mt-3 text-2xl font-bold text-[var(--text-primary)]">
                {formatCents(summary.totalExpenseCents, privacyMode)}
              </div>
              <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] text-[var(--text-muted)]">
                <span>Avulsas: {formatCents(summary.variableExpenseCents, privacyMode)}</span>
                <span>•</span>
                <span>Fixas: {formatCents(summary.fixedExpenseCents, privacyMode)}</span>
                <span>•</span>
                <span>Parcelas: {formatCents(summary.installmentExpenseCents, privacyMode)}</span>
                {renderDeltaBadge(expenseDeltaPct, true)}
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  Saldo do Mês
                </span>
                <div
                  className="flex h-8 w-8 items-center justify-center rounded-lg"
                  style={{
                    backgroundColor:
                      summary.balanceCents >= 0 ? "var(--accent-soft)" : "var(--danger-soft)",
                    color: summary.balanceCents >= 0 ? "var(--accent)" : "var(--danger)",
                  }}
                >
                  <Wallet className="h-4 w-4" />
                </div>
              </div>
              <div
                className="font-num mt-3 text-2xl font-bold"
                style={{
                  color: summary.balanceCents >= 0 ? "var(--accent)" : "var(--danger)",
                }}
              >
                {formatCents(summary.balanceCents, privacyMode)}
              </div>
              <div className="mt-1.5 text-xs text-[var(--text-muted)]">
                {summary.balanceCents >= 0
                  ? "Mês fechando no positivo"
                  : "Despesas acima das receitas"}
              </div>
            </Card>

            <Card>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-[var(--text-secondary)]">
                  % Poupado
                </span>
                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-[var(--bg-muted)] text-[var(--info)]">
                  <PiggyBank className="h-4 w-4" />
                </div>
              </div>
              <div className="font-num mt-3 text-2xl font-bold text-[var(--text-primary)]">
                {formatPercent(summary.savingsRate, privacyMode)}
              </div>
              <div className="mt-1.5 text-xs text-[var(--text-muted)]">
                Meta saudável sugerida: ≥ 20%
              </div>
            </Card>
          </section>
        );

      case "trend_chart":
        return (
          <Card key={w.id}>
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Tendência Mensal (Receitas vs Despesas)
                </h2>
                <p className="text-xs text-[var(--text-muted)]">
                  Inclui lançamentos avulsos, despesas fixas e parcelas projetadas
                </p>
              </div>
            </div>
            <div className="h-64 w-full">
              <ResponsiveContainer width="100%" height="100%">
                <ComposedChart data={chartData} margin={{ top: 8, right: 12, left: 0, bottom: 0 }}>
                  <CartesianGrid stroke="var(--border-subtle)" strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="label" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} tickFormatter={(v) => (privacyMode ? "••" : `R$${v}`)} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: "var(--bg-card)",
                      borderColor: "var(--border-strong)",
                      borderRadius: "0.625rem",
                      color: "var(--text-primary)",
                      fontSize: "12px",
                    }}
                    formatter={(value: number, name: string) => [
                      formatCents(Math.round(value * 100), privacyMode),
                      name === "receitas" ? "Receitas" : name === "despesas" ? "Despesas" : "Saldo",
                    ]}
                  />
                  <Bar dataKey="receitas" fill="var(--accent)" radius={[4, 4, 0, 0]} maxBarSize={26} />
                  <Bar dataKey="despesas" fill="var(--danger)" radius={[4, 4, 0, 0]} maxBarSize={26} />
                  <Line type="monotone" dataKey="saldo" stroke="var(--info)" strokeWidth={2} dot={{ r: 3 }} />
                </ComposedChart>
              </ResponsiveContainer>
            </div>
          </Card>
        );

      case "categories":
        return (
          <section key={w.id} className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Despesas por Categoria
                </h2>
                <span className="font-num text-xs font-semibold text-[var(--danger)]">
                  {formatCents(summary.totalExpenseCents, privacyMode)}
                </span>
              </div>
              {summary.expensesByCategory.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  Nenhuma despesa registrada neste mês.
                </p>
              ) : (
                <div className="space-y-3">
                  {summary.expensesByCategory.map((item) => {
                    const pct =
                      summary.totalExpenseCents > 0
                        ? (item.totalCents / summary.totalExpenseCents) * 100
                        : 0;
                    return (
                      <div key={item.category}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--text-primary)]">
                            {item.category}
                          </span>
                          <span className="font-num text-[var(--text-secondary)]">
                            {formatCents(item.totalCents, privacyMode)} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <div
                            className="h-full rounded-full bg-[var(--danger)]"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>

            <Card>
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Receitas por Categoria
                </h2>
                <span className="font-num text-xs font-semibold text-[var(--accent)]">
                  {formatCents(summary.totalIncomeCents, privacyMode)}
                </span>
              </div>
              {summary.incomesByCategory.length === 0 ? (
                <p className="py-6 text-center text-xs text-[var(--text-muted)]">
                  Nenhuma receita registrada neste mês.
                </p>
              ) : (
                <div className="space-y-3">
                  {summary.incomesByCategory.map((item) => {
                    const pct =
                      summary.totalIncomeCents > 0
                        ? (item.totalCents / summary.totalIncomeCents) * 100
                        : 0;
                    return (
                      <div key={item.category}>
                        <div className="mb-1 flex items-center justify-between text-xs">
                          <span className="font-medium text-[var(--text-primary)]">
                            {item.category}
                          </span>
                          <span className="font-num text-[var(--text-secondary)]">
                            {formatCents(item.totalCents, privacyMode)} ({pct.toFixed(0)}%)
                          </span>
                        </div>
                        <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                          <div
                            className="h-full rounded-full bg-[var(--accent)]"
                            style={{ width: `${Math.min(100, pct)}%` }}
                          />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </Card>
          </section>
        );

      case "relief_timeline":
        return (
          <Card key={w.id}>
            <div className="mb-3 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <CalendarCheck2 className="h-4 w-4 text-[var(--accent)]" />
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Linha do Tempo de Alívio de Parcelas
                </h2>
              </div>
              <Badge tone="positive">{reliefItems.length} ativo(s)</Badge>
            </div>
            {reliefItems.length === 0 ? (
              <p className="py-5 text-center text-xs text-[var(--text-muted)]">
                Nenhum parcelamento ativo a partir de {formatMonthYear(year, month)}.
              </p>
            ) : (
              <div className="grid grid-cols-1 gap-2.5 md:grid-cols-2 xl:grid-cols-3">
                {reliefItems.map((item) => (
                  <div
                    key={item.installmentId}
                    className="flex items-center justify-between rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-3.5 py-2.5"
                  >
                    <div className="min-w-0 pr-3">
                      <div className="truncate text-xs font-semibold text-[var(--text-primary)]">
                        {item.description}
                      </div>
                      <div className="mt-0.5 text-[11px] text-[var(--text-muted)]">
                        Última: {item.lastPaymentLabel} • Faltam {item.remainingInstallments}x
                      </div>
                    </div>
                    <div className="shrink-0 text-right">
                      <div className="font-num text-xs font-bold text-[var(--accent)]">
                        +{formatCents(item.monthlyCents, privacyMode)}/mês
                      </div>
                      <div className="text-[11px] text-[var(--text-secondary)]">
                        livre em {item.reliefLabel}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </Card>
        );

      case "overall_totals":
        return (
          <Card key={w.id}>
            <div className="mb-3 flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                Totais Gerais Acumulados (até {formatMonthYear(year, month)})
              </h2>
              <Badge tone="neutral">Histórico</Badge>
            </div>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-lg bg-[var(--bg-muted)]/60 p-3">
                <div className="text-xs text-[var(--text-muted)]">Receitas Acumuladas</div>
                <div className="font-num mt-1 text-lg font-bold text-[var(--accent)]">
                  {formatCents(summary.overallIncomeCents, privacyMode)}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--bg-muted)]/60 p-3">
                <div className="text-xs text-[var(--text-muted)]">Despesas Acumuladas</div>
                <div className="font-num mt-1 text-lg font-bold text-[var(--danger)]">
                  {formatCents(summary.overallExpenseCents, privacyMode)}
                </div>
              </div>
              <div className="rounded-lg bg-[var(--bg-muted)]/60 p-3">
                <div className="text-xs text-[var(--text-muted)]">Saldo Acumulado</div>
                <div
                  className="font-num mt-1 text-lg font-bold"
                  style={{
                    color:
                      summary.overallBalanceCents >= 0
                        ? "var(--accent)"
                        : "var(--danger)",
                  }}
                >
                  {formatCents(summary.overallBalanceCents, privacyMode)}
                </div>
              </div>
            </div>
          </Card>
        );
    }
  };

  return (
    <div className="space-y-5">
      {emptyBanner}
      {orderedWidgets.map((w) => renderExecutiveWidget(w))}
    </div>
  );
}
