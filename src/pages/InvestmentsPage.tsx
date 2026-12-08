import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Calculator,
  CheckCircle2,
  Filter,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  X,
} from "lucide-react";
import {
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
} from "recharts";
import { useContextMenu } from "@/components/ui/ContextMenu";
import {
  Badge,
  Button,
  Card,
  cn,
  Input,
  Modal,
  Select,
} from "@/components/ui/primitives";
import { api } from "@/lib/api";
import {
  centsToInputString,
  formatCents,
  formatPercent,
  parseCurrencyToCents,
} from "@/lib/format";
import type {
  AssetStatus,
  InvestmentAsset,
  InvestmentAssetInput,
  MarketIndicator,
  PortfolioId,
} from "@/types/finance";

interface InvestmentsPageProps {
  assets: InvestmentAsset[];
  indicators: MarketIndicator[];
  fixedIncomeTargetPct: number;
  privacyMode: boolean;
  refreshing: boolean;
  onRefreshMarket: () => Promise<void>;
  onCreateAsset: (input: InvestmentAssetInput) => Promise<void>;
  onUpdateAsset: (id: number, input: InvestmentAssetInput) => Promise<void>;
  onDeleteAsset: (id: number) => Promise<void>;
  onUpdateFixedIncomeTarget: (pct: number) => Promise<void>;
}

type TabId = "overview" | PortfolioId;

const PORTFOLIOS: {
  id: PortfolioId;
  label: string;
  shortLabel: string;
  color: string;
  desc: string;
}[] = [
  {
    id: "acoes_valorizacao",
    label: "Ações — Valorização",
    shortLabel: "Valorização",
    color: "#3b82f6",
    desc: "Sub-carteira 100% independente focada em ganho de capital",
  },
  {
    id: "acoes_dividendos",
    label: "Ações — Dividendos",
    shortLabel: "Dividendos",
    color: "#10b981",
    desc: "Sub-carteira 100% independente focada em proventos",
  },
  {
    id: "fiis",
    label: "Fundos Imobiliários (FIIs)",
    shortLabel: "FIIs",
    color: "#8b5cf6",
    desc: "Sub-carteira 100% independente de fundos imobiliários",
  },
  {
    id: "renda_fixa",
    label: "Renda Fixa",
    shortLabel: "Renda Fixa",
    color: "#f59e0b",
    desc: "Sub-carteira 100% independente de caixa, Tesouro e CDBs",
  },
];

function formatIndicatorValue(ind: MarketIndicator): string {
  if (ind.unit === "R$") {
    return `R$ ${ind.value.toFixed(4).replace(".", ",")}`;
  }
  return `${ind.value.toFixed(2).replace(".", ",")}${ind.unit.startsWith("%") ? "%" : ` ${ind.unit}`}`;
}

