import { invoke } from "@tauri-apps/api/core";
import type {
  AppSettings,
  Category,
  DividendEvent,
  DividendEventInput,
  Goal,
  GoalInput,
  Installment,
  InstallmentInput,
  InstallmentReliefItem,
  InvestmentAsset,
  InvestmentAssetInput,
  MarketIndicator,
  MarketRefreshResult,
  MonthlyHistoryPoint,
  MonthlySummary,
  PortfolioId,
  RecurringExpense,
  RecurringExpenseInput,
  TickerLookupResult,
  Transaction,
  TransactionInput,
  UpdateCheckResult,
} from "@/types/finance";

export const DEFAULT_SETTINGS: AppSettings = {
  theme: "vault-obsidian",
  dashboardStyle: "executive",
  privacyMode: false,
  fixedIncomeTargetPct: 0.1,
  brapiToken: "",
  animationsEnabled: true,
  mascotCharacter: "locky",
  mascotMode: "both",
  lastBackupAt: null,
  unlockedSecretMascots: false,
  autoRefreshQuotes: true,
  autoWaitAboveCeiling: true,
  dashboardWidgets: [
    { id: "kpis", visible: true, order: 0 },
    { id: "mascot", visible: true, order: 1 },
    { id: "trend_chart", visible: true, order: 2 },
    { id: "expense_donut", visible: false, order: 3 },
    { id: "expense_breakdown_chart", visible: false, order: 4 },
    { id: "portfolio_donut", visible: false, order: 5 },
    { id: "categories", visible: true, order: 6 },
    { id: "relief_timeline", visible: true, order: 7 },
    { id: "overall_totals", visible: true, order: 8 },
  ],
};

function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

function isDemoPreview(): boolean {
  return (
    typeof window !== "undefined" &&
    !isTauriRuntime() &&
    new URLSearchParams(window.location.search).get("demo") === "1"
  );
}

const DEMO_PREVIEW_ASSETS: InvestmentAsset[] = [
  { id: 1, portfolio: "acoes_valorizacao", name: "Prio S.A.", ticker: "PRIO3", status: "Comprar", targetPct: 0.3, currentPriceCents: 4450, ceilingPriceCents: 6000, quantity: 35, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 2, portfolio: "acoes_valorizacao", name: "Klabin S.A.", ticker: "KLBN4", status: "Comprar", targetPct: 0.25, currentPriceCents: 395, ceilingPriceCents: 550, quantity: 220, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 3, portfolio: "acoes_valorizacao", name: "B3 S.A.", ticker: "B3SA3", status: "Aguardar", targetPct: 0.25, currentPriceCents: 1340, ceilingPriceCents: 1400, quantity: 80, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 4, portfolio: "acoes_valorizacao", name: "Vivara Participações", ticker: "VIVA3", status: "Comprar", targetPct: 0.2, currentPriceCents: 2180, ceilingPriceCents: 2600, quantity: 30, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 5, portfolio: "acoes_dividendos", name: "Banco do Brasil S.A.", ticker: "BBAS3", status: "Comprar", targetPct: 0.3, currentPriceCents: 2740, ceilingPriceCents: 3200, quantity: 90, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 6, portfolio: "acoes_dividendos", name: "BB Seguridade", ticker: "BBSE3", status: "Aguardar", targetPct: 0.25, currentPriceCents: 3620, ceilingPriceCents: 3550, quantity: 40, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 7, portfolio: "acoes_dividendos", name: "Vale S.A.", ticker: "VALE3", status: "Comprar", targetPct: 0.25, currentPriceCents: 5980, ceilingPriceCents: 7500, quantity: 28, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 8, portfolio: "acoes_dividendos", name: "Itaúsa S.A.", ticker: "ITSA4", status: "Comprar", targetPct: 0.2, currentPriceCents: 1025, ceilingPriceCents: 1150, quantity: 140, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 9, portfolio: "fiis", name: "Kinea Rendimentos Imobiliários", ticker: "KNCR11", status: "Comprar", targetPct: 0.35, currentPriceCents: 10320, ceilingPriceCents: 10600, quantity: 24, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 10, portfolio: "fiis", name: "Kinea Securities FII", ticker: "KNSC11", status: "Comprar", targetPct: 0.35, currentPriceCents: 895, ceilingPriceCents: 950, quantity: 180, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 11, portfolio: "fiis", name: "Pátria Escritórios FII", ticker: "HGRE11", status: "Aguardar", targetPct: 0.3, currentPriceCents: 11250, ceilingPriceCents: 11000, quantity: 12, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 12, portfolio: "renda_fixa", name: "Tesouro Selic 2029", ticker: "SELIC29", status: "Comprar", targetPct: 0.6, currentPriceCents: 10000, ceilingPriceCents: null, quantity: 22, currency: "BRL", updatedAt: "2026-12-08" },
  { id: 13, portfolio: "renda_fixa", name: "CDB Liquidez Diária 110% CDI", ticker: "CDB110", status: "Comprar", targetPct: 0.4, currentPriceCents: 10000, ceilingPriceCents: null, quantity: 14, currency: "BRL", updatedAt: "2026-12-08" },
];

