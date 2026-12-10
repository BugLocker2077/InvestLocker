use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Category {
    pub id: i64,
    pub name: String,
    pub kind: String, // "expense" | "income"
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Transaction {
    pub id: i64,
    pub date: String, // YYYY-MM-DD
    pub kind: String, // "expense" | "income"
    pub category: String,
    pub description: String,
    pub amount_cents: i64,
    pub payment_method: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TransactionInput {
    pub date: String,
    pub kind: String,
    pub category: String,
    pub description: String,
    pub amount_cents: i64,
    pub payment_method: Option<String>,
}

fn default_recurring_kind() -> String {
    "expense".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecurringExpense {
    pub id: i64,
    #[serde(default = "default_recurring_kind")]
    pub kind: String, // "expense" | "income"
    pub description: String,
    pub category: String,
    pub amount_cents: i64,
    pub start_month: String, // YYYY-MM
    pub end_month: Option<String>, // YYYY-MM
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecurringExpenseInput {
    #[serde(default = "default_recurring_kind")]
    pub kind: String, // "expense" | "income"
    pub description: String,
    pub category: String,
    pub amount_cents: i64,
    pub start_month: String,
    pub end_month: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Installment {
    pub id: i64,
    pub description: String,
    pub category: String,
    pub total_cents: i64,
    pub installments_count: i32,
    pub start_year: i32,
    pub start_month: i32, // 1..=12
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallmentInput {
    pub description: String,
    pub category: String,
    pub total_cents: i64,
    pub installments_count: i32,
    pub start_year: i32,
    pub start_month: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CategoryTotal {
    pub category: String,
    pub total_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthlySummary {
    pub year: i32,
    pub month: i32,
    pub total_income_cents: i64,
    pub total_expense_cents: i64,
    pub variable_expense_cents: i64,
    pub fixed_expense_cents: i64,
    pub installment_expense_cents: i64,
    pub balance_cents: i64,
    pub savings_rate: f64,
    pub expenses_by_category: Vec<CategoryTotal>,
    pub incomes_by_category: Vec<CategoryTotal>,
    pub overall_income_cents: i64,
    pub overall_expense_cents: i64,
    pub overall_balance_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MonthlyHistoryPoint {
    pub year: i32,
    pub month: i32,
    pub label: String, // MM/YYYY
    pub income_cents: i64,
    pub expense_cents: i64,
    pub fixed_cents: i64,
    pub installment_cents: i64,
    pub variable_expense_cents: i64,
    pub balance_cents: i64,
    pub savings_rate: f64,
    pub has_data: bool,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallmentReliefItem {
    pub installment_id: i64,
    pub description: String,
    pub category: String,
    pub last_payment_label: String, // MM/YYYY
    pub relief_year: i32,
    pub relief_month: i32,
    pub relief_label: String, // MM/YYYY (month after last installment)
    pub monthly_cents: i64,
    pub remaining_installments: i32,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DashboardWidgetConfig {
    pub id: String,
    pub visible: bool,
    pub order: i32,
}

fn default_dashboard_style() -> String {
    "executive".to_string()
}

fn default_fixed_income_target() -> f64 {
    0.10
}

fn default_true() -> bool {
    true
}

fn default_mascot_character() -> String {
    "locky".to_string()
}

fn default_mascot_mode() -> String {
    "both".to_string()
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub theme: String, // "vault-obsidian" | "editorial-warm" | "minimal-light" | "pro-terminal"
    #[serde(default = "default_dashboard_style")]
    pub dashboard_style: String, // "bento" | "editorial" | "executive"
    pub privacy_mode: bool,
    pub dashboard_widgets: Vec<DashboardWidgetConfig>,
    #[serde(default = "default_fixed_income_target")]
    pub fixed_income_target_pct: f64,
    #[serde(default)]
    pub brapi_token: String,
    #[serde(default = "default_true")]
    pub animations_enabled: bool,
    #[serde(default = "default_mascot_character")]
    pub mascot_character: String, // "locky" | "owl" | "piggy"
    #[serde(default = "default_mascot_mode")]
    pub mascot_mode: String, // "dashboard" | "floating" | "both" | "off"
    #[serde(default)]
    pub last_backup_at: Option<String>,
    #[serde(default)]
    pub unlocked_secret_mascots: bool,
    #[serde(default = "default_true")]
    pub auto_refresh_quotes: bool,
    #[serde(default = "default_true")]
    pub auto_wait_above_ceiling: bool,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            theme: "vault-obsidian".to_string(),
            dashboard_style: "executive".to_string(),
            privacy_mode: false,
            fixed_income_target_pct: 0.10,
            brapi_token: String::new(),
            animations_enabled: true,
            mascot_character: "locky".to_string(),
            mascot_mode: "both".to_string(),
            last_backup_at: None,
            unlocked_secret_mascots: false,
            auto_refresh_quotes: true,
            auto_wait_above_ceiling: true,
            dashboard_widgets: vec![
                DashboardWidgetConfig {
                    id: "kpis".to_string(),
                    visible: true,
                    order: 0,
                },
                DashboardWidgetConfig {
                    id: "mascot".to_string(),
                    visible: true,
                    order: 1,
                },
                DashboardWidgetConfig {
                    id: "trend_chart".to_string(),
                    visible: true,
                    order: 2,
                },
                DashboardWidgetConfig {
                    id: "expense_donut".to_string(),
                    visible: false,
                    order: 3,
                },
                DashboardWidgetConfig {
                    id: "expense_breakdown_chart".to_string(),
                    visible: false,
                    order: 4,
                },
                DashboardWidgetConfig {
                    id: "portfolio_donut".to_string(),
                    visible: false,
                    order: 5,
                },
                DashboardWidgetConfig {
                    id: "categories".to_string(),
                    visible: true,
                    order: 6,
                },
                DashboardWidgetConfig {
                    id: "relief_timeline".to_string(),
                    visible: true,
                    order: 7,
                },
                DashboardWidgetConfig {
                    id: "overall_totals".to_string(),
                    visible: true,
                    order: 8,
                },
            ],
        }
    }
}

/* =========================================================
   PHASE 2: INVESTMENTS & MARKET DATA MODELS
   ========================================================= */

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvestmentAsset {
    pub id: i64,
    pub portfolio: String, // "acoes_valorizacao" | "acoes_dividendos" | "fiis" | "renda_fixa" | "cripto"
    pub name: String,
    pub ticker: String,
    pub status: String, // "Comprar" | "Aguardar" | "Evitar"
    pub target_pct: f64, // 0.0..=1.0 (e.g. 0.10 for 10%)
    pub current_price_cents: i64,
    #[serde(default)]
    pub average_price_cents: i64,
    pub ceiling_price_cents: Option<i64>,
    pub quantity: f64,
    pub currency: String, // "BRL" | "USD"
    pub updated_at: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct InvestmentAssetInput {
    pub portfolio: String,
    pub name: String,
    pub ticker: String,
    pub status: String,
    pub target_pct: f64,
    pub current_price_cents: i64,
    #[serde(default)]
    pub average_price_cents: i64,
    pub ceiling_price_cents: Option<i64>,
    pub quantity: f64,
    pub currency: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DividendEvent {
    pub id: i64,
    pub ticker: String,
    pub asset_name: String,
    pub event_type: String, // "Dividendo" | "JCP" | "Rendimento" | "Outros"
    pub payment_date: String, // YYYY-MM-DD
    pub quantity: f64,
    pub unit_value_cents: i64,
    pub total_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DividendEventInput {
    pub ticker: String,
    pub asset_name: String,
    pub event_type: String,
    pub payment_date: String,
    pub quantity: f64,
    pub unit_value_cents: i64,
    pub total_cents: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketIndicator {
    pub key: String, // "SELIC" | "CDI" | "IPCA" | "IGPM" | "USDBRL"
    pub label: String,
    pub value: f64,
    pub unit: String, // "% a.a." | "% mês" | "R$"
    pub reference_date: String,
    pub updated_at: String,
    pub error: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MarketRefreshResult {
    pub indicators: Vec<MarketIndicator>,
    pub updated_tickers: Vec<String>,
    pub failed_tickers: Vec<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct TickerLookupResult {
    pub ticker: String,
    pub name: String,
    pub price_cents: i64,
    pub currency: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Goal {
    pub id: i64,
    pub name: String,
    pub target_cents: i64,
    pub current_cents: i64,
    pub deadline_month: Option<String>, // YYYY-MM
    pub color: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GoalInput {
    pub name: String,
    pub target_cents: i64,
    pub current_cents: i64,
    pub deadline_month: Option<String>,
    pub color: String,
}
