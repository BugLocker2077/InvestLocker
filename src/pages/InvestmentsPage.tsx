import { useEffect, useMemo, useRef, useState } from "react";
import {
  AlertTriangle,
  ArrowUpDown,
  Calculator,
  Calendar,
  CheckCircle2,
  Coins,
  Filter,
  Loader2,
  Pencil,
  Plus,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
} from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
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
  DividendEvent,
  InvestmentAsset,
  InvestmentAssetInput,
  MarketIndicator,
  PortfolioId,
} from "@/types/finance";

interface InvestmentsPageProps {
  assets: InvestmentAsset[];
  indicators: MarketIndicator[];
  fixedIncomeTargetPct: number;
  autoWaitAboveCeiling: boolean;
  privacyMode: boolean;
  refreshing: boolean;
  onRefreshMarket: () => Promise<void>;
  onCreateAsset: (input: InvestmentAssetInput) => Promise<void>;
  onUpdateAsset: (id: number, input: InvestmentAssetInput) => Promise<void>;
  onDeleteAsset: (id: number) => Promise<void>;
  onUpdateFixedIncomeTarget: (pct: number) => Promise<void>;
}

type TabId = "overview" | PortfolioId | "proventos";

const MONTH_SHORT = [
  "Jan", "Fev", "Mar", "Abr", "Mai", "Jun",
  "Jul", "Ago", "Set", "Out", "Nov", "Dez",
];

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
  {
    id: "cripto",
    label: "Criptomoedas",
    shortLabel: "Cripto",
    color: "#06b6d4",
    desc: "Sub-carteira 100% independente com cotações ao vivo (Binance / CoinGecko)",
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
  autoWaitAboveCeiling,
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
  const [formAvgPriceStr, setFormAvgPriceStr] = useState("");
  const [formCeilingStr, setFormCeilingStr] = useState("");
  const [formQtyStr, setFormQtyStr] = useState("0");
  const [lookingUp, setLookingUp] = useState(false);
  const [lookupStatus, setLookupStatus] = useState<string | null>(null);
  const [formError, setFormError] = useState<string | null>(null);
  const lastLookedUpRef = useRef<string>("");

  const getEffectiveStatus = (asset: InvestmentAsset): AssetStatus => {
    if (!autoWaitAboveCeiling || asset.status === "Evitar") return asset.status;
    if (
      asset.ceilingPriceCents != null &&
      asset.ceilingPriceCents > 0 &&
      asset.currentPriceCents > 0
    ) {
      if (asset.currentPriceCents > asset.ceilingPriceCents && asset.status === "Comprar") {
        return "Aguardar";
      }
      if (asset.currentPriceCents <= asset.ceilingPriceCents && asset.status === "Aguardar") {
        return "Comprar";
      }
    }
    return asset.status;
  };

  // Dividends / Proventos state
  const [dividends, setDividends] = useState<DividendEvent[]>([]);
  const [divYear, setDivYear] = useState<number>(new Date().getFullYear());
  const [divImportMsg, setDivImportMsg] = useState<string | null>(null);
  const [divModalOpen, setDivModalOpen] = useState(false);
  const [divTicker, setDivTicker] = useState("");
  const [divAssetName, setDivAssetName] = useState("");
  const [divEventType, setDivEventType] = useState("Dividendo");
  const [divDate, setDivDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [divQtyStr, setDivQtyStr] = useState("0");
  const [divTotalStr, setDivTotalStr] = useState("");
  const b3DivInputRef = useRef<HTMLInputElement>(null);

  const loadDividends = async () => {
    try {
      const list = await api.listDividendEvents();
      setDividends(list);
    } catch {
      // ignore in browser preview
    }
  };

  useEffect(() => {
    void loadDividends();
  }, []);

  const handleImportB3Dividends = async (file: File) => {
    setDivImportMsg(null);
    try {
      const buf = await file.arrayBuffer();
      const lower = file.name.toLowerCase();
      let res: { imported: number; duplicates: number; skipped: number };
      if (lower.endsWith(".xlsx") || lower.endsWith(".xls")) {
        const bytes = new Uint8Array(buf);
        let binary = "";
        const chunk = 0x8000;
        for (let i = 0; i < bytes.length; i += chunk) {
          binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
        }
        res = await api.importB3DividendsXlsx(btoa(binary));
      } else {
        let text = new TextDecoder("utf-8", { fatal: false }).decode(buf);
        if (text.includes("\uFFFD")) {
          text = new TextDecoder("windows-1252").decode(buf);
        }
        res = await api.importB3DividendsCsv(text);
      }
      await loadDividends();
      setDivImportMsg(
        `Proventos B3 importados: ${res.imported} novo(s), ${res.duplicates} duplicado(s) ignorado(s), ${res.skipped} linha(s) pulada(s).`,
      );
    } catch (err) {
      setDivImportMsg(String(err));
    }
  };

  const handleCreateDividend = async (e: React.FormEvent) => {
    e.preventDefault();
    const totalCents = parseCurrencyToCents(divTotalStr);
    if (!divTicker.trim() || !divDate || totalCents <= 0) return;
    const qty = Number.parseFloat(divQtyStr.replace(",", ".")) || 0;
    const unitValueCents = qty > 0 ? Math.round(totalCents / qty) : totalCents;
    await api.createDividendEvent({
      ticker: divTicker.trim().toUpperCase(),
      assetName: divAssetName.trim() || divTicker.trim().toUpperCase(),
      eventType: divEventType,
      paymentDate: divDate,
      quantity: qty,
      unitValueCents,
      totalCents,
    });
    await loadDividends();
    setDivModalOpen(false);
    setDivTicker("");
    setDivAssetName("");
    setDivQtyStr("0");
    setDivTotalStr("");
  };

  const handleDeleteDividend = async (id: number) => {
    await api.deleteDividendEvent(id);
    await loadDividends();
  };

  const runTickerLookup = async (rawTicker: string) => {
    const clean = rawTicker.trim().toUpperCase();
    if (clean.length < 2 || formPortfolio === "renda_fixa") return;
    setLookingUp(true);
    setLookupStatus(null);
    try {
      const res = await api.lookupTicker(clean, formPortfolio);
      lastLookedUpRef.current = `${formPortfolio}:${clean}`;
      setFormName(res.name);
      if (res.priceCents > 0) {
        setFormPriceStr(centsToInputString(res.priceCents));
      }
      setLookupStatus(`Encontrado: ${res.name}`);
    } catch {
      setLookupStatus(
        formPortfolio === "cripto"
          ? "Cripto não encontrada na Binance/CoinGecko — você pode preencher manualmente."
          : "Ativo não encontrado na B3 — você pode preencher manualmente.",
      );
    } finally {
      setLookingUp(false);
    }
  };

  useEffect(() => {
    if (!modalOpen || editing || formPortfolio === "renda_fixa") return;
    const clean = formTicker.trim().toUpperCase();
    const lookupKey = `${formPortfolio}:${clean}`;
    const looksLikeB3Ticker = /^[A-Z0-9]{4,}[0-9]{1,2}F?$/.test(clean);
    const looksLikeCrypto = formPortfolio === "cripto" && /^[A-Z]{2,6}$/.test(clean);
    if ((!looksLikeB3Ticker && !looksLikeCrypto) || lookupKey === lastLookedUpRef.current) return;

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
        totalCostCents: number;
        totalProfitCents: number;
        hasCostBasis: boolean;
        sumTargetPct: number;
        buyTargetSum: number;
      }
    > = {
      acoes_valorizacao: { assets: [], totalInvestedCents: 0, totalCostCents: 0, totalProfitCents: 0, hasCostBasis: false, sumTargetPct: 0, buyTargetSum: 0 },
      acoes_dividendos: { assets: [], totalInvestedCents: 0, totalCostCents: 0, totalProfitCents: 0, hasCostBasis: false, sumTargetPct: 0, buyTargetSum: 0 },
      fiis: { assets: [], totalInvestedCents: 0, totalCostCents: 0, totalProfitCents: 0, hasCostBasis: false, sumTargetPct: 0, buyTargetSum: 0 },
      renda_fixa: { assets: [], totalInvestedCents: 0, totalCostCents: 0, totalProfitCents: 0, hasCostBasis: false, sumTargetPct: 0, buyTargetSum: 0 },
      cripto: { assets: [], totalInvestedCents: 0, totalCostCents: 0, totalProfitCents: 0, hasCostBasis: false, sumTargetPct: 0, buyTargetSum: 0 },
    };

    for (const a of assets) {
      const bucket = byId[a.portfolio];
      if (!bucket) continue;
      bucket.assets.push(a);
      const currentVal = Math.round(a.currentPriceCents * a.quantity);
      bucket.totalInvestedCents += currentVal;
      if ((a.averagePriceCents ?? 0) > 0 && a.quantity > 0) {
        const costVal = Math.round((a.averagePriceCents ?? 0) * a.quantity);
        bucket.totalCostCents += costVal;
        bucket.totalProfitCents += currentVal - costVal;
        bucket.hasCostBasis = true;
      }
      bucket.sumTargetPct += a.targetPct;
      if (getEffectiveStatus(a) === "Comprar") {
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
  }, [assets, fixedIncomeTargetPct, autoWaitAboveCeiling]);

  const contributionCents = parseCurrencyToCents(contributionInput);

  const openNewModal = (portfolio: PortfolioId) => {
    setEditing(null);
    setFormPortfolio(portfolio);
    setFormName("");
    setFormTicker("");
    setFormStatus("Comprar");
    setFormTargetPctStr("10");
    setFormPriceStr("");
    setFormAvgPriceStr("");
    setFormCeilingStr("");
    setFormQtyStr("0");
    setLookupStatus(null);
    setFormError(null);
    lastLookedUpRef.current = "";
    setModalOpen(true);
  };

  const openEditModal = (asset: InvestmentAsset) => {
    setEditing(asset);
    setFormPortfolio(asset.portfolio);
    setFormName(asset.name);
    setFormTicker(asset.ticker);
    setFormStatus(getEffectiveStatus(asset));
    setFormTargetPctStr((asset.targetPct * 100).toFixed(2).replace(/\.00$/, ""));
    setFormPriceStr(centsToInputString(asset.currentPriceCents));
    setFormAvgPriceStr(
      (asset.averagePriceCents ?? 0) > 0
        ? centsToInputString(asset.averagePriceCents ?? 0)
        : "",
    );
    setFormCeilingStr(
      asset.ceilingPriceCents != null
        ? centsToInputString(asset.ceilingPriceCents)
        : "",
    );
    setFormQtyStr(String(asset.quantity));
    setLookupStatus(null);
    setFormError(null);
    lastLookedUpRef.current = `${asset.portfolio}:${asset.ticker}`;
    setModalOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formTicker.trim() || !formName.trim()) return;
    setFormError(null);
    const targetPctNum = Number.parseFloat(formTargetPctStr.replace(",", "."));
    const qtyNum = Number.parseFloat(formQtyStr.replace(",", "."));
    const avgPriceCents = formAvgPriceStr.trim()
      ? parseCurrencyToCents(formAvgPriceStr)
      : 0;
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
      averagePriceCents: avgPriceCents > 0 ? avgPriceCents : 0,
      ceilingPriceCents: ceilingCents && ceilingCents > 0 ? ceilingCents : null,
      quantity: Number.isNaN(qtyNum) ? 0 : Math.max(0, qtyNum),
      currency: "BRL",
    };

    try {
      if (editing) await onUpdateAsset(editing.id, payload);
      else await onCreateAsset(payload);
      setModalOpen(false);
    } catch (err) {
      setFormError(String(err));
    }
  };

  const quickToggleStatus = async (asset: InvestmentAsset) => {
    const order: AssetStatus[] = ["Comprar", "Aguardar", "Evitar"];
    const currentStatus = getEffectiveStatus(asset);
    const nextStatus = order[(order.indexOf(currentStatus) + 1) % order.length];
    await onUpdateAsset(asset.id, {
      portfolio: asset.portfolio,
      name: asset.name,
      ticker: asset.ticker,
      status: nextStatus,
      targetPct: asset.targetPct,
      currentPriceCents: asset.currentPriceCents,
      averagePriceCents: asset.averagePriceCents ?? 0,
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

  const defaultModalPortfolio: PortfolioId =
    activeTab !== "overview" && activeTab !== "proventos"
      ? activeTab
      : "acoes_dividendos";

  return (
    <div
      className="space-y-4"
      onContextMenu={(e) => {
        // Only handle page-level right-click if not already handled by a table row
        if (e.defaultPrevented) return;
        const target = e.target as HTMLElement | null;
        if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA" || target.tagName === "SELECT")) {
          return;
        }
        openMenu(e, [
          {
            id: "add-asset",
            label: "Adicionar Ativo",
            icon: <Plus className="h-3.5 w-3.5" />,
            onClick: () => openNewModal(defaultModalPortfolio),
          },
          {
            id: "refresh-quotes",
            label: "Atualizar Cotações",
            icon: <RefreshCw className="h-3.5 w-3.5" />,
            onClick: () => void onRefreshMarket(),
          },
        ]);
      }}
    >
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
          <button
            onClick={() => setActiveTab("proventos")}
            className={cn(
              "flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors cursor-pointer",
              activeTab === "proventos"
                ? "bg-[var(--accent-soft)] text-[var(--accent)]"
                : "text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)]",
            )}
          >
            <Coins className="h-3.5 w-3.5" />
            Proventos
            <span className="text-[10px] opacity-70">({dividends.length})</span>
          </button>
        </div>

        {activeTab !== "overview" && activeTab !== "proventos" && (
          <Button size="sm" onClick={() => openNewModal(activeTab)}>
            <Plus className="h-3.5 w-3.5" />
            Adicionar Ativo
          </Button>
        )}

        {activeTab === "proventos" && (
          <div className="flex flex-wrap items-center gap-2">
            <input
              ref={b3DivInputRef}
              type="file"
              accept=".xlsx,.xls,.csv,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet,text/csv"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) void handleImportB3Dividends(f);
                e.target.value = "";
              }}
            />
            <Button
              variant="secondary"
              size="sm"
              onClick={() => b3DivInputRef.current?.click()}
            >
              <Upload className="h-3.5 w-3.5" />
              Importar Proventos B3 (.xlsx)
            </Button>
            <Button size="sm" onClick={() => setDivModalOpen(true)}>
              <Plus className="h-3.5 w-3.5" />
              Lançar Provento
            </Button>
          </div>
        )}
      </div>

      {/* 4A. OVERVIEW TAB */}
      {activeTab === "overview" && (
        <div className="space-y-4">
          {/* 5 KPI cards */}
          <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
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
      {activeTab !== "overview" && activeTab !== "proventos" && (() => {
        const meta = PORTFOLIOS.find((p) => p.id === activeTab)!;
        const stat = portfolioStats.byId[activeTab];
        const baseTotalCents = stat.totalInvestedCents + contributionCents;
        const metaClosed = Math.abs(stat.sumTargetPct - 1) < 0.001;

        // Buy & Hold (Só Comprar) allocation engine:
        // Never suggests selling assets in Aguardar/Evitar or over-allocated assets;
        // distributes exact contributionCents proportionally to positive deficits.
        const eligibleAssets = stat.assets.filter((a) => {
          const effSt = getEffectiveStatus(a);
          if (effSt !== "Comprar" || a.targetPct <= 0 || a.currentPriceCents <= 0) {
            return false;
          }
          const isAbove =
            a.ceilingPriceCents != null &&
            a.ceilingPriceCents > 0 &&
            a.currentPriceCents > a.ceilingPriceCents;
          return !(respectCeiling && isAbove);
        });

        const eligibleTargetSum = eligibleAssets.reduce((acc, a) => acc + a.targetPct, 0);
        const eligibleInvestedCents = eligibleAssets.reduce(
          (acc, a) => acc + Math.round(a.currentPriceCents * a.quantity),
          0,
        );
        const eligibleFutureTotal = eligibleInvestedCents + contributionCents;

        const deficits = new Map<number, number>();
        let totalDeficitCents = 0;
        for (const a of eligibleAssets) {
          const w = eligibleTargetSum > 0 ? a.targetPct / eligibleTargetSum : 0;
          const idealCents = Math.round(eligibleFutureTotal * w);
          const curCents = Math.round(a.currentPriceCents * a.quantity);
          const def = Math.max(0, idealCents - curCents);
          deficits.set(a.id, def);
          totalDeficitCents += def;
        }

        const suggestedSharesById = new Map<number, number>();
        let totalAllocatedCents = 0;
        let topPriorityAsset: { asset: InvestmentAsset; deficitCents: number } | null = null;

        if (contributionCents > 0) {
          for (const a of eligibleAssets) {
            const w = eligibleTargetSum > 0 ? a.targetPct / eligibleTargetSum : 0;
            const def = deficits.get(a.id) ?? 0;
            const allocCents =
              totalDeficitCents > 0
                ? Math.round(contributionCents * (def / totalDeficitCents))
                : Math.round(contributionCents * w);
            const shares =
              a.currentPriceCents > 0
                ? Math.floor(allocCents / a.currentPriceCents)
                : 0;
            suggestedSharesById.set(a.id, shares);
            totalAllocatedCents += shares * a.currentPriceCents;
          }
        } else {
          // Without contribution: highlight ONLY the #1 priority asset furthest behind its target %
          let bestGap = -Infinity;
          for (const a of eligibleAssets) {
            const w = eligibleTargetSum > 0 ? a.targetPct / eligibleTargetSum : 0;
            const curCents = Math.round(a.currentPriceCents * a.quantity);
            const curPct = eligibleInvestedCents > 0 ? curCents / eligibleInvestedCents : 0;
            const pctGap = w - curPct;
            const def = deficits.get(a.id) ?? 0;
            if (pctGap > bestGap) {
              bestGap = pctGap;
              topPriorityAsset = { asset: a, deficitCents: def };
            }
          }
        }
        const leftoverCents = Math.max(0, contributionCents - totalAllocatedCents);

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
            if (statusFilter !== "all" && getEffectiveStatus(asset) !== statusFilter) {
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
                    Modo Buy &amp; Hold (só comprar): distribui seu aporte entre os ativos mais atrás da meta, sem sugerir vendas
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-3">
                {contributionCents > 0 ? (
                  <div className="rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 px-2.5 py-1.5 text-[11px]">
                    <span className="text-[var(--text-muted)]">Todas juntas: </span>
                    <span className="font-num font-bold text-[var(--accent)]">
                      {formatCents(totalAllocatedCents, privacyMode)}
                    </span>
                    <span className="text-[var(--text-muted)]"> • Sobra: </span>
                    <span className="font-num font-semibold text-[var(--text-primary)]">
                      {formatCents(leftoverCents, privacyMode)}
                    </span>
                  </div>
                ) : topPriorityAsset ? (
                  <div className="rounded-lg border border-[var(--accent)]/35 bg-[var(--accent-soft)]/50 px-2.5 py-1.5 text-[11px]">
                    <span className="text-[var(--text-secondary)]">1º da fila: </span>
                    <span className="font-num font-bold text-[var(--accent)]">
                      {topPriorityAsset.asset.ticker}
                    </span>
                    {topPriorityAsset.deficitCents > 0 && (
                      <span className="text-[var(--text-muted)]">
                        {" "}
                        (falta {formatCents(topPriorityAsset.deficitCents, privacyMode)})
                      </span>
                    )}
                  </div>
                ) : null}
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
                      <th className="px-3.5 py-3 text-right">Sugestão de Aporte</th>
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
                        const effectiveStatus = getEffectiveStatus(asset);
                        const effectivePct =
                          effectiveStatus === "Comprar" && stat.buyTargetSum > 0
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

                        const buyShares = suggestedSharesById.get(asset.id) ?? 0;

                        return (
                          <tr
                            key={asset.id}
                            onContextMenu={(e) =>
                              openMenu(e, [
                                {
                                  id: "add-new",
                                  label: "Adicionar Ativo",
                                  icon: <Plus className="h-3.5 w-3.5" />,
                                  onClick: () => openNewModal(activeTab),
                                },
                                {
                                  id: "edit",
                                  label: `Editar ${asset.ticker}`,
                                  icon: <Pencil className="h-3.5 w-3.5" />,
                                  onClick: () => openEditModal(asset),
                                },
                                {
                                  id: "toggle-status",
                                  label: `Alternar Status (${effectiveStatus})`,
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
                                    effectiveStatus === "Comprar"
                                      ? "positive"
                                      : effectiveStatus === "Aguardar"
                                        ? "warning"
                                        : "negative"
                                  }
                                >
                                  {effectiveStatus}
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
                              <div>{formatCents(asset.currentPriceCents, privacyMode)}</div>
                              {(asset.averagePriceCents ?? 0) > 0 && (
                                <div className="text-[10px] text-[var(--text-muted)]">
                                  PM: {formatCents(asset.averagePriceCents ?? 0, privacyMode)}
                                </div>
                              )}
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
                              <div>{formatCents(investedCents, privacyMode)}</div>
                              {(asset.averagePriceCents ?? 0) > 0 && asset.quantity > 0 && (() => {
                                const costCents = Math.round(
                                  (asset.averagePriceCents ?? 0) * asset.quantity,
                                );
                                const pnlCents = investedCents - costCents;
                                const pnlPct = costCents > 0 ? pnlCents / costCents : 0;
                                return (
                                  <div
                                    className="text-[10px] font-semibold"
                                    style={{
                                      color:
                                        pnlCents >= 0 ? "var(--accent)" : "var(--danger)",
                                    }}
                                  >
                                    {pnlCents >= 0 ? "+" : ""}
                                    {formatCents(pnlCents, privacyMode)} (
                                    {pnlCents >= 0 ? "+" : ""}
                                    {formatPercent(pnlPct, privacyMode)})
                                  </div>
                                );
                              })()}
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs text-[var(--text-secondary)]">
                              {formatCents(targetValueCents, privacyMode)}
                            </td>
                            <td className="font-num whitespace-nowrap px-3.5 py-2.5 text-right text-xs font-bold">
                              {effectiveStatus === "Evitar" ? (
                                <span className="text-[var(--danger)]/80">Evitar</span>
                              ) : effectiveStatus === "Aguardar" ? (
                                <span className="text-[var(--text-muted)]">Manter</span>
                              ) : aboveCeiling && respectCeiling ? (
                                <Badge tone="warning">Acima teto</Badge>
                              ) : contributionCents > 0 ? (
                                buyShares > 0 ? (
                                  <span className="text-[var(--accent)]">
                                    +{buyShares} {buyShares === 1 ? "cota" : "cotas"}
                                  </span>
                                ) : (
                                  <span className="text-[var(--text-muted)]">Manter</span>
                                )
                              ) : topPriorityAsset?.asset.id === asset.id ? (
                                <Badge tone="positive">★ Prioridade #1</Badge>
                              ) : (
                                <span className="text-[var(--text-muted)]">—</span>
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
                          <div>{formatCents(stat.totalInvestedCents, privacyMode)}</div>
                          {stat.hasCostBasis && (
                            <div
                              className="text-[10px] font-semibold"
                              style={{
                                color:
                                  stat.totalProfitCents >= 0
                                    ? "var(--accent)"
                                    : "var(--danger)",
                              }}
                            >
                              {stat.totalProfitCents >= 0 ? "+" : ""}
                              {formatCents(stat.totalProfitCents, privacyMode)} (
                              {stat.totalProfitCents >= 0 ? "+" : ""}
                              {formatPercent(
                                stat.totalCostCents > 0
                                  ? stat.totalProfitCents / stat.totalCostCents
                                  : 0,
                                privacyMode,
                              )}
                              )
                            </div>
                          )}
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

      {/* 4C. PROVENTOS / DIVIDENDS TAB */}
      {activeTab === "proventos" && (() => {
        const availableYears = Array.from(
          new Set([
            new Date().getFullYear(),
            ...dividends.map((d) => Number.parseInt(d.paymentDate.slice(0, 4), 10)).filter((y) => !Number.isNaN(y)),
          ]),
        ).sort((a, b) => b - a);

        const yearEvents = dividends.filter((d) =>
          d.paymentDate.startsWith(String(divYear)),
        );
        const yearTotalCents = yearEvents.reduce((acc, d) => acc + d.totalCents, 0);
        const allTimeTotalCents = dividends.reduce((acc, d) => acc + d.totalCents, 0);

        const monthlyTotals = Array.from({ length: 12 }, (_, idx) => {
          const mm = String(idx + 1).padStart(2, "0");
          const sumCents = yearEvents
            .filter((d) => d.paymentDate.slice(5, 7) === mm)
            .reduce((acc, d) => acc + d.totalCents, 0);
          return {
            month: MONTH_SHORT[idx],
            total: sumCents / 100,
          };
        });

        const activeMonthsCount = monthlyTotals.filter((m) => m.total > 0).length;
        const avgMonthlyCents =
          activeMonthsCount > 0 ? Math.round(yearTotalCents / activeMonthsCount) : 0;

        const byTickerMap = new Map<string, number>();
        for (const ev of yearEvents) {
          byTickerMap.set(ev.ticker, (byTickerMap.get(ev.ticker) ?? 0) + ev.totalCents);
        }
        const topTickers = Array.from(byTickerMap.entries())
          .sort((a, b) => b[1] - a[1])
          .slice(0, 8);

        return (
          <div className="space-y-4">
            {divImportMsg && (
              <div className="rounded-xl border border-[var(--accent)]/40 bg-[var(--accent-soft)] px-4 py-2.5 text-xs text-[var(--text-primary)]">
                {divImportMsg}
              </div>
            )}

            {/* 3 KPIs */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <Card>
                <div className="flex items-center justify-between text-xs text-[var(--text-muted)]">
                  <span>Recebido em {divYear}</span>
                  <Calendar className="h-3.5 w-3.5 text-[var(--accent)]" />
                </div>
                <div className="font-num mt-2 text-2xl font-bold text-[var(--accent)]">
                  {formatCents(yearTotalCents, privacyMode)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {yearEvents.length} pagamento(s) no ano
                </div>
              </Card>

              <Card>
                <div className="text-xs text-[var(--text-muted)]">
                  Média Mensal ({divYear})
                </div>
                <div className="font-num mt-2 text-2xl font-bold text-[var(--text-primary)]">
                  {formatCents(avgMonthlyCents, privacyMode)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  Baseado em {activeMonthsCount} mês(es) com proventos
                </div>
              </Card>

              <Card>
                <div className="text-xs text-[var(--text-muted)]">
                  Total Histórico Acumulado
                </div>
                <div className="font-num mt-2 text-2xl font-bold text-[var(--text-primary)]">
                  {formatCents(allTimeTotalCents, privacyMode)}
                </div>
                <div className="mt-1 text-[11px] text-[var(--text-muted)]">
                  {dividends.length} provento(s) registrado(s)
                </div>
              </Card>
            </section>

            {/* Monthly Bar Chart + Top Payers */}
            <section className="grid grid-cols-1 gap-4 lg:grid-cols-12">
              <Card className="lg:col-span-8">
                <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                      Calendário Mensal de Proventos
                    </h2>
                    <p className="text-xs text-[var(--text-muted)]">
                      Dividendos, JCP e rendimentos de FIIs recebidos mês a mês
                    </p>
                  </div>
                  <select
                    value={divYear}
                    onChange={(e) => setDivYear(Number(e.target.value))}
                    className="h-8 rounded-lg border border-[var(--border-subtle)] bg-[var(--bg-input)] px-2.5 text-xs font-semibold text-[var(--text-primary)]"
                  >
                    {availableYears.map((y) => (
                      <option key={y} value={y}>
                        {y}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="h-56 w-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={monthlyTotals} margin={{ top: 6, right: 8, left: 0, bottom: 0 }}>
                      <CartesianGrid strokeDasharray="3 3" stroke="var(--border-subtle)" vertical={false} />
                      <XAxis dataKey="month" tick={{ fill: "var(--text-muted)", fontSize: 11 }} axisLine={false} tickLine={false} />
                      <YAxis
                        tick={{ fill: "var(--text-muted)", fontSize: 11 }}
                        axisLine={false}
                        tickLine={false}
                        tickFormatter={(v: number) => (privacyMode ? "••" : `R$${v}`)}
                      />
                      <Tooltip
                        contentStyle={{
                          backgroundColor: "var(--bg-card)",
                          borderColor: "var(--border-strong)",
                          borderRadius: "0.625rem",
                          color: "var(--text-primary)",
                          fontSize: "12px",
                        }}
                        formatter={(val: number) => [
                          formatCents(Math.round(val * 100), privacyMode),
                          "Recebido",
                        ]}
                      />
                      <Bar dataKey="total" fill="#10b981" radius={[6, 6, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Card>

              <Card className="lg:col-span-4">
                <h2 className="text-sm font-semibold text-[var(--text-primary)]">
                  Maiores Pagadores ({divYear})
                </h2>
                <p className="mt-0.5 text-xs text-[var(--text-muted)]">
                  Ranking de ativos por proventos líquidos
                </p>
                {topTickers.length === 0 ? (
                  <div className="py-10 text-center text-xs text-[var(--text-muted)]">
                    Importe seu CSV de Proventos da Área do Investidor B3 ou lance manualmente.
                  </div>
                ) : (
                  <div className="mt-3 space-y-2">
                    {topTickers.map(([ticker, cents]) => {
                      const pct = yearTotalCents > 0 ? cents / yearTotalCents : 0;
                      return (
                        <div key={ticker} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-num font-bold text-[var(--text-primary)]">
                              {ticker}
                            </span>
                            <span className="font-num font-semibold text-[var(--accent)]">
                              {formatCents(cents, privacyMode)}
                            </span>
                          </div>
                          <div className="h-1.5 w-full overflow-hidden rounded-full bg-[var(--bg-muted)]">
                            <div
                              className="h-full rounded-full bg-[var(--accent)]"
                              style={{ width: `${Math.max(4, pct * 100)}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </Card>
            </section>

            {/* Dividends Table */}
            <Card className="overflow-hidden p-0">
              <div className="overflow-x-auto">
                <table className="w-full text-left text-sm">
                  <thead>
                    <tr className="border-b border-[var(--border-subtle)] bg-[var(--bg-muted)]/50 text-xs font-semibold text-[var(--text-secondary)]">
                      <th className="px-4 py-3">Data</th>
                      <th className="px-4 py-3">Ativo</th>
                      <th className="px-4 py-3">Tipo</th>
                      <th className="px-4 py-3 text-right">Qtd</th>
                      <th className="px-4 py-3 text-right">Valor Unit.</th>
                      <th className="px-4 py-3 text-right">Total Líquido</th>
                      <th className="px-4 py-3 text-right">Ações</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[var(--border-subtle)]">
                    {yearEvents.length === 0 ? (
                      <tr>
                        <td
                          colSpan={7}
                          className="px-4 py-10 text-center text-xs text-[var(--text-muted)]"
                        >
                          Nenhum provento registrado em {divYear}. Clique em &ldquo;Importar Proventos B3 (.csv)&rdquo; ou &ldquo;Lançar Provento&rdquo;.
                        </td>
                      </tr>
                    ) : (
                      yearEvents.map((ev) => (
                        <tr
                          key={ev.id}
                          className="transition-colors hover:bg-[var(--bg-card-hover)]"
                        >
                          <td className="font-num whitespace-nowrap px-4 py-2.5 text-xs text-[var(--text-secondary)]">
                            {ev.paymentDate.split("-").reverse().join("/")}
                          </td>
                          <td className="px-4 py-2.5">
                            <div className="font-num text-xs font-bold text-[var(--text-primary)]">
                              {ev.ticker}
                            </div>
                            {ev.assetName && ev.assetName !== ev.ticker && (
                              <div className="max-w-[200px] truncate text-[11px] text-[var(--text-muted)]">
                                {ev.assetName}
                              </div>
                            )}
                          </td>
                          <td className="px-4 py-2.5">
                            <Badge tone="positive">{ev.eventType}</Badge>
                          </td>
                          <td className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs text-[var(--text-secondary)]">
                            {privacyMode ? "••" : ev.quantity}
                          </td>
                          <td className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs text-[var(--text-secondary)]">
                            {formatCents(ev.unitValueCents, privacyMode)}
                          </td>
                          <td className="font-num whitespace-nowrap px-4 py-2.5 text-right text-xs font-bold text-[var(--accent)]">
                            +{formatCents(ev.totalCents, privacyMode)}
                          </td>
                          <td className="px-4 py-2.5 text-right">
                            <Button
                              variant="ghost"
                              size="icon"
                              className="h-7 w-7 hover:text-[var(--danger)]"
                              onClick={() => void handleDeleteDividend(ev.id)}
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </Button>
                          </td>
                        </tr>
                      ))
                    )}
                  </tbody>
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
          {formError && (
            <div className="rounded-lg border border-[var(--danger)]/40 bg-[var(--danger-soft)] px-3 py-2 text-xs text-[var(--danger)]">
              {formError}
            </div>
          )}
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
                  placeholder={
                    formPortfolio === "cripto"
                      ? "Ex: BTC, ETH, SOL, USDT"
                      : "Ex: BBAS3, KNCR11, SELIC29"
                  }
                  required
                />
                {formPortfolio !== "renda_fixa" && (
                  <Button
                    type="button"
                    variant="secondary"
                    size="icon"
                    disabled={lookingUp || formTicker.trim().length < 2}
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

          <div className="grid grid-cols-3 gap-3">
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
                Preço Médio (R$)
              </label>
              <Input
                value={formAvgPriceStr}
                onChange={(e) => setFormAvgPriceStr(e.target.value)}
                placeholder="Opcional"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Preço Teto (R$)
              </label>
              <Input
                value={formCeilingStr}
                onChange={(e) => setFormCeilingStr(e.target.value)}
                placeholder="Opcional"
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

      {/* Manual Dividend Modal */}
      <Modal
        open={divModalOpen}
        title="Lançar Provento Recebido"
        onClose={() => setDivModalOpen(false)}
      >
        <form onSubmit={handleCreateDividend} className="space-y-3.5">
          <div className="grid grid-cols-2 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Ticker / Código
              </label>
              <Input
                value={divTicker}
                onChange={(e) => setDivTicker(e.target.value.toUpperCase())}
                placeholder="Ex: BBAS3, KNCR11"
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Tipo de Provento
              </label>
              <Select
                value={divEventType}
                onChange={(e) => setDivEventType(e.target.value)}
              >
                <option value="Dividendo">Dividendo</option>
                <option value="JCP">JCP</option>
                <option value="Rendimento">Rendimento (FII)</option>
                <option value="Outros">Outros</option>
              </Select>
            </div>
          </div>

          <div>
            <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
              Nome do Ativo (opcional)
            </label>
            <Input
              value={divAssetName}
              onChange={(e) => setDivAssetName(e.target.value)}
              placeholder="Ex: Banco do Brasil S.A."
            />
          </div>

          <div className="grid grid-cols-3 gap-3">
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Data Pagamento
              </label>
              <Input
                type="date"
                value={divDate}
                onChange={(e) => setDivDate(e.target.value)}
                required
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Qtd Cotas
              </label>
              <Input
                value={divQtyStr}
                onChange={(e) => setDivQtyStr(e.target.value)}
                placeholder="0"
              />
            </div>
            <div>
              <label className="mb-1 block text-xs font-medium text-[var(--text-secondary)]">
                Total Líquido (R$)
              </label>
              <Input
                value={divTotalStr}
                onChange={(e) => setDivTotalStr(e.target.value)}
                placeholder="0,00"
                required
              />
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button
              type="button"
              variant="secondary"
              onClick={() => setDivModalOpen(false)}
            >
              Cancelar
            </Button>
            <Button type="submit">Salvar Provento</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