const DEMO_PREVIEW_INDICATORS: MarketIndicator[] = [
  { key: "SELIC", label: "Selic Meta", value: 13.75, unit: "% a.a.", referenceDate: "08/12/2026", updatedAt: "2026-12-08", error: null },
  { key: "CDI", label: "CDI Anualizado", value: 13.65, unit: "% a.a.", referenceDate: "08/12/2026", updatedAt: "2026-12-08", error: null },
  { key: "IPCA", label: "IPCA Mensal", value: 0.38, unit: "% mês", referenceDate: "11/2026", updatedAt: "2026-12-08", error: null },
  { key: "IGPM", label: "IGP-M Mensal", value: 0.52, unit: "% mês", referenceDate: "11/2026", updatedAt: "2026-12-08", error: null },
  { key: "USDBRL", label: "Dólar (USD/BRL)", value: 5.68, unit: "R$", referenceDate: "Ao vivo", updatedAt: "2026-12-08", error: null },
];

const DEMO_PREVIEW_GOALS: Goal[] = [
  { id: 1, name: "Reserva de Emergência (6 meses)", targetCents: 1800000, currentCents: 1120000, deadlineMonth: "2027-06", color: "#10b981" },
  { id: 2, name: "Troca de Notebook / Setup", targetCents: 650000, currentCents: 380000, deadlineMonth: "2027-03", color: "#3b82f6" },
  { id: 3, name: "Viagem de Férias", targetCents: 500000, currentCents: 500000, deadlineMonth: "2026-12", color: "#f59e0b" },
];

