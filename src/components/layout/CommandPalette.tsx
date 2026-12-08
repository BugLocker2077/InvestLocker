import { useEffect, useMemo, useState } from "react";
import {
  ArrowLeftRight,
  CalendarClock,
  CreditCard,
  EyeOff,
  LayoutDashboard,
  Lock,
  PlusCircle,
  RefreshCw,
  Repeat,
  Search,
  Settings,
  TrendingUp,
} from "lucide-react";
import { Badge } from "@/components/ui/primitives";
import { formatCents, parseCurrencyToCents } from "@/lib/format";
import type {
  Category,
  InvestmentAsset,
  PageId,
  TransactionInput,
} from "@/types/finance";

interface CommandPaletteProps {
  open: boolean;
  onClose: () => void;
  assets: InvestmentAsset[];
  categories: Category[];
  lockEnabled: boolean;
  privacyMode: boolean;
  onNavigate: (page: PageId) => void;
  onQuickCreateTx: (input: TransactionInput) => Promise<void>;
  onTogglePrivacy: () => void;
  onRefreshMarket: () => void;
  onLockNow: () => void;
  onUnlockSecretMascots: () => Promise<void>;
}

interface ParsedQuickTx {
  kind: "expense" | "income";
  amountCents: number;
  description: string;
  category: string;
}

function parseQuickTransaction(
  raw: string,
  categories: Category[],
): ParsedQuickTx | null {
  const trimmed = raw.trim();
  const match = trimmed.match(
    /^(gasto|despesa|-|receita|ganho|\+)\s+([0-9.,]+)\s+(.+)$/i,
  );
  if (!match) return null;

  const prefix = match[1].toLowerCase();
  const kind: "expense" | "income" =
    prefix === "receita" || prefix === "ganho" || prefix === "+"
      ? "income"
      : "expense";
  const amountCents = parseCurrencyToCents(match[2]);
  const description = match[3].trim();
  if (amountCents <= 0 || !description) return null;

  // Try matching a category name inside the description
  const lower = description.toLowerCase();
  const matchedCat = categories.find(
    (c) => c.kind === kind && lower.includes(c.name.toLowerCase()),
  );

  let fallbackCat = "Outros";
  if (!matchedCat && kind === "expense") {
    if (/(ifood|mercado|padaria|lanche|almo|jantar|restaurante)/i.test(lower)) {
      fallbackCat = "Alimentação";
    } else if (/(uber|posto|gasolina|combust|carro|estacion)/i.test(lower)) {
      fallbackCat = "Transporte";
    } else if (/(farmac|médico|medico|saude|saúde|remedio)/i.test(lower)) {
      fallbackCat = "Saúde";
    } else if (/(steam|jogo|game|xbox|psn)/i.test(lower)) {
      fallbackCat = "Jogos";
    }
  } else if (!matchedCat && kind === "income") {
    if (/(sal[aá]rio)/i.test(lower)) fallbackCat = "Salário";
    else if (/(freela|ft)/i.test(lower)) fallbackCat = "Freelance (FTs)";
    else if (/(vale)/i.test(lower)) fallbackCat = "Vale Alimentação";
  }

  return {
    kind,
    amountCents,
    description,
    category: matchedCat?.name ?? fallbackCat,
  };
}