export function InvestmentsPage({
  assets,
  indicators,
  fixedIncomeTargetPct,
  privacyMode,
  refreshing,
  onRefreshMarket,
  onCreateAsset,
  onUpdateAsset,
  onDeleteAsset,
  onUpdateFixedIncomeTarget,
}: InvestmentsPageProps) {
  const { openMenu } = useContextMenu();
  const [activeTab, setActiveTab] = useState<TabId>("overview");
  const [contributionInput, setContributionInput] = useState("");
  const [respectCeiling, setRespectCeiling] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [statusFilter, setStatusFilter] = useState<"all" | AssetStatus>("all");
  const [onlyBelowCeiling, setOnlyBelowCeiling] = useState(false);
  const [sortBy, setSortBy] = useState<"default" | "invested_desc" | "target_desc" | "ticker_asc">("default");

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<InvestmentAsset | null>(null);
  const [formPortfolio, setFormPortfolio] = useState<PortfolioId>("acoes_dividendos");
  const [formName, setFormName] = useState("");
  const [formTicker, setFormTicker] = useState("");
  const [formStatus, setFormStatus] = useState<AssetStatus>("Comprar");
  const [formTargetPctStr, setFormTargetPctStr] = useState("10");
  const [formPriceStr, setFormPriceStr] = useState("");
  const [formCeilingStr, setFormCeilingStr] = useState("");
  const [formQtyStr, setFormQtyStr] = useState("0");
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<string | null>(null);
  const lastLookedUpRef = useRef<string>("");

  const runTickerLookup = async (rawTicker: string) => {
    const clean = rawTicker.trim().toUpperCase();
    if (clean.length < 3 || formPortfolio === "renda_fixa") return;
    setLookingUp(true);
    setLookupStatus(null);
    try {
      const res = await api.lookupTicker(clean);
      lastLookedUpRef.current = clean;
      setFormName(res.name);
      if (res.priceCents > 0) {
        setFormPriceStr(centsToInputString(res.priceCents));
      }
      setLookupStatus(`Encontrado: ${res.name}`);
    } catch {
      setLookupStatus("Ativo não encontrado na B3 — você pode preencher manualmente.");
    } finally {
      setLookingUp(false);
    }
  };

  useEffect(() => {
    if (!modalOpen || editing || formPortfolio === "renda_fixa") return;
    const clean = formTicker.trim().toUpperCase();
    // Auto-lookup only when it looks like a complete B3 ticker (e.g. BBAS3, KNCR11, B3SA3)
    const looksLikeB3Ticker = /^[A-Z0-9]{4,}[0-9]{1,2}F?$/.test(clean);
    if (!looksLikeB3Ticker || clean === lastLookedUpRef.current) return;

    const timer = window.setTimeout(() => {
      runTickerLookup(clean);
    }, 600);

    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [formTicker, formPortfolio, modalOpen, editing]);

  // Compute totals per sub-portfolio and global wealth
  const portfolioStats = useMemo(() => {
    const byId: Record<
      PortfolioId,
      {
        assets: InvestmentAsset[];
        totalInvestedCents: number;
        sumTargetPct: number;
        buyTargetSum: number;
      }
    > = {
      acoes_valorizacao: { assets: [], totalInvestedCents: 0, sumTargetPct: 0, buyTargetSum: 0 },
      acoes_dividendos: { assets: [], totalInvestedCents: 0, sumTargetPct: 0, buyTargetSum: 0 },
      fiis: { assets: [], totalInvestedCents: 0, sumTargetPct: 0, buyTargetSum: 0 },
      renda_fixa: { assets: [], totalInvestedCents: 0, sumTargetPct: 0, buyTargetSum: 0 },
    };

    for (const a of assets) {
      const bucket = byId[a.portfolio];
      if (!bucket) continue;
      bucket.assets.push(a);
      bucket.totalInvestedCents += Math.round(a.currentPriceCents * a.quantity);
      bucket.sumTargetPct += a.targetPct;
      if (a.status === "Comprar") {
        bucket.buyTargetSum += a.targetPct;
      }
    }

    const totalWealthCents = Object.values(byId).reduce(
      (acc, b) => acc + b.totalInvestedCents,
      0,
    );
    const fixedIncomeCents = byId.renda_fixa.totalInvestedCents;
    const idealFixedIncomeCents = Math.round(
      totalWealthCents * fixedIncomeTargetPct,
    );
    const missingFixedIncomeCents = Math.max(
      0,
      idealFixedIncomeCents - fixedIncomeCents,
    );

    return {
      byId,
      totalWealthCents,
      fixedIncomeCents,
      idealFixedIncomeCents,
      missingFixedIncomeCents,
    };
  }, [assets, fixedIncomeTargetPct]);

  const contributionCents = parseCurrencyToCents(contributionInput);

  const openNewModal = (portfolio: PortfolioId) => {
    setEditing(null);
    setFormPortfolio(portfolio);
    setFormName("");
    setFormTicker("");
    setFormStatus("Comprar");
    setFormTargetPctStr("10");
    setFormPriceStr("");
    setFormCeilingStr("");
    setFormQtyStr("0");
    setLookupStatus(null);
    lastLookedUpRef.current = "";
    setModalOpen(true);
  };

  const openEditModal = (asset: InvestmentAsset) => {
    setEditing(asset);
    setFormPortfolio(asset.portfolio);
    setFormName(asset.name);
    setFormTicker(asset.ticker);
    setFormStatus(asset.status);
    setFormTargetPctStr((asset.targetPct * 100).toFixed(2).replace(/\.00$/, ""));
    setFormPriceStr(centsToInputString(asset.currentPriceCents));
    setFormCeilingStr(
      asset.ceilingPriceCents != null
        ? centsToInputString(asset.ceilingPriceCents)
        : "",
    );
    setFormQtyStr(String(asset.quantity));
    setLookupStatus(null);
    lastLookedUpRef.current = asset.ticker;
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTicker.trim() || !formName.trim()) return;
    const targetPctNum = Number.parseFloat(formTargetPctStr.replace(",", "."));
    const qtyNum = Number.parseFloat(formQtyStr.replace(",", "."));
    const ceilingCents = formCeilingStr.trim()
      ? parseCurrencyToCents(formCeilingStr)
      : null;

    const payload: InvestmentAssetInput = {
      portfolio: formPortfolio,
      name: formName.trim(),
      ticker: formTicker.trim().toUpperCase(),
      status: formStatus,
      targetPct: Number.isNaN(targetPctNum) ? 0 : Math.max(0, targetPctNum / 100),
      currentPriceCents: parseCurrencyToCents(formPriceStr),
      ceilingPriceCents: ceilingCents && ceilingCents > 0 ? ceilingCents : null,
      quantity: Number.isNaN(qtyNum) ? 0 : Math.max(0, qtyNum),
      currency: "BRL",
    };

    if (editing) await onUpdateAsset(editing.id, payload);
    else await onCreateAsset(payload);
    setModalOpen(false);
  };

  const quickToggleStatus = async (asset: InvestmentAsset) => {
    const order: AssetStatus[] = ["Comprar", "Aguardar", "Evitar"];
    const nextStatus = order[(order.indexOf(asset.status) + 1) % order.length];
    await onUpdateAsset(asset.id, {
      portfolio: asset.portfolio,
      name: asset.name,
      ticker: asset.ticker,
      status: nextStatus,
      targetPct: asset.targetPct,
      currentPriceCents: asset.currentPriceCents,
      ceilingPriceCents: asset.ceilingPriceCents,
      quantity: asset.quantity,
      currency: asset.currency,
    });
  };

  const pieData = PORTFOLIOS.map((p) => ({
    name: p.shortLabel,
    value: portfolioStats.byId[p.id].totalInvestedCents / 100,
    color: p.color,
  })).filter((d) => d.value > 0);

  return (
    <div className="space-y-4">
      {/* 1. Market Indicators Strip (BCB + USD/BRL) */}
      <div className="card-surface flex flex-wrap items-center justify-between gap-3 px-4 py-2.5">
        <div className="flex flex-wrap items-center gap-x-5 gap-y-1.5">
          {indicators.length === 0 ? (
            <span className="text-xs text-[var(--text-muted)]">
              Indicadores BCB / Dólar ainda não carregados — clique em Atualizar Cotações.
            </span>
          ) : (
            indicators.map((ind) => (
              <div key={ind.key} className="flex items-baseline gap-1.5">
                <span className="text-[11px] font-medium text-[var(--text-muted)]">
                  {ind.key === "USDBRL" ? "Dólar" : ind.key}
                </span>
                <span className="font-num text-xs font-bold text-[var(--text-primary)]">
                  {formatIndicatorValue(ind)}
                </span>
                <span className="text-[10px] text-[var(--text-muted)]">
                  ({ind.referenceDate})
                </span>
              </div>
            ))
          )}
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <Button
            variant="secondary"
            size="sm"
            onClick={onRefreshMarket}
            disabled={refreshing}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", refreshing && "animate-spin")} />
            {refreshing ? "Atualizando..." : "Atualizar Cotações"}
          </Button>
        </div>
      </div>

      {/* 2. Fixed Income Target Alert Banner */}
      {portfolioStats.totalWealthCents > 0 && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 rounded-xl border px-4 py-2.5 text-xs"
          style={{
            borderColor:
              portfolioStats.missingFixedIncomeCents > 0
                ? "var(--warning)"
                : "var(--accent)",
            backgroundColor:
              portfolioStats.missingFixedIncomeCents > 0
                ? "var(--warning-soft)"
                : "var(--accent-soft)",
          }}
        >
          <div className="flex items-center gap-2">
            {portfolioStats.missingFixedIncomeCents > 0 ? (
              <AlertTriangle className="h-4 w-4 shrink-0 text-[var(--warning)]" />
            ) : (
              <CheckCircle2 className="h-4 w-4 shrink-0 text-[var(--accent)]" />
            )}
            <span className="font-medium text-[var(--text-primary)]">
              {portfolioStats.missingFixedIncomeCents > 0
                ? `Faltam ${formatCents(portfolioStats.missingFixedIncomeCents, privacyMode)} em Renda Fixa para atingir a meta de ${(fixedIncomeTargetPct * 100).toFixed(0)}% do patrimônio.`
                : `Meta de ${(fixedIncomeTargetPct * 100).toFixed(0)}% em Renda Fixa atingida! (${formatCents(portfolioStats.fixedIncomeCents, privacyMode)} aplicados)`}
            </span>
          </div>
          <span className="font-num text-[11px] text-[var(--text-secondary)]">
            Patrimônio Total: {formatCents(portfolioStats.totalWealthCents, privacyMode)}
          </span>
        </div>
      )}

      {/* 3. Horizontal Sub-portfolio Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--border-subtle)] pb-2">
        <div className="flex flex-wrap items-center gap-1">
          <button
            onClick={() => setActiveTab("overview")}
            className={cn(
              "rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "overview"
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            Resumo Geral
          </button>
          {PORTFOLIOS.map((p) => {
            const active = activeTab === p.id;
            const count = portfolioStats.byId[p.id].assets.length;
            return (
              <button
                key={p.id}
                onClick={() => setActiveTab(p.id)}
                className={cn(
                  "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
                  active
                    ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                    : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
                )}
              >
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: p.color }}
                />
                {p.shortLabel}
                <span className="text-[10px] opacity-70">({count})</span>
              </button>
            );
          })}
        </div>

        {activeTab !== "overview" && (
          <Button size="sm" onClick={() => openNewModal(activeTab)}>
            <Plus className="h-3.5 w-3.5" />
            Adicionar Ativo
          </Button>
        )}
      </div>

      {/* 4A. OVERVIEW TAB */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          {/* 4 KPI cards (Executivo Classico style) */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {PORTFOLIOS.map((p) => {
              const stat = portfolioStats.byId[p.id];
              const pctOfWealth =
                portfolioStats.totalWealthCents > 0
                  ? stat.totalInvestedCents / portfolioStats.totalWealthCents
                  : 0;
              const metaOk = Math.abs(stat.sumTargetPct - 1) < 0.001 || stat.assets.length === 0;

              return (
                <Card
                  key={p.id}
                  className="cursor-pointer transition-colors hover:border-[var(--border-strong)]"
                >
                  <div
                    onClick={() => setActiveTab(p.id)}
                    className="flex h-full flex-col justify-between"
                  >
                    <div className="flex items-center justify-between">
                      <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-secondary)]">
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: p.color }}
                        />
                        {p.shortLabel}
                      </span>
                      <Badge tone={metaOk ? "neutral" : "warning"}>
                        Meta: {(stat.sumTargetPct * 100).toFixed(0)}%
                      </Badge>
                    </div>
                    <div className="font-num mt-3 text-2xl font-bold text-[var(--text-primary)]">
                      {formatCents(stat.totalInvestedCents, privacyMode)}
                    </div>
                    <div className="mt-1.5 flex items-center justify-between text-[11px] text-[var(--text-muted)]">
                      <span>{stat.assets.length} ativo(s)</span>
                      <span className="font-num font-semibold text-[var(--text-secondary)]">
                        {formatPercent(pctOfWealth, privacyMode)} do total
                      </span>
                    </div>
                  </div>
                </Card>
              );
            })}
          </section>

          {/* Allocation Donut + Fixed Income Target Box */}
          <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
            <Card className="lg:col-span-7">
              <div className="mb-3 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                    Alocação por Classe de Ativo
                  </h2>
                  <p className="text-xs text-[var(--text-muted)]">
                    Cada sub-carteira fecha 100% de forma independente
                  </p>
                </div>
                <span className="font-num text-sm font-bold text-[var(--accent)]">
                  {formatCents(portfolioStats.totalWealthCents, privacyMode)}
                </span>
              </div>

              {pieData.length === 0 ? (
                <div className="py-12 text-center text-xs text-[var(--text-muted)]">
                  Nenhum ativo com quantidade maior que zero. Adicione ativos nas abas acima ou carregue os Dados Demo em Configurações.
                </div>
              ) : (
                <div className="grid grid-cols-1 items-center gap-4 sm:grid-cols-2">
                  <div className="h-52 w-full">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={pieData}
                          dataKey="value"
                          nameKey="name"
                          innerRadius={52}
                          outerRadius={82}
                          paddingAngle={3}
                        >
                          {pieData.map((entry) => (
                            <Cell key={entry.name} fill={entry.color} />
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
                          formatter={(val: number) =>
                            formatCents(Math.round(val * 100), privacyMode)
                          }
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>

                  <div className="space-y-2.5">
                    {PORTFOLIOS.map((p) => {
                      const val = portfolioStats.byId[p.id].totalInvestedCents;
                      const pct =
                        portfolioStats.totalWealthCents > 0
                          ? val / portfolioStats.totalWealthCents
                          : 0;
                      return (
                        <div
                          key={p.id}
                          className="flex items-center justify-between text-xs"
                        >
                          <span className="flex items-center gap-2 text-[var(--text-primary)]">
                            <span
                              className="h-2.5 w-2.5 rounded-full"
                              style={{ backgroundColor: p.color }}
                            />
                            {p.label}
                          </span>
                          <span className="font-num font-semibold text-[var(--text-secondary)]">
                            {formatPercent(pct, privacyMode)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </Card>

            <Card className="flex flex-col justify-between lg:col-span-5">
              <div>
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Meta Global de Renda Fixa
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Percentual mínimo desejado em Renda Fixa sobre o patrimônio total
                </p>

                <div className="mt-4 flex items-center gap-3">
                  <label className="text-xs font-medium text-[var(--text-secondary)]">
                    Meta (%):
                  </label>
                  <Input
                    type="number"
                    min={0}
                    max={100}
                    step={1}
                    value={Math.round(fixedIncomeTargetPct * 100)}
                    onChange={(e) => {
                      const v = Number(e.target.value);
                      if (!Number.isNaN(v)) {
                        onUpdateFixedIncomeTarget(Math.min(100, Math.max(0, v)) / 100);
                      }
                    }}
                    className="w-24"
                  />
                </div>

                <div className="mt-4 space-y-2 rounded-lg bg-[var(--bg-muted)]/60 p-3 text-xs">
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Valor Ideal em Renda Fixa</span>
                    <span className="font-num font-semibold text-[var(--text-primary)]">
                      {formatCents(portfolioStats.idealFixedIncomeCents, privacyMode)}
                    </span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-[var(--text-secondary)]">Atual em Renda Fixa</span>
                    <span className="font-num font-semibold text-[var(--text-primary)]">
                      {formatCents(portfolioStats.fixedIncomeCents, privacyMode)}
                    </span>
                  </div>
                  <div className="flex justify-between border-t border-[var(--border-subtle)] pt-2">
                    <span className="font-semibold text-[var(--text-primary)]">Falta Investir</span>
                    <span
                      className="font-num font-bold"
                      style={{
                        color:
                          portfolioStats.missingFixedIncomeCents > 0
                            ? "var(--warning)"
                            : "var(--accent)",
                      }}
                    >
                      {formatCents(portfolioStats.missingFixedIncomeCents, privacyMode)}
                    </span>
                  </div>
                </div>
              </div>
            </Card>
          </section>
        </div>
      )}

      {/* 4B. SUB-PORTFOLIO TAB */}
      {activeTab !== "overview" && (() => {
        const meta = PORTFOLIOS.find((p) => p.id === activeTab)!;
        const stat = portfolioStats.byId[activeTab];
        const baseTotalCents = stat.totalInvestedCents + contributionCents;
        const metaClosed = Math.abs(stat.sumTargetPct - 1) < 0.001;

        const normalizedQuery = searchQuery.trim().toLowerCase();
        const hasActiveFilters =
          normalizedQuery.length > 0 ||
          statusFilter !== "all" ||
          onlyBelowCeiling ||
          sortBy !== "default";

        const filteredAssets = stat.assets
          .filter((asset) => {
            if (
              normalizedQuery &&
              !asset.ticker.toLowerCase().includes(normalizedQuery) &&
              !asset.name.toLowerCase().includes(normalizedQuery)
            ) {
              return false;
            }
            if (statusFilter !== "all" && asset.status !== statusFilter) {
              return false;
            }
            if (onlyBelowCeiling) {
              const hasCeiling =
                asset.ceilingPriceCents != null && asset.ceilingPriceCents > 0;
              if (!hasCeiling || asset.currentPriceCents > (asset.ceilingPriceCents ?? 0)) {
                return false;
              }
            }
            return true;
          })
          .sort((a, b) => {
            if (sortBy === "invested_desc") {
              return (
                b.currentPriceCents * b.quantity - a.currentPriceCents * a.quantity
              );
            }
            if (sortBy === "target_desc") {
              return b.targetPct - a.targetPct;
            }
            if (sortBy === "ticker_asc") {
              return a.ticker.localeCompare(b.ticker);
            }
            return 0;
          });

        const clearFilters = () => {
          setSearchQuery("");
          setStatusFilter("all");
          setOnlyBelowCeiling(false);
          setSortBy("default");
        };

        return (
          <div className="space-y-4">
            {/* Contribution Simulator Bar */}
            <Card className="flex flex-wrap items-center justify-between gap-4 py-3.5">
              <div className="flex flex-wrap items-center gap-3">
                <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-[var(--accent-soft)] text-[var(--accent)]">
                  <Calculator className="h-4 w-4" />
                </div>
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Simulador de Aporte — {meta.label}
                  </div>
                  <div className="text-[11px] text-[var(--text-muted)]">
                    Digite quanto vai aportar agora para calcular quantas cotas comprar em cada ativo
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                <div className="flex items-center gap-2">
                  <span className="text-xs text-[var(--text-secondary)]">Aporte (R$):</span>
                  <Input
                    value={contributionInput}
                    onChange={(e) => setContributionInput(e.target.value)}
                    placeholder="0,00"
                    className="font-num w-32"
                  />
                </div>
                <label className="flex cursor-pointer items-center gap-1.5 text-xs text-[var(--text-secondary)]">
                  <input
                    type="checkbox"
                    checked={respectCeiling}
                    onChange={(e) => setRespectCeiling(e.target.checked)}
                    className="h-3.5 w-3.5 accent-[var(--accent)]"
                  />
                  Respeitar Preço Teto
                </label>
              </div>
            </Card>

            {/* Assets Filter Bar */}
            {stat.assets.length > 0 && (
              <div className="card-surface flex flex-wrap items-center justify-between gap-3 px-3.5 py-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Search input */}
                  <div className="relative">
                    <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-[var(--text-muted)]" />
                    <input
                      type="text"
                      value={searchQuery}
                      onChange={(e) => setSearchQuery(e.target.value)}
                      placeholder="Filtrar ticker ou nome..."
                      className="h-8 w-48 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] pl-8 pr-7 text-xs text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:border-[var(--accent)] focus:outline-none sm:w-56"
                    />
                    {searchQuery && (
                      <button
                        type="button"
                        onClick={() => setSearchQuery("")}
                        className="absolute right-2 top-1/2 -translate-y-1/2 text-[var(--text-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                        title="Limpar busca"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>

                  {/* Status filter pills */}
                  <div className="flex items-center gap-1 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 p-0.5">
                    {(["all", "Comprar", "Aguardar", "Evitar"] as const).map((st) => {
                      const active = statusFilter === st;
                      return (
                        <button
                          key={st}
                          type="button"
                          onClick={() => setStatusFilter(st)}
                          className={cn(
                            "rounded-md px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                            active
                              ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]",
                          )}
                        >
                          {st === "all" ? "Todos" : st}
                        </button>
                      );
                    })}
                  </div>

                  {/* Below ceiling toggle */}
                  {activeTab !== "renda_fixa" && (
                    <button
                      type="button"
                      onClick={() => setOnlyBelowCeiling((prev) => !prev)}
                      className={cn(
                        "flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-semibold transition-colors cursor-pointer",
                        onlyBelowCeiling
                          ? "border-[var(--accent)] bg-[var(--accent-soft)] text-[var(--accent)]"
                          : "border-[var(--border-subtle)] text-[var(--text-secondary)] hover:border-[var(--border-strong)] hover:text-[var(--text-primary)]",
                      )}
                      title="Mostrar apenas ativos com preço atual igual ou abaixo do Preço Teto"
                    >
                      <Filter className="h-3 w-3" />
                      Abaixo do Teto
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5">
                    <ArrowUpDown className="h-3.5 w-3.5 text-[var(--text-muted)]" />
                    <select
                      value={sortBy}
                      onChange={(e) =>
                        setSortBy(
                          e.target.value as
                            | "default"
                            | "invested_desc"
                            | "target_desc"
                            | "ticker_asc",
                        )
                      }
                      className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2 text-xs text-[var(--text-primary)] focus:border-[var(--accent)] focus:outline-none"
                    >
                      <option value="default">Ordem padrão</option>
                      <option value="invested_desc">Maior investido</option>
                      <option value="target_desc">Maior % meta</option>
                      <option value="ticker_asc">Ticker (A–Z)</option>
                    </select>
                  </div>

                  {hasActiveFilters && (
                    <div className="flex items-center gap-2">
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {filteredAssets.length} de {stat.assets.length}
                      </span>
                      <button
                        type="button"
                        onClick={clearFilters}
                        className="text-[11px] font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                      >
                        Limpar
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* Assets Table */}
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 text-xs font-semibold text-[var(--text-secondary)]">
                      <th className="px-3.5 py-3">Ativo / Código</th>
                      <th className="px-3.5 py-3">Status</th>
                      <th className="px-3.5 py-3 text-right">% Meta</th>
                      <th className="px-3.5 py-3 text-right">% Efetiva</th>
                      <th className="px-3.5 py-3 text-right">Preço Atual</th>
                      <th className="px-3.5 py-3 text-right">Preço Teto</th>
                      <th className="px-3.5 py-3 text-right">Qtd</th>
                      <th className="px-3.5 py-3 text-right">Investido</th>
                      <th className="px-3.5 py-3 text-right">Meta (R$)</th>
                      <th className="px-3.5 py-3 text-right">Comprar / Vender</th>
                      <th className="px-3.5 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {stat.assets.length === 0 ? (
                      <tr>
                        <td
                          colSpan={11}
                          className="px-4 py-10 text-center text-xs text-[var(--text-muted)]"
                        >
                          Nenhum ativo nesta sub-carteira. Clique em &ldquo;Adicionar Ativo&rdquo; para começar.
                        </td>
                      </tr>
                    ) : filteredAssets.length === 0 ? (
                      <tr>
                        <td
                          colSpan={11}
                          className="px-4 py-10 text-center text-xs text-[var(--text-muted)]"
                        >
                          Nenhum ativo corresponde aos filtros aplicados.{" "}
                          <button
                            type="button"
                            onClick={clearFilters}
                            className="font-semibold text-[var(--accent)] hover:underline cursor-pointer"
                          >
                            Limpar filtros
                          </button>
                        </td>
                      </tr>
                    ) : (
                      filteredAssets.map((asset) => {
                        const effectivePct =
                          asset.status === "Comprar" && stat.buyTargetSum > 0
                            ? asset.targetPct / stat.buyTargetSum
                            : 0;
                        const investedCents = Math.round(
                          asset.currentPriceCents * asset.quantity,
                        );
                        const targetValueCents = Math.round(
                          baseTotalCents * effectivePct,
                        );
                        const aboveCeiling =
                          asset.ceilingPriceCents != null &&
                          asset.ceilingPriceCents > 0 &&
                          asset.currentPriceCents > asset.ceilingPriceCents;

                        let deltaShares = 0;
                        if (asset.currentPriceCents > 0) {
                          const diffCents = targetValueCents - investedCents;
                          if (diffCents > 0) {
                            if (respectCeiling && aboveCeiling) {
                              deltaShares = 0;
                            } else {
                              deltaShares = Math.floor(
                                diffCents / asset.currentPriceCents,
                              );
                            }
                          } else if (diffCents < 0) {
                            deltaShares = Math.ceil(
                              diffCents / asset.currentPriceCents,
                            );
                          }
                        }

                        return (
                          <tr
                            key={asset.id}
                            onContextMenu={(e) =>
                              openMenu(e, [
                                {
                                  id: "edit",
                                  label: `Editar ${asset.ticker}`,
                                  icon: <Pencil className="h-3.5 w-3.5" />,
                                  onClick: () => openEditModal(asset),
                                },
                                {
                                  id: "toggle-status",
                                  label: `Alternar Status (${asset.status})`,
                                  icon: <RefreshCw className="h-3.5 w-3.5" />,
                                  onClick: () => quickToggleStatus(asset),
                                },
                                {
                                  id: "delete",
                                  label: `Excluir ${asset.ticker}`,
                                  icon: <Trash2 className="h-3.5 w-3.5" />,
                                  danger: true,
                                  dividerBefore: true,
                                  onClick: () => onDeleteAsset(asset.id),
                                },
                              ])
                            }
                            className="transition-colors hover:bg-[var(--bg-card-hover)]"
                          >
                            <td className="px-3.5 py-2.5">
                              <div className="font-num text-xs font-bold text-[var(--text-primary)]">
                                {asset.ticker}
                              </div>
                              <div className="max-w-[180px] truncate text-[11px] text-[var(--text-muted)]">
                                {asset.name}
                              </div>
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5">
                              <button
                                onClick={() => quickToggleStatus(asset)}
                                title="Clique para alternar Status"
                                className="cursor-pointer"
                              >
                                <Badge
                                  tone={
                                    asset.status === "Comprar"
                                      ? "positive"
                                      : asset.status === "Aguardar"
                                        ? "warning"
                                        : "negative"
                                  }
                                >
                                  {asset.status}
                                </Badge>
                              </button>
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs text-[var(--text-secondary)]">
                              {(asset.targetPct * 100).toFixed(1).replace(".", ",")}%
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs font-semibold text-[var(--text-primary)]">
                              {(effectivePct * 100).toFixed(1).replace(".", ",")}%
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs text-[var(--text-primary)]">
                              {formatCents(asset.currentPriceCents, privacyMode)}
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs">
                              {asset.ceilingPriceCents ? (
                                <span
                                  style={{
                                    color: aboveCeiling
                                      ? "var(--danger)"
                                      : "var(--accent)",
                                  }}
                                >
                                  {formatCents(asset.ceilingPriceCents, privacyMode)}
                                </span>
                              ) : (
                                <span className="text-[var(--text-muted)]">—</span>
                              )}
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs text-[var(--text-primary)]">
                              {privacyMode ? "••" : asset.quantity}
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs font-medium text-[var(--text-primary)]">
                              {formatCents(investedCents, privacyMode)}
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs text-[var(--text-secondary)]">
                              {formatCents(targetValueCents, privacyMode)}
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs font-bold">
                              {aboveCeiling && respectCeiling && asset.status === "Comprar" && targetValueCents > investedCents ? (
                                <Badge tone="warning">Acima teto</Badge>
                              ) : deltaShares > 0 ? (
                                <span className="text-[var(--accent)]">
                                  +{deltaShares} cotas
                                </span>
                              ) : deltaShares < 0 ? (
                                <span className="text-[var(--danger)]">
                                  {deltaShares} cotas
                                </span>
                              ) : (
                                <span className="text-[var(--text-muted)]">0</span>
                              )}
                            </td>
                            <td className="whitespace-nowrap px-3.5 py-2.5 text-right">
                              <div className="inline-flex items-center gap-1">
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7"
                                  onClick={() => openEditModal(asset)}
                                >
                                  <Pencil className="h-3.5 w-3.5" />
                                </Button>
                                <Button
                                  variant="ghost"
                                  size="icon"
                                  className="h-7 w-7 hover:text-[var(--danger)]"
                                  onClick={() => onDeleteAsset(asset.id)}
                                >
                                  <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                              </div>
                            </td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                  {stat.assets.length > 0 && (
                    <tfoot>
                      <tr className="border-t border-[var(--border-strong)] bg-[var(--bg-muted)]/60 text-xs font-bold">
                        <td className="px-3.5 py-3 text-[var(--text-primary)]" colSpan={2}>
                          TOTAL ({meta.shortLabel})
                        </td>
                        <td
                          className="font-num px-3.5 py-3 text-right"
                          style={{
                            color: metaClosed ? "var(--accent)" : "var(--warning)",
                          }}
                        >
                          {(stat.sumTargetPct * 100).toFixed(1).replace(".", ",")}%
                        </td>
                        <td className="font-num px-3.5 py-3 text-right text-[var(--text-primary)]">
                          {stat.buyTargetSum > 0 ? "100,0%" : "0,0%"}
                        </td>
                        <td colSpan={3} />
                        <td className="font-num px-3.5 py-3 text-right text-[var(--text-primary)]">
                          {formatCents(stat.totalInvestedCents, privacyMode)}
                        </td>
                        <td className="font-num px-3.5 py-3 text-right text-[var(--accent)]">
                          {formatCents(baseTotalCents, privacyMode)}
                        </td>
                        <td colSpan={2} className="px-3.5 py-3 text-right text-[11px] font-normal text-[var(--text-muted)]">
                          {!metaClosed && "⚠ % Meta deve somar 100%"}
                        </td>
                      </tr>
                    </tfoot>
                  )}
                </table>
              </div>
            </Card>
          </div>
        );
      })()}

      {/* Asset Create/Edit Modal */}
      <Modal
        open={modalOpen}
        title={editing ? `Editar ${editing.ticker}` : "Adicionar Ativo"}
        onClose={() => setModalOpen(false)}
      >
        <form onSubmit={handleSubmit} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Sub-carteira
              </label>
              <Select
                value={formPortfolio}
                onChange={(e) => setFormPortfolio(e.target.value as PortfolioId)}
              >
                {PORTFOLIOS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Código / Ticker
              </label>
              <div className="flex items-center gap-1.5">
                <Input
                  value={formTicker}
                  onChange={(e) => {
                    setFormTicker(e.target.value.toUpperCase());
                    setLookupStatus(null);
                  }}
                  placeholder="Ex: BBAS3, KNCR11, SELIC29"
                  required
                />
                {formPortfolio !== "renda_fixa" && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    disabled={lookingUp || formTicker.trim().length < 3}
                    onClick={() => runTickerLookup(formTicker)}
                    title="Buscar nome e cotação pelo código"
                  >
                    {lookingUp ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Search className="h-3.5 w-3.5" />
                    )}
                  </Button>
                )}
              </div>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Nome do Ativo
            </label>
            <Input
              value={formName}
              onChange={(e) => setFormName(e.target.value)}
              placeholder="Preenchido automaticamente pelo ticker (ou digite)"
              required
            />
            {lookingUp && (
              <p className="mt-1 text-[11px] text-[var(--accent)]">
                Buscando nome e cotação na B3...
              </p>
            )}
            {!lookingUp && lookupStatus && (
              <p className="mt-1 text-[11px] leading-snug text-[var(--text-muted)]">
                {lookupStatus}
              </p>
            )}
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Status
              </label>
              <Select
                value={formStatus}
                onChange={(e) => setFormStatus(e.target.value as AssetStatus)}
              >
                <option value="Comprar">Comprar</option>
                <option value="Aguardar">Aguardar</option>
                <option value="Evitar">Evitar</option>
              </Select>
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                % Meta na aba
              </label>
              <Input
                value={formTargetPctStr}
                onChange={(e) => setFormTargetPctStr(e.target.value)}
                placeholder="10"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Quantidade
              </label>
              <Input
                value={formQtyStr}
                onChange={(e) => setFormQtyStr(e.target.value)}
                placeholder="0"
                required
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Preço Atual (R$)
              </label>
              <Input
                value={formPriceStr}
                onChange={(e) => setFormPriceStr(e.target.value)}
                placeholder="0,00"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Preço Teto (R$) — opcional
              </label>
              <Input
                value={formCeilingStr}
                onChange={(e) => setFormCeilingStr(e.target.value)}
                placeholder="Ex: 25,00"
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">
              {editing ? "Salvar alterações" : "Adicionar"}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