export const api = {
  getCategories: () =>
    isTauriRuntime()
      ? invoke<Category[]>("get_categories")
      : Promise.resolve<Category[]>([
          { id: 1, name: "Alimentação", kind: "expense", color: "#f59e0b" },
          { id: 2, name: "Assinaturas", kind: "expense", color: "#8b5cf6" },
          { id: 3, name: "Moradia", kind: "expense", color: "#3b82f6" },
          { id: 4, name: "Transporte", kind: "expense", color: "#06b6d4" },
          { id: 5, name: "Lazer", kind: "expense", color: "#f97316" },
          { id: 6, name: "Saúde", kind: "expense", color: "#ef4444" },
          { id: 7, name: "Empréstimos", kind: "expense", color: "#e11d48" },
          { id: 8, name: "Investimentos", kind: "expense", color: "#10b981" },
          { id: 9, name: "Outros", kind: "expense", color: "#64748b" },
          { id: 10, name: "Salário", kind: "income", color: "#10b981" },
          { id: 11, name: "Vale Alimentação", kind: "income", color: "#22c55e" },
          { id: 12, name: "Freelance (FTs)", kind: "income", color: "#06b6d4" },
          { id: 13, name: "Outros", kind: "income", color: "#64748b" },
        ]),

  addCategory: (name: string, kind: "expense" | "income", color: string) =>
    invoke<Category>("add_category", { name, kind, color }),

  deleteCategory: (id: number) => invoke<void>("delete_category", { id }),

  listTransactions: (params?: {
    kind?: "expense" | "income";
    year?: number;
    month?: number;
  }) =>
    isTauriRuntime()
      ? invoke<Transaction[]>("list_transactions", {
          kind: params?.kind ?? null,
          year: params?.year ?? null,
          month: params?.month ?? null,
        })
      : Promise.resolve<Transaction[]>([]),

  createTransaction: (input: TransactionInput) =>
    invoke<Transaction>("create_transaction", { input }),

  updateTransaction: (id: number, input: TransactionInput) =>
    invoke<Transaction>("update_transaction", { id, input }),

  deleteTransaction: (id: number) => invoke<void>("delete_transaction", { id }),

  listRecurringExpenses: () =>
    isTauriRuntime()
      ? invoke<RecurringExpense[]>("list_recurring_expenses")
      : Promise.resolve<RecurringExpense[]>([]),

  createRecurringExpense: (input: RecurringExpenseInput) =>
    invoke<RecurringExpense>("create_recurring_expense", { input }),

  updateRecurringExpense: (id: number, input: RecurringExpenseInput) =>
    invoke<RecurringExpense>("update_recurring_expense", { id, input }),

  deleteRecurringExpense: (id: number) =>
    invoke<void>("delete_recurring_expense", { id }),

  listInstallments: () =>
    isTauriRuntime()
      ? invoke<Installment[]>("list_installments")
      : Promise.resolve<Installment[]>([]),

  createInstallment: (input: InstallmentInput) =>
    invoke<Installment>("create_installment", { input }),

  updateInstallment: (id: number, input: InstallmentInput) =>
    invoke<Installment>("update_installment", { id, input }),

  deleteInstallment: (id: number) => invoke<void>("delete_installment", { id }),

  getMonthlySummary: (year: number, month: number) =>
    isTauriRuntime()
      ? invoke<MonthlySummary>("get_monthly_summary", { year, month })
      : isDemoPreview()
        ? Promise.resolve<MonthlySummary>({
            year,
            month,
            totalIncomeCents: 785000,
            totalExpenseCents: 492000,
            variableExpenseCents: 168000,
            fixedExpenseCents: 203370,
            installmentExpenseCents: 120630,
            balanceCents: 293000,
            savingsRate: 0.373,
            expensesByCategory: [
              { category: "Moradia", totalCents: 176990 },
              { category: "Alimentação", totalCents: 98500 },
              { category: "Empréstimos", totalCents: 78000 },
              { category: "Transporte", totalCents: 62500 },
              { category: "Educação", totalCents: 48000 },
              { category: "Lazer", totalCents: 28010 },
            ],
            incomesByCategory: [
              { category: "Salário", totalCents: 580000 },
              { category: "Freelance (FTs)", totalCents: 120000 },
              { category: "Vale Alimentação", totalCents: 85000 },
            ],
            overallIncomeCents: 4620000,
            overallExpenseCents: 3180000,
            overallBalanceCents: 1440000,
          })
        : Promise.resolve<MonthlySummary>({
            year,
            month,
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
          }),

  getMonthlyHistory: (
    startYear: number,
    startMonth: number,
    monthsCount: number,
  ) =>
    isTauriRuntime()
      ? invoke<MonthlyHistoryPoint[]>("get_monthly_history", {
          startYear,
          startMonth,
          monthsCount,
        })
      : isDemoPreview()
        ? Promise.resolve<MonthlyHistoryPoint[]>(
            Array.from({ length: monthsCount }, (_, idx) => {
              const totalM = startYear * 12 + (startMonth - 1) + idx;
              const y = Math.floor(totalM / 12);
              const m = (totalM % 12) + 1;
              const inc = idx <= 4 ? 680000 + (idx % 3) * 52000 : 665000;
              const exp = idx <= 4 ? 510000 - idx * 14000 : 320000 - Math.min(idx, 8) * 12000;
              return {
                year: y,
                month: m,
                label: `${String(m).padStart(2, "0")}/${y}`,
                incomeCents: inc,
                expenseCents: exp,
                fixedCents: 203370,
                installmentCents: Math.max(0, 140000 - idx * 15000),
                variableExpenseCents: Math.max(0, exp - 203370 - Math.max(0, 140000 - idx * 15000)),
                balanceCents: inc - exp,
                savingsRate: inc > 0 ? (inc - exp) / inc : 0,
                hasData: true,
              };
            }),
          )
        : Promise.resolve<MonthlyHistoryPoint[]>([]),

  getInstallmentReliefTimeline: (fromYear: number, fromMonth: number) =>
    isTauriRuntime()
      ? invoke<InstallmentReliefItem[]>("get_installment_relief_timeline", {
          fromYear,
          fromMonth,
        })
      : isDemoPreview()
        ? Promise.resolve<InstallmentReliefItem[]>([
            { installmentId: 1, description: "Monitor Ultrawide", category: "Lazer", lastPaymentLabel: "02/2027", reliefYear: 2027, reliefMonth: 3, reliefLabel: "03/2027", monthlyCents: 60000, remainingInstallments: 3 },
            { installmentId: 2, description: "Financiamento Equipamento", category: "Empréstimos", lastPaymentLabel: "04/2027", reliefYear: 2027, reliefMonth: 5, reliefLabel: "05/2027", monthlyCents: 60000, remainingInstallments: 5 },
            { installmentId: 3, description: "Notebook Trabalho", category: "Educação", lastPaymentLabel: "08/2027", reliefYear: 2027, reliefMonth: 9, reliefLabel: "09/2027", monthlyCents: 48000, remainingInstallments: 9 },
          ])
        : Promise.resolve<InstallmentReliefItem[]>([]),

  getSettings: () =>
    isTauriRuntime()
      ? invoke<AppSettings>("get_settings")
      : Promise.resolve<AppSettings>(DEFAULT_SETTINGS),

  saveSettings: (settings: AppSettings) =>
    isTauriRuntime()
      ? invoke<AppSettings>("save_settings", { settings })
      : Promise.resolve<AppSettings>(settings),

  loadDemoData: (year: number, month: number) =>
    invoke<void>("load_demo_data", { year, month }),

  clearAllData: () => invoke<void>("clear_all_data"),

  listInvestmentAssets: (portfolio?: PortfolioId) =>
    isTauriRuntime()
      ? invoke<InvestmentAsset[]>("list_investment_assets", {
          portfolio: portfolio ?? null,
        })
      : isDemoPreview()
        ? Promise.resolve<InvestmentAsset[]>(
            portfolio
              ? DEMO_PREVIEW_ASSETS.filter((a) => a.portfolio === portfolio)
              : DEMO_PREVIEW_ASSETS,
          )
        : Promise.resolve<InvestmentAsset[]>([]),

  createInvestmentAsset: (input: InvestmentAssetInput) =>
    invoke<InvestmentAsset>("create_investment_asset", { input }),

  updateInvestmentAsset: (id: number, input: InvestmentAssetInput) =>
    invoke<InvestmentAsset>("update_investment_asset", { id, input }),

  deleteInvestmentAsset: (id: number) =>
    invoke<void>("delete_investment_asset", { id }),

  listMarketIndicators: () =>
    isTauriRuntime()
      ? invoke<MarketIndicator[]>("list_market_indicators")
      : isDemoPreview()
        ? Promise.resolve<MarketIndicator[]>(DEMO_PREVIEW_INDICATORS)
        : Promise.resolve<MarketIndicator[]>([]),

  refreshMarketData: () =>
    isTauriRuntime()
      ? invoke<MarketRefreshResult>("refresh_market_data")
      : Promise.resolve<MarketRefreshResult>({
          indicators: [],
          updatedTickers: [],
          failedTickers: [],
        }),

  lookupTicker: (ticker: string, portfolio?: PortfolioId) =>
    invoke<TickerLookupResult>("lookup_ticker", {
      ticker,
      portfolio: portfolio ?? null,
    }),

  listDividendEvents: () =>
    isTauriRuntime()
      ? invoke<DividendEvent[]>("list_dividend_events")
      : Promise.resolve<DividendEvent[]>([]),

  createDividendEvent: (input: DividendEventInput) =>
    invoke<DividendEvent>("create_dividend_event", { input }),

  deleteDividendEvent: (id: number) =>
    invoke<void>("delete_dividend_event", { id }),

  importB3DividendsCsv: (csvContent: string) =>
    invoke<{ imported: number; duplicates: number; skipped: number }>(
      "import_b3_dividends_csv",
      { csvContent },
    ),

  importB3DividendsXlsx: (fileBase64: string) =>
    invoke<{ imported: number; duplicates: number; skipped: number }>(
      "import_b3_dividends_xlsx",
      { fileBase64 },
    ),

  getLockStatus: () =>
    isTauriRuntime()
      ? invoke<{ enabled: boolean }>("get_lock_status")
      : Promise.resolve({ enabled: false }),

  setAppLock: (secret: string) =>
    invoke<{ recoveryKey: string }>("set_app_lock", { secret }),

  verifyAppLock: (secret: string) =>
    invoke<boolean>("verify_app_lock", { secret }),

  removeAppLock: (currentSecret: string) =>
    invoke<void>("remove_app_lock", { currentSecret }),

  regenerateRecoveryKey: (currentSecret: string) =>
    invoke<{ recoveryKey: string }>("regenerate_recovery_key", { currentSecret }),

  recoverWithKey: (recoveryKey: string, newSecret: string) =>
    invoke<{ recoveryKey: string }>("recover_with_key", {
      recoveryKey,
      newSecret,
    }),

  emergencyResetVault: (confirmation: string) =>
    invoke<void>("emergency_reset_vault", { confirmation }),

  exportEncryptedBackup: (passphrase: string) =>
    invoke<string>("export_encrypted_backup", { passphrase }),

  importEncryptedBackup: (content: string, passphrase: string) =>
    invoke<string>("import_encrypted_backup", { content, passphrase }),

  exportTransactionsCsv: () => invoke<string>("export_transactions_csv"),

  importTransactionsCsv: (csvContent: string, defaultKind: "expense" | "income") =>
    invoke<{ imported: number; skipped: number }>("import_transactions_csv", {
      csvContent,
      defaultKind,
    }),

  checkForUpdates: () =>
    isTauriRuntime()
      ? invoke<UpdateCheckResult>("check_for_updates")
      : Promise.resolve<UpdateCheckResult>({
          currentVersion: "0.2.4",
          latestVersion: "0.2.4",
          updateAvailable: false,
          releaseUrl: "https://github.com/BugLocker2077/InvestLocker/releases",
          downloadUrl: null,
          assetName: null,
          notes: "Modo preview no navegador.",
        }),

  openExternalUrl: (url: string) =>
    isTauriRuntime()
      ? invoke<void>("open_external_url", { url })
      : Promise.resolve(void window.open(url, "_blank", "noopener,noreferrer")),

  downloadAndInstallUpdate: (downloadUrl: string, assetName?: string | null) =>
    isTauriRuntime()
      ? invoke<string>("download_and_install_update", {
          downloadUrl,
          assetName: assetName ?? null,
        })
      : Promise.reject(new Error("Instalação automática disponível apenas no app desktop.")),

  importOfxStatement: (ofxContent: string) =>
    invoke<{ imported: number; duplicates: number; skipped: number }>(
      "import_ofx_statement",
      { ofxContent },
    ),

  importB3PositionsCsv: (csvContent: string, defaultStockPortfolio: PortfolioId) =>
    invoke<{ created: number; updated: number; skipped: number }>(
      "import_b3_positions_csv",
      { csvContent, defaultStockPortfolio },
    ),

  previewB3PositionsCsv: (csvContent: string) =>
    invoke<
      {
        ticker: string;
        name: string;
        quantity: number;
        priceCents: number;
        suggestedPortfolio: PortfolioId;
        existingPortfolio: PortfolioId | null;
      }[]
    >("preview_b3_positions_csv", { csvContent }),

  previewB3PositionsXlsx: (fileBase64: string) =>
    invoke<
      {
        ticker: string;
        name: string;
        quantity: number;
        priceCents: number;
        suggestedPortfolio: PortfolioId;
        existingPortfolio: PortfolioId | null;
      }[]
    >("preview_b3_positions_xlsx", { fileBase64 }),

  commitB3PositionsImport: (
    items: {
      ticker: string;
      name: string;
      quantity: number;
      priceCents: number;
      portfolio: PortfolioId | "ignore";
    }[],
  ) =>
    invoke<{ created: number; updated: number; skipped: number }>(
      "commit_b3_positions_import",
      { items },
    ),

  listGoals: () =>
    isTauriRuntime()
      ? invoke<Goal[]>("list_goals")
      : isDemoPreview()
        ? Promise.resolve<Goal[]>(DEMO_PREVIEW_GOALS)
        : Promise.resolve<Goal[]>([]),

  createGoal: (input: GoalInput) => invoke<Goal>("create_goal", { input }),

  updateGoal: (id: number, input: GoalInput) =>
    invoke<Goal>("update_goal", { id, input }),

  deleteGoal: (id: number) => invoke<void>("delete_goal", { id }),
};