export function CommandPalette({
  open,
  onClose,
  assets,
  categories,
  lockEnabled,
  privacyMode,
  onNavigate,
  onQuickCreateTx,
  onTogglePrivacy,
  onRefreshMarket,
  onLockNow,
  onUnlockSecretMascots,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (open) setQuery("");
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  const parsedTx = useMemo(
    () => parseQuickTransaction(query, categories),
    [query, categories],
  );

  const navItems: { id: PageId; label: string; icon: typeof LayoutDashboard }[] = [
    { id: "dashboard", label: "Ir para Resumo Mensal", icon: LayoutDashboard },
    { id: "transactions", label: "Ir para Lançamentos", icon: ArrowLeftRight },
    { id: "recurring", label: "Ir para Despesas Fixas", icon: Repeat },
    { id: "installments", label: "Ir para Parcelamentos", icon: CreditCard },
    { id: "projection", label: "Ir para Projeção Mensal", icon: CalendarClock },
    { id: "goals", label: "Ir para Metas & Caixinhas", icon: PlusCircle },
    { id: "investments", label: "Ir para Carteira & Investimentos", icon: TrendingUp },
    { id: "settings", label: "Ir para Configurações", icon: Settings },
  ];

  const q = query.trim().toLowerCase();

  const matchingNav = navItems.filter(
    (item) => !q || item.label.toLowerCase().includes(q),
  );

  const matchingAssets = useMemo(() => {
    if (!q) return [];
    return assets
      .filter(
        (a) =>
          a.ticker.toLowerCase().includes(q) ||
          a.name.toLowerCase().includes(q),
      )
      .slice(0, 5);
  }, [assets, q]);

  const executeQuickTx = async () => {
    if (!parsedTx || busy) return;
    setBusy(true);
    try {
      const today = new Date();
      const iso = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
      await onQuickCreateTx({
        date: iso,
        kind: parsedTx.kind,
        category: parsedTx.category,
        description: parsedTx.description,
        amountCents: parsedTx.amountCents,
        paymentMethod: parsedTx.kind === "expense" ? "Cartão de crédito" : "Pix",
      });
      onClose();
    } finally {
      setBusy(false);
    }
  };

  if (!open) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/60 px-4 pt-24 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="card-surface w-full max-w-xl overflow-hidden shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-3 border-b border-[var(--border-subtle)] px-4 py-3">
          <Search className="h-4 w-4 shrink-0 text-[var(--text-muted)]" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                const normalized = query.trim().toLowerCase();
                if (
                  normalized === "buglocker" ||
                  normalized === "buglocker2077" ||
                  normalized === "2077"
                ) {
                  e.preventDefault();
                  void onUnlockSecretMascots();
                  onClose();
                  return;
                }
                if (parsedTx) {
                  e.preventDefault();
                  executeQuickTx();
                }
              }
            }}
            placeholder='Digite um comando, ticker (BBAS3) ou "gasto 45,90 ifood"...'
            className="w-full bg-transparent text-sm text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none"
          />
          <kbd className="rounded bg-[var(--bg-muted)] px-1.5 py-0.5 text-[10px] font-semibold text-[var(--text-muted)]">
            ESC
          </kbd>
        </div>

        <div className="max-h-96 overflow-y-auto p-2">
          {/* Quick transaction preview */}
          {parsedTx && (
            <button
              onClick={executeQuickTx}
              disabled={busy}
              className="mb-2 flex w-full items-center justify-between rounded-lg border border-[var(--accent)] bg-[var(--accent-soft)] px-3 py-2.5 text-left cursor-pointer"
            >
              <div className="flex items-center gap-2.5">
                <PlusCircle className="h-4 w-4 text-[var(--accent)]" />
                <div>
                  <div className="text-xs font-semibold text-[var(--text-primary)]">
                    Lançar {parsedTx.kind === "income" ? "Receita" : "Despesa"}:{" "}
                    {parsedTx.description}
                  </div>
                  <div className="text-[11px] text-[var(--text-secondary)]">
                    Categoria: {parsedTx.category} • Data: Hoje • Pressione Enter
                  </div>
                </div>
              </div>
              <span
                className="font-num text-sm font-bold"
                style={{
                  color:
                    parsedTx.kind === "income" ? "var(--accent)" : "var(--danger)",
                }}
              >
                {parsedTx.kind === "income" ? "+" : "-"}
                {formatCents(parsedTx.amountCents, privacyMode)}
              </span>
            </button>
          )}

          {/* Matching Assets */}
          {matchingAssets.length > 0 && (
            <div className="mb-2">
              <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Ativos na Carteira
              </div>
              {matchingAssets.map((a) => (
                <button
                  key={a.id}
                  onClick={() => {
                    onNavigate("investments");
                    onClose();
                  }}
                  className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-left text-xs hover:bg-[var(--bg-muted)] cursor-pointer"
                >
                  <div className="flex items-center gap-2">
                    <span className="font-num font-bold text-[var(--text-primary)]">
                      {a.ticker}
                    </span>
                    <span className="truncate text-[var(--text-secondary)]">
                      {a.name}
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <Badge
                      tone={
                        a.status === "Comprar"
                          ? "positive"
                          : a.status === "Aguardar"
                            ? "warning"
                            : "negative"
                      }
                    >
                      {a.status}
                    </Badge>
                    <span className="font-num text-[var(--text-primary)]">
                      {formatCents(a.currentPriceCents, privacyMode)}
                    </span>
                  </div>
                </button>
              ))}
            </div>
          )}

          {/* Quick Actions */}
          <div className="mb-2">
            <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
              Ações Rápidas
            </div>
            <button
              onClick={() => {
                onTogglePrivacy();
                onClose();
              }}
              className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <span className="flex items-center gap-2.5">
                <EyeOff className="h-3.5 w-3.5" />
                {privacyMode ? "Desativar Modo Privacidade" : "Ativar Modo Privacidade"}
              </span>
              <kbd className="text-[10px] text-[var(--text-muted)]">Alt+P</kbd>
            </button>

            <button
              onClick={() => {
                onNavigate("investments");
                onRefreshMarket();
                onClose();
              }}
              className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
            >
              <RefreshCw className="h-3.5 w-3.5" />
              Atualizar Cotações (B3 + BCB)
            </button>

            {lockEnabled && (
              <button
                onClick={() => {
                  onClose();
                  onLockNow();
                }}
                className="flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
              >
                <span className="flex items-center gap-2.5">
                  <Lock className="h-3.5 w-3.5" />
                  Bloquear Cofre Agora
                </span>
                <kbd className="text-[10px] text-[var(--text-muted)]">Ctrl+L</kbd>
              </button>
            )}
          </div>

          {/* Navigation */}
          {matchingNav.length > 0 && (
            <div>
              <div className="px-2.5 py-1 text-[10px] font-semibold tracking-wider text-[var(--text-muted)] uppercase">
                Navegação
              </div>
              {matchingNav.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.id}
                    onClick={() => {
                      onNavigate(item.id);
                      onClose();
                    }}
                    className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-xs text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] hover:text-[var(--text-primary)] cursor-pointer"
                  >
                    <Icon className="h-3.5 w-3.5" />
                    {item.label}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        <div className="flex items-center justify-between border-t border-[var(--border-subtle)] bg-[var(--bg-muted)]/40 px-4 py-2 text-[11px] text-[var(--text-muted)]">
          <span>Dica: digite &ldquo;gasto 35,50 padaria&rdquo; ou &ldquo;receita 1200 freela&rdquo;</span>
          <span>Ctrl+K</span>
        </div>
      </div>
    </div>
  );
}
