import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowUpCircle,
  Download,
  ExternalLink,
  EyeOff,
  Loader2,
  Lock,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { InteractiveTour, TOUR_STEPS } from "@/components/guide/InteractiveTour";
import { CommandPalette } from "@/components/layout/CommandPalette";
import { Sidebar } from "@/components/layout/Sidebar";
import { TopBar } from "@/components/layout/TopBar";
import { FloatingMascot } from "@/components/mascot/FloatingMascot";
import { buildMascotSpeeches } from "@/components/mascot/mascotEngine";
import { LockScreen } from "@/components/security/LockScreen";
import {
  ContextMenuProvider,
  type ContextMenuItem,
} from "@/components/ui/ContextMenu";
import { ToastProvider, useToast } from "@/components/ui/Toast";
import {
  APP_VERSION,
  WHATS_NEW_STORAGE_KEY,
  WhatsNewModal,
} from "@/components/ui/WhatsNewModal";
import { api, DEFAULT_SETTINGS } from "@/lib/api";
import { DashboardPage } from "@/pages/DashboardPage";
import { GoalsPage } from "@/pages/GoalsPage";
import { GuidePage } from "@/pages/GuidePage";
import { InstallmentsPage } from "@/pages/InstallmentsPage";
import { InvestmentsPage } from "@/pages/InvestmentsPage";
import { ProjectionPage } from "@/pages/ProjectionPage";
import { RecurringPage } from "@/pages/RecurringPage";
import { SettingsPage } from "@/pages/SettingsPage";
import { TransactionsPage } from "@/pages/TransactionsPage";
import type {
  AppSettings,
  Category,
  Goal,
  GoalInput,
  Installment,
  InstallmentInput,
  InstallmentReliefItem,
  InvestmentAsset,
  InvestmentAssetInput,
  MarketIndicator,
  MonthlyHistoryPoint,
  MonthlySummary,
  PageId,
  RecurringExpense,
  RecurringExpenseInput,
  Transaction,
  TransactionInput,
  UpdateCheckResult,
} from "@/types/finance";

const EMPTY_SUMMARY: MonthlySummary = {
  year: new Date().getFullYear(),
  month: new Date().getMonth() + 1,
  totalIncomeCents: 0,
  totalExpenseCents: 0,
  variableExpenseCents: 0,
  fixedExpenseCents: 0,
  installmentExpenseCents: 0,
  balanceCents: 0,
  savingsRate: 0,
  expensesByCategory: [],
  incomesByCategory: [],
  overallIncomeCents: 0,
  overallExpenseCents: 0,
  overallBalanceCents: 0,
};

function loadInitialPeriod(): { year: number; month: number } {
  const now = new Date();
  try {
    const raw = window.localStorage.getItem("investlocker:selectedPeriod");
    if (raw) {
      const parsed = JSON.parse(raw) as { year?: number; month?: number };
      if (
        typeof parsed.year === "number" &&
        typeof parsed.month === "number" &&
        parsed.year >= 2020 &&
        parsed.year <= 2040 &&
        parsed.month >= 1 &&
        parsed.month <= 12
      ) {
        return { year: parsed.year, month: parsed.month };
      }
    }
  } catch {
    // ignore storage errors
  }
  return { year: now.getFullYear(), month: now.getMonth() + 1 };
}

