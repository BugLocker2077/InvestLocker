export type ThemeId =
  | "vault-obsidian"
  | "editorial-warm"
  | "minimal-light"
  | "pro-terminal";

export type DashboardStyleId = "bento" | "editorial" | "executive";

export type PageId =
  | "dashboard"
  | "transactions"
  | "recurring"
  | "installments"
  | "projection"
  | "goals"
  | "investments"
  | "guide"
  | "settings";

export interface Goal {
  id: number;
  name: string;
  targetCents: number;
  currentCents: number;
  deadlineMonth?: string | null; // YYYY-MM
  color: string;
}

export interface GoalInput {
  name: string;
  targetCents: number;
  currentCents: number;
  deadlineMonth?: string | null;
  color: string;
}

export interface UpdateCheckResult {
  currentVersion: string;
  latestVersion: string;
  updateAvailable: boolean;
  releaseUrl: string;
  downloadUrl?: string | null;
  assetName?: string | null;
  notes?: string | null;
}

export type PortfolioId =
  | "acoes_valorizacao"
  | "acoes_dividendos"
  | "fiis"
  | "renda_fixa"
  | "cripto";

export type AssetStatus = "Comprar" | "Aguardar" | "Evitar";

export interface InvestmentAsset {
  id: number;
  portfolio: PortfolioId;
  name: string;
  ticker: string;
  status: AssetStatus;
  targetPct: number; // 0.0..=1.0
  currentPriceCents: number;
  averagePriceCents?: number;
  ceilingPriceCents?: number | null;
  quantity: number;
  currency: string;
  updatedAt: string;
}

export interface InvestmentAssetInput {
  portfolio: PortfolioId;
  name: string;
  ticker: string;
  status: AssetStatus;
  targetPct: number;
  currentPriceCents: number;
  averagePriceCents?: number;
  ceilingPriceCents?: number | null;
  quantity: number;
  currency?: string;
}

export interface DividendEvent {
  id: number;
  ticker: string;
  assetName: string;
  eventType: string;
  paymentDate: string; // YYYY-MM-DD
  quantity: number;
  unitValueCents: number;
  totalCents: number;
}

export interface DividendEventInput {
  ticker: string;
  assetName: string;
  eventType: string;
  paymentDate: string;
  quantity: number;
  unitValueCents: number;
  totalCents: number;
}

export interface MarketIndicator {
  key: string;
  label: string;
  value: number;
  unit: string;
  referenceDate: string;
  updatedAt: string;
  error?: string | null;
}

export interface MarketRefreshResult {
  indicators: MarketIndicator[];
  updatedTickers: string[];
  failedTickers: string[];
}

export interface TickerLookupResult {
  ticker: string;
  name: string;
  priceCents: number;
  currency: string;
}

export interface Category {
  id: number;
  name: string;
  kind: "expense" | "income";
  color: string;
}

export interface Transaction {
  id: number;
  date: string; // YYYY-MM-DD
  kind: "expense" | "income";
  category: string;
  description: string;
  amountCents: number;
  paymentMethod?: string | null;
}

export interface TransactionInput {
  date: string;
  kind: "expense" | "income";
  category: string;
  description: string;
  amountCents: number;
  paymentMethod?: string | null;
}

export interface RecurringExpense {
  id: number;
  kind?: "expense" | "income";
  description: string;
  category: string;
  amountCents: number;
  startMonth: string; // YYYY-MM
  endMonth?: string | null; // YYYY-MM
}

export interface RecurringExpenseInput {
  kind?: "expense" | "income";
  description: string;
  category: string;
  amountCents: number;
  startMonth: string;
  endMonth?: string | null;
}

export interface Installment {
  id: number;
  description: string;
  category: string;
  totalCents: number;
  installmentsCount: number;
  startYear: number;
  startMonth: number;
}

export interface InstallmentInput {
  description: string;
  category: string;
  totalCents: number;
  installmentsCount: number;
  startYear: number;
  startMonth: number;
}

export interface CategoryTotal {
  category: string;
  totalCents: number;
}

export interface MonthlySummary {
  year: number;
  month: number;
  totalIncomeCents: number;
  totalExpenseCents: number;
  variableExpenseCents: number;
  fixedExpenseCents: number;
  installmentExpenseCents: number;
  balanceCents: number;
  savingsRate: number;
  expensesByCategory: CategoryTotal[];
  incomesByCategory: CategoryTotal[];
  overallIncomeCents: number;
  overallExpenseCents: number;
  overallBalanceCents: number;
}

export interface MonthlyHistoryPoint {
  year: number;
  month: number;
  label: string;
  incomeCents: number;
  expenseCents: number;
  fixedCents: number;
  installmentCents: number;
  variableExpenseCents: number;
  balanceCents: number;
  savingsRate: number;
  hasData: boolean;
}

export interface InstallmentReliefItem {
  installmentId: number;
  description: string;
  category: string;
  lastPaymentLabel: string;
  reliefYear: number;
  reliefMonth: number;
  reliefLabel: string;
  monthlyCents: number;
  remainingInstallments: number;
}

export type DashboardWidgetId =
  | "kpis"
  | "mascot"
  | "trend_chart"
  | "expense_donut"
  | "expense_breakdown_chart"
  | "portfolio_donut"
  | "categories"
  | "relief_timeline"
  | "overall_totals";

export type MascotCharacterId = "locky" | "owl" | "piggy";
export type MascotModeId = "dashboard" | "floating" | "both" | "off";

export interface DashboardWidgetConfig {
  id: DashboardWidgetId;
  visible: boolean;
  order: number;
}

export interface AppSettings {
  theme: ThemeId;
  dashboardStyle: DashboardStyleId;
  privacyMode: boolean;
  dashboardWidgets: DashboardWidgetConfig[];
  fixedIncomeTargetPct: number;
  brapiToken: string;
  animationsEnabled: boolean;
  mascotCharacter: MascotCharacterId;
  mascotMode: MascotModeId;
  lastBackupAt?: string | null;
  unlockedSecretMascots: boolean;
  autoRefreshQuotes: boolean;
  autoWaitAboveCeiling: boolean;
}