function AppShell() {
  const { showToast } = useToast();
  const initialPeriod = useMemo(() => loadInitialPeriod(), []);
  const [year, setYear] = useState(initialPeriod.year);
  const [month, setMonth] = useState(initialPeriod.month);
  const [activePage, setActivePage] = useState<PageId>("dashboard");
  const [sidebarCollapsed, setSidebarCollapsed] = useState(false);
  const [projectionMonths, setProjectionMonths] = useState(12);

  const [settings, setSettings] = useState<AppSettings>(DEFAULT_SETTINGS);
  const [categories, setCategories] = useState<Category[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [recurrings, setRecurrings] = useState<RecurringExpense[]>([]);
  const [installments, setInstallments] = useState<Installment[]>([]);
  const [goals, setGoals] = useState<Goal[]>([]);
  const [summary, setSummary] = useState<MonthlySummary>(EMPTY_SUMMARY);
  const [trendHistory, setTrendHistory] = useState<MonthlyHistoryPoint[]>([]);
  const [projectionHistory, setProjectionHistory] = useState<MonthlyHistoryPoint[]>([]);
  const [reliefItems, setReliefItems] = useState<InstallmentReliefItem[]>([]);

  const [investmentAssets, setInvestmentAssets] = useState<InvestmentAsset[]>([]);
  const [marketIndicators, setMarketIndicators] = useState<MarketIndicator[]>([]);
  const [refreshingMarket, setRefreshingMarket] = useState(false);

  const [commandOpen, setCommandOpen] = useState(false);
  const [tourActive, setTourActive] = useState(false);
  const [tourStep, setTourStep] = useState(0);
  const [lockEnabled, setLockEnabled] = useState(false);
  const [isLocked, setIsLocked] = useState(false);
  const [lockChecked, setLockChecked] = useState(false);
  const [settingsLoaded, setSettingsLoaded] = useState(false);
  const autoQuoteRefreshedRef = useRef(false);
  const [updateBanner, setUpdateBanner] = useState<UpdateCheckResult | null>(null);
  const [installingUpdate, setInstallingUpdate] = useState(false);
  const [whatsNewOpen, setWhatsNewOpen] = useState(false);

  const handleInstallUpdate = async (info: UpdateCheckResult) => {
    if (!info.downloadUrl) {
      try {
        await api.openExternalUrl(info.releaseUrl);
      } catch (err) {
        showToast(String(err));
      }
      return;
    }
    setInstallingUpdate(true);
    showToast(`Baixando InvestLocker v${info.latestVersion}...`);
    try {
      await api.downloadAndInstallUpdate(info.downloadUrl, info.assetName);
      showToast("Instalador iniciado! O InvestLocker será fechado para atualizar.");
    } catch (err) {
      showToast(String(err));
      setInstallingUpdate(false);
    }
  };

  const handleOpenExternal = async (url: string) => {
    try {
      await api.openExternalUrl(url);
    } catch (err) {
      showToast(String(err));
    }
  };

  useEffect(() => {
    try {
      window.localStorage.setItem(
        "investlocker:selectedPeriod",
        JSON.stringify({ year, month }),
      );
    } catch {
      // ignore storage errors
    }
  }, [year, month]);

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", settings.theme);
  }, [settings.theme]);

  useEffect(() => {
    document.documentElement.setAttribute(
      "data-animations",
      settings.animationsEnabled ? "on" : "off",
    );
  }, [settings.animationsEnabled]);

  const refreshAll = useCallback(async () => {
    const startIdx = year * 12 + (month - 1) - 3;
    const trendStartY = Math.floor(startIdx / 12);
    const trendStartM = ((startIdx % 12) + 12) % 12 + 1;

    const [cats, txs, recs, insts, sum, trend, proj, relief, assets, inds, goalList] =
      await Promise.all([
        api.getCategories(),
        api.listTransactions(),
        api.listRecurringExpenses(),
        api.listInstallments(),
        api.getMonthlySummary(year, month),
        api.getMonthlyHistory(trendStartY, trendStartM, 12),
        api.getMonthlyHistory(year, month, projectionMonths),
        api.getInstallmentReliefTimeline(year, month),
        api.listInvestmentAssets(),
        api.listMarketIndicators(),
        api.listGoals(),
      ]);

    setCategories(cats);
    setTransactions(txs);
    setRecurrings(recs);
    setInstallments(insts);
    setSummary(sum);
    setTrendHistory(trend);
    setProjectionHistory(proj);
    setReliefItems(relief);
    setInvestmentAssets(assets);
    setMarketIndicators(inds);
    setGoals(goalList);
  }, [year, month, projectionMonths]);

  const checkLockStatus = useCallback(async (lockIfEnabled = false) => {
    const status = await api.getLockStatus();
    setLockEnabled(status.enabled);
    if (lockIfEnabled && status.enabled) {
      setIsLocked(true);
    }
    setLockChecked(true);
  }, []);

  useEffect(() => {
    api
      .getSettings()
      .then((s) => {
        if (s && s.dashboardWidgets?.length) {
          // Merge any newly introduced optional widgets into existing saved config
          const existingIds = new Set(s.dashboardWidgets.map((w) => w.id));
          const mergedWidgets = [...s.dashboardWidgets];
          for (const defW of DEFAULT_SETTINGS.dashboardWidgets) {
            if (!existingIds.has(defW.id)) {
              mergedWidgets.push({ ...defW, order: mergedWidgets.length });
            }
          }
          setSettings({
            ...DEFAULT_SETTINGS,
            ...s,
            dashboardWidgets: mergedWidgets,
          });
        }
      })
      .finally(() => {
        setSettingsLoaded(true);
      });
    checkLockStatus(true);
  }, [checkLockStatus]);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // Silent automatic market quote refresh on startup (30-min cooldown, offline-safe)
  useEffect(() => {
    if (!settingsLoaded || !lockChecked || isLocked) return;
    if (!settings.autoRefreshQuotes || autoQuoteRefreshedRef.current) return;
    if (typeof window === "undefined" || !("__TAURI_INTERNALS__" in window)) return;

    const COOLDOWN_MS = 30 * 60 * 1000;
    const STORAGE_KEY = "investlocker:lastAutoQuoteRefreshAt";
    try {
      const lastRaw = window.localStorage.getItem(STORAGE_KEY);
      const lastTs = lastRaw ? Number(lastRaw) : 0;
      if (lastTs > 0 && Date.now() - lastTs < COOLDOWN_MS) {
        autoQuoteRefreshedRef.current = true;
        return;
      }
    } catch {
      // ignore storage errors
    }

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (cancelled || autoQuoteRefreshedRef.current) return;
      autoQuoteRefreshedRef.current = true;
      setRefreshingMarket(true);
      try {
        const res = await api.refreshMarketData();
        if (!cancelled) {
          setMarketIndicators(res.indicators);
          await refreshAll();
          try {
            window.localStorage.setItem(STORAGE_KEY, String(Date.now()));
          } catch {
            // ignore storage errors
          }
        }
      } catch {
        // Silent failure if offline — keeps cached SQLite quotes
      } finally {
        if (!cancelled) setRefreshingMarket(false);
      }
    }, 1500);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [settingsLoaded, lockChecked, isLocked, settings.autoRefreshQuotes, refreshAll]);

  // Show "What's New" modal once after updating to a new version
  useEffect(() => {
    if (!lockChecked || isLocked) return;
    if (typeof window === "undefined") return;
    if (new URLSearchParams(window.location.search).get("demo") === "1") return;
    try {
      const seen = window.localStorage.getItem(WHATS_NEW_STORAGE_KEY);
      if (seen !== APP_VERSION) {
        setWhatsNewOpen(true);
      }
    } catch {
      // ignore storage errors
    }
  }, [lockChecked, isLocked]);

  const handleCloseWhatsNew = () => {
    setWhatsNewOpen(false);
    try {
      window.localStorage.setItem(WHATS_NEW_STORAGE_KEY, APP_VERSION);
    } catch {
      // ignore storage errors
    }
  };

  // Silent automatic update check on app startup (once unlocked)
  useEffect(() => {
    if (!lockChecked || isLocked) return;
    let cancelled = false;
    api
      .checkForUpdates()
      .then((res) => {
        if (!cancelled && res.updateAvailable) {
          setUpdateBanner(res);
        }
      })
      .catch(() => {
        // Offline or GitHub unreachable — stay silent
      });
    return () => {
      cancelled = true;
    };
  }, [lockChecked, isLocked]);

  const persistSettings = useCallback(async (next: AppSettings) => {
    setSettings(next);
    await api.saveSettings(next);
  }, []);

  const handleTogglePrivacy = useCallback(() => {
    setSettings((prev) => {
      const next = { ...prev, privacyMode: !prev.privacyMode };
      void api.saveSettings(next);
      return next;
    });
  }, []);

  // Global keyboard shortcuts: Ctrl+K (Command Palette), Ctrl+L (Lock), Alt+P (Privacy)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isLocked) return;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setCommandOpen((o) => !o);
      } else if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === "l") {
        if (lockEnabled) {
          e.preventDefault();
          setIsLocked(true);
        }
      } else if (e.altKey && e.key.toLowerCase() === "p") {
        e.preventDefault();
        handleTogglePrivacy();
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [isLocked, lockEnabled, handleTogglePrivacy]);

  const handleLoadDemo = async () => {
    await api.loadDemoData(year, month);
    await refreshAll();
  };

  const handleClearAll = async () => {
    await api.clearAllData();
    await refreshAll();
  };

  const handleAddCategory = async (
    name: string,
    kind: "expense" | "income",
    color: string,
  ) => {
    await api.addCategory(name, kind, color);
    await refreshAll();
  };

  const handleDeleteCategory = async (id: number) => {
    await api.deleteCategory(id);
    await refreshAll();
  };

  const handleCreateTx = async (input: TransactionInput) => {
    await api.createTransaction(input);
    await refreshAll();
  };

  const handleUpdateTx = async (id: number, input: TransactionInput) => {
    await api.updateTransaction(id, input);
    await refreshAll();
  };

  const handleDeleteTx = async (id: number) => {
    const removed = transactions.find((t) => t.id === id);
    await api.deleteTransaction(id);
    await refreshAll();
    if (removed) {
      showToast(`Lançamento "${removed.description}" excluído`, {
        onUndo: async () => {
          await api.createTransaction({
            date: removed.date,
            kind: removed.kind,
            category: removed.category,
            description: removed.description,
            amountCents: removed.amountCents,
            paymentMethod: removed.paymentMethod,
          });
          await refreshAll();
        },
      });
    }
  };

  const handleCreateRec = async (input: RecurringExpenseInput) => {
    await api.createRecurringExpense(input);
    await refreshAll();
  };

  const handleUpdateRec = async (id: number, input: RecurringExpenseInput) => {
    await api.updateRecurringExpense(id, input);
    await refreshAll();
  };

  const handleDeleteRec = async (id: number) => {
    const removed = recurrings.find((r) => r.id === id);
    await api.deleteRecurringExpense(id);
    await refreshAll();
    if (removed) {
      showToast(`Despesa fixa "${removed.description}" excluída`, {
        onUndo: async () => {
          await api.createRecurringExpense({
            description: removed.description,
            category: removed.category,
            amountCents: removed.amountCents,
            startMonth: removed.startMonth,
            endMonth: removed.endMonth,
          });
          await refreshAll();
        },
      });
    }
  };

  const handleCreateInst = async (input: InstallmentInput) => {
    await api.createInstallment(input);
    await refreshAll();
  };

  const handleUpdateInst = async (id: number, input: InstallmentInput) => {
    await api.updateInstallment(id, input);
    await refreshAll();
  };

  const handleDeleteInst = async (id: number) => {
    const removed = installments.find((i) => i.id === id);
    await api.deleteInstallment(id);
    await refreshAll();
    if (removed) {
      showToast(`Parcelamento "${removed.description}" excluído`, {
        onUndo: async () => {
          await api.createInstallment({
            description: removed.description,
            category: removed.category,
            totalCents: removed.totalCents,
            installmentsCount: removed.installmentsCount,
            startYear: removed.startYear,
            startMonth: removed.startMonth,
          });
          await refreshAll();
        },
      });
    }
  };

  const handleCreateAsset = async (input: InvestmentAssetInput) => {
    await api.createInvestmentAsset(input);
    await refreshAll();
  };

  const handleUpdateAsset = async (id: number, input: InvestmentAssetInput) => {
    await api.updateInvestmentAsset(id, input);
    await refreshAll();
  };

  const handleDeleteAsset = async (id: number) => {
    const removed = investmentAssets.find((a) => a.id === id);
    await api.deleteInvestmentAsset(id);
    await refreshAll();
    if (removed) {
      showToast(`Ativo ${removed.ticker} excluído`, {
        onUndo: async () => {
          await api.createInvestmentAsset({
            portfolio: removed.portfolio,
            name: removed.name,
            ticker: removed.ticker,
            status: removed.status,
            targetPct: removed.targetPct,
            currentPriceCents: removed.currentPriceCents,
            ceilingPriceCents: removed.ceilingPriceCents,
            quantity: removed.quantity,
            currency: removed.currency,
          });
          await refreshAll();
        },
      });
    }
  };

  const handleCreateGoal = async (input: GoalInput) => {
    await api.createGoal(input);
    await refreshAll();
  };

  const handleUpdateGoal = async (id: number, input: GoalInput) => {
    await api.updateGoal(id, input);
    await refreshAll();
  };

  const handleDeleteGoal = async (goal: Goal) => {
    await api.deleteGoal(goal.id);
    await refreshAll();
    showToast(`Meta "${goal.name}" excluída`, {
      onUndo: async () => {
        await api.createGoal({
          name: goal.name,
          targetCents: goal.targetCents,
          currentCents: goal.currentCents,
          deadlineMonth: goal.deadlineMonth,
          color: goal.color,
        });
        await refreshAll();
      },
    });
  };

  const handleRefreshMarket = async () => {
    setRefreshingMarket(true);
    try {
      const res = await api.refreshMarketData();
      setMarketIndicators(res.indicators);
      await refreshAll();
      try {
        window.localStorage.setItem(
          "investlocker:lastAutoQuoteRefreshAt",
          String(Date.now()),
        );
      } catch {
        // ignore storage errors
      }
      const updatedCount = res.updatedTickers.length;
      const failedCount = res.failedTickers.length;
      if (failedCount > 0) {
        showToast(
          `${updatedCount} cotação(ões) atualizada(s), ${failedCount} sem retorno (usando cache)`,
        );
      } else {
        showToast(
          updatedCount > 0
            ? `${updatedCount} cotação(ões) + BCB atualizados!`
            : "Indicadores BCB e Dólar atualizados!",
        );
      }
    } catch {
      showToast("Falha ao consultar cotações (usando cache local)");
    } finally {
      setRefreshingMarket(false);
    }
  };

  const handleUnlockSecretMascots = async () => {
    if (settings.unlockedSecretMascots) {
      showToast("Segredo do BugLocker já estava desbloqueado!");
      return;
    }
    await persistSettings({ ...settings, unlockedSecretMascots: true });
    showToast("🔓 Segredo do BugLocker descoberto! Mascotes Athena e BitPig desbloqueados!");
  };

  const goToTourStep = (index: number) => {
    const safe = Math.max(0, Math.min(TOUR_STEPS.length - 1, index));
    setTourStep(safe);
    setActivePage(TOUR_STEPS[safe].page);
  };

  const startTour = () => {
    setTourActive(true);
    goToTourStep(0);
  };

  const mascotState = useMemo(
    () =>
      buildMascotSpeeches({
        summary,
        reliefItems,
        assets: investmentAssets,
        goals,
        fixedIncomeTargetPct: settings.fixedIncomeTargetPct,
        lastBackupAt: settings.lastBackupAt,
        privacyMode: settings.privacyMode,
      }),
    [
      summary,
      reliefItems,
      investmentAssets,
      goals,
      settings.fixedIncomeTargetPct,
      settings.lastBackupAt,
      settings.privacyMode,
    ],
  );

  const usdRate = useMemo(
    () => marketIndicators.find((i) => i.key === "USDBRL")?.value ?? null,
    [marketIndicators],
  );

  const globalContextItems = useMemo<ContextMenuItem[]>(() => {
    const items: ContextMenuItem[] = [
      {
        id: "cmd-palette",
        label: "Buscar / Lançar Rápido",
        icon: <Search className="h-3.5 w-3.5" />,
        shortcut: "Ctrl+K",
        onClick: () => setCommandOpen(true),
      },
      {
        id: "privacy",
        label: settings.privacyMode
          ? "Desativar Modo Privacidade"
          : "Ativar Modo Privacidade",
        icon: <EyeOff className="h-3.5 w-3.5" />,
        shortcut: "Alt+P",
        onClick: handleTogglePrivacy,
      },
      {
        id: "refresh-market",
        label: "Atualizar Cotações (B3 + BCB)",
        icon: <RefreshCw className="h-3.5 w-3.5" />,
        onClick: () => {
          setActivePage("investments");
          void handleRefreshMarket();
        },
      },
    ];
    if (lockEnabled) {
      items.push({
        id: "lock",
        label: "Bloquear Cofre",
        icon: <Lock className="h-3.5 w-3.5" />,
        shortcut: "Ctrl+L",
        dividerBefore: true,
        onClick: () => setIsLocked(true),
      });
    }
    return items;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [settings.privacyMode, lockEnabled, handleTogglePrivacy]);

  if (!lockChecked) {
    return <div className="h-screen w-screen bg-[var(--bg-app)]" />;
  }

  if (isLocked) {
    return (
      <LockScreen
        onUnlock={async (secret) => {
          const ok = await api.verifyAppLock(secret);
          if (ok) setIsLocked(false);
          return ok;
        }}
        onRecovered={() => {
          setIsLocked(false);
          checkLockStatus(false);
        }}
        onEmergencyReset={async () => {
          setIsLocked(false);
          setLockEnabled(false);
          await refreshAll();
        }}
      />
    );
  }

  return (
    <ContextMenuProvider globalItems={globalContextItems}>
    <div className="flex h-screen w-screen overflow-hidden bg-[var(--bg-app)] text-[var(--text-primary)]">
      <Sidebar
        activePage={activePage}
        onSelectPage={setActivePage}
        collapsed={sidebarCollapsed}
        onToggleCollapse={() => setSidebarCollapsed((c) => !c)}
      />

      <div className="flex min-w-0 flex-1 flex-col overflow-hidden">
        <TopBar
          activePage={activePage}
          year={year}
          month={month}
          onChangePeriod={(y, m) => {
            setYear(y);
            setMonth(m);
          }}
          privacyMode={settings.privacyMode}
          onTogglePrivacy={handleTogglePrivacy}
          onOpenCommandPalette={() => setCommandOpen(true)}
          lockEnabled={lockEnabled}
          onLockNow={() => setIsLocked(true)}
          usdRate={usdRate}
          onClickUsd={() => {
            setActivePage("investments");
            if (!usdRate) void handleRefreshMarket();
          }}
        />

        {updateBanner && (
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[var(--accent)]/40 bg-[var(--accent-soft)] px-6 py-2 text-xs">
            <div className="flex flex-wrap items-center gap-2.5 text-[var(--text-primary)]">
              <ArrowUpCircle className="h-4 w-4 shrink-0 text-[var(--accent)]" />
              <span>
                Nova versão <strong>v{updateBanner.latestVersion}</strong> disponível
                (atual: v{updateBanner.currentVersion}).
              </span>
              {updateBanner.downloadUrl && (
                <button
                  type="button"
                  disabled={installingUpdate}
                  onClick={() => void handleInstallUpdate(updateBanner)}
                  className="inline-flex items-center gap-1.5 rounded-md bg-[var(--accent)] px-2.5 py-1 text-[11px] font-semibold text-[#04140e] transition-opacity hover:opacity-90 disabled:opacity-60 cursor-pointer"
                >
                  {installingUpdate ? (
                    <Loader2 className="h-3 w-3 animate-spin" />
                  ) : (
                    <Download className="h-3 w-3" />
                  )}
                  {installingUpdate ? "Baixando instalador..." : "Baixar e instalar agora"}
                </button>
              )}
              <button
                type="button"
                onClick={() => void handleOpenExternal(updateBanner.releaseUrl)}
                className="inline-flex items-center gap-1 font-semibold text-[var(--accent)] hover:underline cursor-pointer"
              >
                <ExternalLink className="h-3 w-3" />
                Ver no GitHub
              </button>
            </div>
            <button
              onClick={() => setUpdateBanner(null)}
              disabled={installingUpdate}
              className="rounded p-0.5 text-[var(--text-secondary)] hover:bg-[var(--bg-muted)] cursor-pointer disabled:opacity-40"
              title="Dispensar aviso"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto p-6">
          <div key={activePage} className="page-enter mx-auto max-w-7xl">
            {activePage === "dashboard" && (
              <DashboardPage
                year={year}
                month={month}
                summary={summary}
                history={trendHistory}
                reliefItems={reliefItems}
                assets={investmentAssets}
                fixedIncomeTargetPct={settings.fixedIncomeTargetPct}
                privacyMode={settings.privacyMode}
                dashboardStyle={settings.dashboardStyle}
                widgets={settings.dashboardWidgets}
                mascotCharacter={settings.mascotCharacter}
                mascotMode={settings.mascotMode}
                mascotSpeeches={mascotState.speeches}
                animationsEnabled={settings.animationsEnabled}
                onLoadDemo={handleLoadDemo}
                onOpenSettings={() => setActivePage("settings")}
                onOpenInvestments={() => setActivePage("investments")}
              />
            )}

            {activePage === "transactions" && (
              <TransactionsPage
                year={year}
                month={month}
                transactions={transactions}
                categories={categories}
                privacyMode={settings.privacyMode}
                onCreate={handleCreateTx}
                onUpdate={handleUpdateTx}
                onDelete={handleDeleteTx}
              />
            )}

            {activePage === "recurring" && (
              <RecurringPage
                year={year}
                month={month}
                recurrings={recurrings}
                categories={categories}
                privacyMode={settings.privacyMode}
                onCreate={handleCreateRec}
                onUpdate={handleUpdateRec}
                onDelete={handleDeleteRec}
              />
            )}

            {activePage === "installments" && (
              <InstallmentsPage
                year={year}
                month={month}
                installments={installments}
                categories={categories}
                privacyMode={settings.privacyMode}
                onCreate={handleCreateInst}
                onUpdate={handleUpdateInst}
                onDelete={handleDeleteInst}
              />
            )}

            {activePage === "projection" && (
              <ProjectionPage
                history={projectionHistory}
                monthsCount={projectionMonths}
                onChangeMonthsCount={setProjectionMonths}
                privacyMode={settings.privacyMode}
                selectedYear={year}
                selectedMonth={month}
              />
            )}

            {activePage === "goals" && (
              <GoalsPage
                goals={goals}
                privacyMode={settings.privacyMode}
                onCreate={handleCreateGoal}
                onUpdate={handleUpdateGoal}
                onDelete={handleDeleteGoal}
              />
            )}

            {activePage === "investments" && (
              <InvestmentsPage
                assets={investmentAssets}
                indicators={marketIndicators}
                fixedIncomeTargetPct={settings.fixedIncomeTargetPct}
                autoWaitAboveCeiling={settings.autoWaitAboveCeiling}
                privacyMode={settings.privacyMode}
                refreshing={refreshingMarket}
                onRefreshMarket={handleRefreshMarket}
                onCreateAsset={handleCreateAsset}
                onUpdateAsset={handleUpdateAsset}
                onDeleteAsset={handleDeleteAsset}
                onUpdateFixedIncomeTarget={(pct) =>
                  persistSettings({ ...settings, fixedIncomeTargetPct: pct })
                }
              />
            )}

            {activePage === "guide" && (
              <GuidePage
                onStartTour={startTour}
                onNavigate={setActivePage}
              />
            )}

            {activePage === "settings" && (
              <SettingsPage
                settings={settings}
                categories={categories}
                lockEnabled={lockEnabled}
                onSaveSettings={persistSettings}
                onAddCategory={handleAddCategory}
                onDeleteCategory={handleDeleteCategory}
                onLoadDemo={handleLoadDemo}
                onClearAll={handleClearAll}
                onLockStatusChanged={() => checkLockStatus(false)}
                onDataImported={refreshAll}
                onUnlockSecretMascots={handleUnlockSecretMascots}
                onOpenWhatsNew={() => setWhatsNewOpen(true)}
              />
            )}
          </div>
        </main>
      </div>

      <FloatingMascot
        character={settings.mascotCharacter}
        mood={mascotState.primaryMood}
        speeches={mascotState.speeches}
        autoRotate={settings.animationsEnabled}
        hidden={
          tourActive ||
          (settings.mascotMode !== "floating" && settings.mascotMode !== "both")
        }
      />

      <InteractiveTour
        active={tourActive}
        stepIndex={tourStep}
        onStepChange={goToTourStep}
        onClose={() => setTourActive(false)}
        onLoadDemo={handleLoadDemo}
        onOpenPalette={() => setCommandOpen(true)}
      />

      <WhatsNewModal open={whatsNewOpen} onClose={handleCloseWhatsNew} />

      <CommandPalette
        open={commandOpen}
        onClose={() => setCommandOpen(false)}
        assets={investmentAssets}
        categories={categories}
        lockEnabled={lockEnabled}
        privacyMode={settings.privacyMode}
        onNavigate={setActivePage}
        onQuickCreateTx={handleCreateTx}
        onTogglePrivacy={handleTogglePrivacy}
        onRefreshMarket={handleRefreshMarket}
        onLockNow={() => setIsLocked(true)}
        onUnlockSecretMascots={handleUnlockSecretMascots}
      />
    </div>
    </ContextMenuProvider>
  );
}

export function App() {
  return (
    <ToastProvider>
      <AppShell />
    </ToastProvider>
  );
}

export default App;
