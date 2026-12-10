use std::time::Duration;
use rusqlite::params;
use serde::Deserialize;
use tauri::State;

use crate::db::DbState;
use crate::models::{
    AppSettings, DividendEvent, DividendEventInput, InvestmentAsset, InvestmentAssetInput,
    MarketIndicator, MarketRefreshResult, TickerLookupResult,
};

#[derive(Debug, Deserialize)]
struct BinancePriceResponse {
    price: String,
}

#[derive(Debug, Deserialize)]
struct BcbEntry {
    data: String,
    valor: String,
}

#[derive(Debug, Deserialize)]
struct YahooChartResponse {
    chart: YahooChartBody,
}

#[derive(Debug, Deserialize)]
struct YahooChartBody {
    result: Option<Vec<YahooChartResult>>,
}

#[derive(Debug, Deserialize)]
struct YahooChartResult {
    meta: YahooChartMeta,
}

#[derive(Debug, Deserialize)]
struct YahooChartMeta {
    #[serde(rename = "regularMarketPrice")]
    regular_market_price: Option<f64>,
    #[serde(rename = "longName")]
    long_name: Option<String>,
    #[serde(rename = "shortName")]
    short_name: Option<String>,
    currency: Option<String>,
}

#[derive(Debug, Deserialize)]
struct BrapiResponse {
    results: Option<Vec<BrapiQuote>>,
}

#[derive(Debug, Deserialize)]
struct BrapiQuote {
    #[serde(rename = "regularMarketPrice")]
    regular_market_price: Option<f64>,
    #[serde(rename = "longName")]
    long_name: Option<String>,
    #[serde(rename = "shortName")]
    short_name: Option<String>,
    currency: Option<String>,
}

#[tauri::command]
pub fn list_investment_assets(
    state: State<DbState>,
    portfolio: Option<String>,
) -> Result<Vec<InvestmentAsset>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut assets = Vec::new();

    if let Some(p) = portfolio {
        let mut stmt = conn
            .prepare(
                "SELECT id, portfolio, name, ticker, status, target_pct, current_price_cents, average_price_cents, ceiling_price_cents, quantity, currency, updated_at
                 FROM investment_assets WHERE portfolio = ?1 ORDER BY target_pct DESC, ticker ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map(params![p], map_asset_row)
            .map_err(|e| e.to_string())?;
        for r in rows {
            assets.push(r.map_err(|e| e.to_string())?);
        }
    } else {
        let mut stmt = conn
            .prepare(
                "SELECT id, portfolio, name, ticker, status, target_pct, current_price_cents, average_price_cents, ceiling_price_cents, quantity, currency, updated_at
                 FROM investment_assets ORDER BY portfolio ASC, target_pct DESC, ticker ASC",
            )
            .map_err(|e| e.to_string())?;
        let rows = stmt
            .query_map([], map_asset_row)
            .map_err(|e| e.to_string())?;
        for r in rows {
            assets.push(r.map_err(|e| e.to_string())?);
        }
    }

    Ok(assets)
}

fn map_asset_row(row: &rusqlite::Row) -> rusqlite::Result<InvestmentAsset> {
    Ok(InvestmentAsset {
        id: row.get(0)?,
        portfolio: row.get(1)?,
        name: row.get(2)?,
        ticker: row.get(3)?,
        status: row.get(4)?,
        target_pct: row.get(5)?,
        current_price_cents: row.get(6)?,
        average_price_cents: row.get(7)?,
        ceiling_price_cents: row.get(8)?,
        quantity: row.get(9)?,
        currency: row.get(10)?,
        updated_at: row.get(11)?,
    })
}

fn is_auto_wait_above_ceiling(conn: &rusqlite::Connection) -> bool {
    conn.query_row(
        "SELECT value FROM app_settings WHERE key = 'app_settings'",
        [],
        |row| row.get::<_, String>(0),
    )
    .ok()
    .and_then(|j| serde_json::from_str::<AppSettings>(&j).ok())
    .map(|s| s.auto_wait_above_ceiling)
    .unwrap_or(true)
}

fn apply_ceiling_status(
    status: &str,
    price_cents: i64,
    ceiling_cents: Option<i64>,
    auto_wait: bool,
) -> String {
    if !auto_wait || status == "Evitar" {
        return status.to_string();
    }
    if let Some(ceiling) = ceiling_cents {
        if ceiling > 0 && price_cents > 0 {
            if price_cents > ceiling && status == "Comprar" {
                return "Aguardar".to_string();
            }
            if price_cents <= ceiling && status == "Aguardar" {
                return "Comprar".to_string();
            }
        }
    }
    status.to_string()
}

#[tauri::command]
pub fn create_investment_asset(
    state: State<DbState>,
    input: InvestmentAssetInput,
) -> Result<InvestmentAsset, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let ticker = input.ticker.trim().to_uppercase();
    let name = input.name.trim().to_string();
    let currency = input.currency.unwrap_or_else(|| "BRL".to_string());

    let dup_count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM investment_assets WHERE UPPER(ticker) = UPPER(?1) AND portfolio = ?2",
            params![ticker, input.portfolio],
            |row| row.get(0),
        )
        .unwrap_or(0);
    if dup_count > 0 {
        return Err(format!(
            "O ativo {} já existe nesta sub-carteira. Edite o ativo existente em vez de duplicar.",
            ticker
        ));
    }

    let auto_wait = is_auto_wait_above_ceiling(&conn);
    let final_status = apply_ceiling_status(
        &input.status,
        input.current_price_cents,
        input.ceiling_price_cents,
        auto_wait,
    );

    conn.execute(
        "INSERT INTO investment_assets (portfolio, name, ticker, status, target_pct, current_price_cents, average_price_cents, ceiling_price_cents, quantity, currency)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
        params![
            input.portfolio,
            name,
            ticker,
            final_status,
            input.target_pct,
            input.current_price_cents,
            input.average_price_cents,
            input.ceiling_price_cents,
            input.quantity,
            currency,
        ],
    )
    .map_err(|e| e.to_string())?;

    let id = conn.last_insert_rowid();
    conn.query_row(
        "SELECT id, portfolio, name, ticker, status, target_pct, current_price_cents, average_price_cents, ceiling_price_cents, quantity, currency, updated_at
         FROM investment_assets WHERE id = ?1",
        params![id],
        map_asset_row,
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn update_investment_asset(
    state: State<DbState>,
    id: i64,
    input: InvestmentAssetInput,
) -> Result<InvestmentAsset, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let ticker = input.ticker.trim().to_uppercase();
    let name = input.name.trim().to_string();
    let currency = input.currency.unwrap_or_else(|| "BRL".to_string());

    let dup_count: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM investment_assets WHERE UPPER(ticker) = UPPER(?1) AND portfolio = ?2 AND id != ?3",
            params![ticker, input.portfolio, id],
            |row| row.get(0),
        )
        .unwrap_or(0);
    if dup_count > 0 {
        return Err(format!(
            "Já existe outro registro de {} nesta sub-carteira.",
            ticker
        ));
    }

    let auto_wait = is_auto_wait_above_ceiling(&conn);
    let final_status = apply_ceiling_status(
        &input.status,
        input.current_price_cents,
        input.ceiling_price_cents,
        auto_wait,
    );

    conn.execute(
        "UPDATE investment_assets
         SET portfolio = ?1, name = ?2, ticker = ?3, status = ?4, target_pct = ?5,
             current_price_cents = ?6, average_price_cents = ?7, ceiling_price_cents = ?8,
             quantity = ?9, currency = ?10, updated_at = CURRENT_TIMESTAMP
         WHERE id = ?11",
        params![
            input.portfolio,
            name,
            ticker,
            final_status,
            input.target_pct,
            input.current_price_cents,
            input.average_price_cents,
            input.ceiling_price_cents,
            input.quantity,
            currency,
            id,
        ],
    )
    .map_err(|e| e.to_string())?;

    conn.query_row(
        "SELECT id, portfolio, name, ticker, status, target_pct, current_price_cents, average_price_cents, ceiling_price_cents, quantity, currency, updated_at
         FROM investment_assets WHERE id = ?1",
        params![id],
        map_asset_row,
    )
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub fn delete_investment_asset(state: State<DbState>, id: i64) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM investment_assets WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_market_indicators(state: State<DbState>) -> Result<Vec<MarketIndicator>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    load_indicators(&conn)
}

fn load_indicators(conn: &rusqlite::Connection) -> Result<Vec<MarketIndicator>, String> {
    let mut stmt = conn
        .prepare(
            "SELECT key, label, value, unit, reference_date, updated_at, error
             FROM market_indicators
             ORDER BY CASE key
                WHEN 'SELIC' THEN 1
                WHEN 'CDI' THEN 2
                WHEN 'IPCA' THEN 3
                WHEN 'IGPM' THEN 4
                WHEN 'USDBRL' THEN 5
                ELSE 9
             END",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(MarketIndicator {
                key: row.get(0)?,
                label: row.get(1)?,
                value: row.get(2)?,
                unit: row.get(3)?,
                reference_date: row.get(4)?,
                updated_at: row.get(5)?,
                error: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?;

    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

fn upsert_indicator(
    conn: &rusqlite::Connection,
    key: &str,
    label: &str,
    value: f64,
    unit: &str,
    ref_date: &str,
    error: Option<&str>,
) -> Result<(), String> {
    conn.execute(
        "INSERT INTO market_indicators (key, label, value, unit, reference_date, updated_at, error)
         VALUES (?1, ?2, ?3, ?4, ?5, CURRENT_TIMESTAMP, ?6)
         ON CONFLICT(key) DO UPDATE SET
            label = excluded.label,
            value = excluded.value,
            unit = excluded.unit,
            reference_date = excluded.reference_date,
            updated_at = CURRENT_TIMESTAMP,
            error = excluded.error",
        params![key, label, value, unit, ref_date, error],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

async fn fetch_bcb_latest(client: &reqwest::Client, series_id: u32) -> Result<(f64, String), String> {
    let url = format!(
        "https://api.bcb.gov.br/dados/serie/bcdata.sgs.{}/dados/ultimos/1?formato=json",
        series_id
    );
    let resp = client
        .get(&url)
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        return Err(format!("HTTP {}", resp.status().as_u16()));
    }

    let entries: Vec<BcbEntry> = resp.json().await.map_err(|e| e.to_string())?;
    let first = entries
        .into_iter()
        .next()
        .ok_or_else(|| "Resposta vazia do BCB".to_string())?;
    let val = first
        .valor
        .replace(',', ".")
        .parse::<f64>()
        .map_err(|e| e.to_string())?;
    Ok((val, first.data))
}

async fn fetch_yahoo_meta(client: &reqwest::Client, symbol: &str) -> Result<YahooChartMeta, String> {
    let url = format!(
        "https://query1.finance.yahoo.com/v8/finance/chart/{}?interval=1d&range=1d",
        symbol
    );
    let resp = client
        .get(&url)
        .header("Accept", "application/json")
        .send()
        .await
        .map_err(|e| e.to_string())?;

    if !resp.status().is_success() {
        return Err(format!("Yahoo HTTP {}", resp.status().as_u16()));
    }

    let parsed: YahooChartResponse = resp.json().await.map_err(|e| e.to_string())?;
    parsed
        .chart
        .result
        .and_then(|mut v| v.pop())
        .map(|r| r.meta)
        .ok_or_else(|| format!("Dados indisponíveis para {}", symbol))
}

async fn fetch_yahoo_price(client: &reqwest::Client, symbol: &str) -> Result<f64, String> {
    let meta = fetch_yahoo_meta(client, symbol).await?;
    meta.regular_market_price
        .ok_or_else(|| format!("Preço indisponível para {}", symbol))
}

async fn fetch_brapi_quote(
    client: &reqwest::Client,
    ticker: &str,
    token: &str,
) -> Result<BrapiQuote, String> {
    let url = format!(
        "https://brapi.dev/api/quote/{}?token={}",
        ticker,
        token.trim()
    );
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("brapi HTTP {}", resp.status().as_u16()));
    }
    let parsed: BrapiResponse = resp.json().await.map_err(|e| e.to_string())?;
    parsed
        .results
        .and_then(|mut v| v.pop())
        .ok_or_else(|| format!("brapi sem dados para {}", ticker))
}

async fn fetch_brapi_price(
    client: &reqwest::Client,
    ticker: &str,
    token: &str,
) -> Result<f64, String> {
    let quote = fetch_brapi_quote(client, ticker, token).await?;
    quote
        .regular_market_price
        .ok_or_else(|| format!("brapi sem preço para {}", ticker))
}

fn crypto_metadata(symbol: &str) -> Option<(&'static str, &'static str)> {
    match symbol.to_uppercase().as_str() {
        "BTC" => Some(("Bitcoin", "bitcoin")),
        "ETH" => Some(("Ethereum", "ethereum")),
        "SOL" => Some(("Solana", "solana")),
        "USDT" => Some(("Tether USD", "tether")),
        "USDC" => Some(("USD Coin", "usd-coin")),
        "BNB" => Some(("BNB", "binancecoin")),
        "ADA" => Some(("Cardano", "cardano")),
        "XRP" => Some(("XRP", "ripple")),
        "DOGE" => Some(("Dogecoin", "dogecoin")),
        "LINK" => Some(("Chainlink", "chainlink")),
        "POL" | "MATIC" => Some(("Polygon (POL)", "polygon-ecosystem-token")),
        "AVAX" => Some(("Avalanche", "avalanche-2")),
        "DOT" => Some(("Polkadot", "polkadot")),
        "LTC" => Some(("Litecoin", "litecoin")),
        "SUI" => Some(("Sui", "sui")),
        "TON" => Some(("Toncoin", "the-open-network")),
        "NEAR" => Some(("NEAR Protocol", "near")),
        "ARB" => Some(("Arbitrum", "arbitrum")),
        "OP" => Some(("Optimism", "optimism")),
        "AAVE" => Some(("Aave", "aave")),
        _ => None,
    }
}

async fn fetch_binance_pair(client: &reqwest::Client, pair: &str) -> Result<f64, String> {
    let url = format!("https://api.binance.com/api/v3/ticker/price?symbol={}", pair);
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("Binance HTTP {}", resp.status()));
    }
    let parsed: BinancePriceResponse = resp.json().await.map_err(|e| e.to_string())?;
    parsed.price.parse::<f64>().map_err(|e| e.to_string())
}

async fn fetch_coingecko_brl(client: &reqwest::Client, cg_id: &str) -> Result<f64, String> {
    let url = format!(
        "https://api.coingecko.com/api/v3/simple/price?ids={}&vs_currencies=brl",
        cg_id
    );
    let resp = client.get(&url).send().await.map_err(|e| e.to_string())?;
    if !resp.status().is_success() {
        return Err(format!("CoinGecko HTTP {}", resp.status()));
    }
    let val: serde_json::Value = resp.json().await.map_err(|e| e.to_string())?;
    val.get(cg_id)
        .and_then(|v| v.get("brl"))
        .and_then(|v| v.as_f64())
        .ok_or_else(|| format!("CoinGecko sem preço BRL para {}", cg_id))
}

async fn fetch_crypto_price_brl(
    client: &reqwest::Client,
    symbol: &str,
    usd_brl: Option<f64>,
) -> Result<f64, String> {
    let clean = symbol.trim().to_uppercase();
    // 1) Try direct Binance BRL pair (e.g. BTCBRL, ETHBRL, SOLBRL, USDTBRL)
    if let Ok(p) = fetch_binance_pair(client, &format!("{}BRL", clean)).await {
        if p > 0.0 {
            return Ok(p);
        }
    }

    // 2) For USD stablecoins, fallback to USD/BRL
    if clean == "USDT" || clean == "USDC" {
        if let Some(usd) = usd_brl {
            if usd > 0.0 {
                return Ok(usd);
            }
        }
    }

    // 3) Try Binance USDT pair * USD/BRL
    if let Ok(usdt_price) = fetch_binance_pair(client, &format!("{}USDT", clean)).await {
        if usdt_price > 0.0 {
            let rate = match usd_brl {
                Some(r) if r > 0.0 => r,
                _ => fetch_binance_pair(client, "USDTBRL")
                    .await
                    .or_else(|_| Err("sem USD/BRL".to_string()))?,
            };
            return Ok(usdt_price * rate);
        }
    }

    // 4) CoinGecko public fallback
    if let Some((_, cg_id)) = crypto_metadata(&clean) {
        if let Ok(p) = fetch_coingecko_brl(client, cg_id).await {
            if p > 0.0 {
                return Ok(p);
            }
        }
    }

    Err(format!("Cotação cripto não encontrada para {}", clean))
}

#[tauri::command]
pub async fn lookup_ticker(
    state: State<'_, DbState>,
    ticker: String,
    portfolio: Option<String>,
) -> Result<TickerLookupResult, String> {
    let clean = ticker.trim().to_uppercase();
    if clean.len() < 2 {
        return Err("Digite pelo menos 2 caracteres do código".to_string());
    }

    let brapi_token = {
        let conn = state.0.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT value FROM app_settings WHERE key = 'app_settings'",
            [],
            |row| row.get::<_, String>(0),
        )
        .ok()
        .and_then(|j| serde_json::from_str::<AppSettings>(&j).ok())
        .map(|s| s.brapi_token)
        .unwrap_or_default()
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(10))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) InvestLocker/0.2")
        .build()
        .map_err(|e| e.to_string())?;

    let is_crypto = portfolio.as_deref() == Some("cripto") || crypto_metadata(&clean).is_some();
    if is_crypto {
        let usd = fetch_yahoo_price(&client, "USDBRL=X").await.ok();
        if let Ok(brl_price) = fetch_crypto_price_brl(&client, &clean, usd).await {
            let display_name = crypto_metadata(&clean)
                .map(|(n, _)| n.to_string())
                .unwrap_or_else(|| format!("Cripto {}", clean));
            return Ok(TickerLookupResult {
                ticker: clean,
                name: display_name,
                price_cents: (brl_price * 100.0).round() as i64,
                currency: "BRL".to_string(),
            });
        }
    }

    if !brapi_token.trim().is_empty() {
        if let Ok(q) = fetch_brapi_quote(&client, &clean, &brapi_token).await {
            let name = q
                .long_name
                .or(q.short_name)
                .unwrap_or_else(|| clean.clone());
            let price_cents = q
                .regular_market_price
                .map(|p| (p * 100.0).round() as i64)
                .unwrap_or(0);
            return Ok(TickerLookupResult {
                ticker: clean,
                name,
                price_cents,
                currency: q.currency.unwrap_or_else(|| "BRL".to_string()),
            });
        }
    }

    // Try B3 (.SA) first, then raw ticker
    let yahoo_sa = if clean.ends_with(".SA") {
        clean.clone()
    } else {
        format!("{}.SA", clean)
    };

    let meta = match fetch_yahoo_meta(&client, &yahoo_sa).await {
        Ok(m) => m,
        Err(_) => fetch_yahoo_meta(&client, &clean)
            .await
            .map_err(|_| format!("Ativo {} não encontrado", clean))?,
    };

    let name = meta
        .long_name
        .or(meta.short_name)
        .unwrap_or_else(|| clean.clone());
    let price_cents = meta
        .regular_market_price
        .map(|p| (p * 100.0).round() as i64)
        .unwrap_or(0);

    Ok(TickerLookupResult {
        ticker: clean,
        name,
        price_cents,
        currency: meta.currency.unwrap_or_else(|| "BRL".to_string()),
    })
}

#[tauri::command]
pub async fn refresh_market_data(state: State<'_, DbState>) -> Result<MarketRefreshResult, String> {
    // 1. Read tickers and optional brapi token without holding the Mutex across awaits
    let (tickers_to_fetch, brapi_token) = {
        let conn = state.0.lock().map_err(|e| e.to_string())?;
        let token = conn
            .query_row(
                "SELECT value FROM app_settings WHERE key = 'app_settings'",
                [],
                |row| row.get::<_, String>(0),
            )
            .ok()
            .and_then(|j| serde_json::from_str::<AppSettings>(&j).ok())
            .map(|s| s.brapi_token)
            .unwrap_or_default();

        let mut stmt = conn
            .prepare(
                "SELECT DISTINCT portfolio, ticker FROM investment_assets
                 WHERE portfolio != 'renda_fixa' AND UPPER(ticker) != 'R.FIXA' AND TRIM(ticker) != ''",
            )
            .map_err(|e| e.to_string())?;
        let tickers: Vec<(String, String)> = stmt
            .query_map([], |row| Ok((row.get(0)?, row.get(1)?)))
            .map_err(|e| e.to_string())?
            .filter_map(|r| r.ok())
            .collect();

        (tickers, token)
    };

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(12))
        .user_agent("Mozilla/5.0 (Windows NT 10.0; Win64; x64) InvestLocker/0.2")
        .build()
        .map_err(|e| e.to_string())?;

    // 2. Fetch BCB indicators + USD/BRL
    let selic_res = fetch_bcb_latest(&client, 432).await;
    let cdi_daily_res = fetch_bcb_latest(&client, 12).await;
    let ipca_res = fetch_bcb_latest(&client, 433).await;
    let igpm_res = fetch_bcb_latest(&client, 189).await;
    let usd_res = fetch_yahoo_price(&client, "USDBRL=X").await;
    let usd_opt = usd_res.as_ref().ok().copied();

    // 3. Fetch B3 & Crypto tickers
    let mut price_updates: Vec<(String, String, i64)> = Vec::new();
    let mut updated_tickers: Vec<String> = Vec::new();
    let mut failed_tickers: Vec<String> = Vec::new();

    for (portfolio, ticker) in tickers_to_fetch {
        let mut price_opt: Option<f64> = None;

        if portfolio == "cripto" {
            if let Ok(p) = fetch_crypto_price_brl(&client, &ticker, usd_opt).await {
                price_opt = Some(p);
            }
        } else {
            if !brapi_token.trim().is_empty() {
                if let Ok(p) = fetch_brapi_price(&client, &ticker, &brapi_token).await {
                    price_opt = Some(p);
                }
            }

            if price_opt.is_none() {
                let yahoo_symbol = if ticker.ends_with(".SA") {
                    ticker.clone()
                } else {
                    format!("{}.SA", ticker)
                };
                if let Ok(p) = fetch_yahoo_price(&client, &yahoo_symbol).await {
                    price_opt = Some(p);
                }
            }
        }

        if let Some(p) = price_opt {
            if p > 0.0 {
                price_updates.push((portfolio, ticker.clone(), (p * 100.0).round() as i64));
                updated_tickers.push(ticker);
                continue;
            }
        }
        failed_tickers.push(ticker);
    }

    // 4. Persist all updates in SQLite
    let indicators = {
        let conn = state.0.lock().map_err(|e| e.to_string())?;

        if let Ok((val, ref_date)) = selic_res {
            let _ = upsert_indicator(&conn, "SELIC", "Selic Meta", val, "% a.a.", &ref_date, None);
        }
        if let Ok((daily_pct, ref_date)) = cdi_daily_res {
            // Annualize daily CDI rate using 252 business days
            let annualized = ((1.0 + daily_pct / 100.0).powi(252) - 1.0) * 100.0;
            let _ = upsert_indicator(
                &conn,
                "CDI",
                "CDI Anualizado",
                (annualized * 100.0).round() / 100.0,
                "% a.a.",
                &ref_date,
                None,
            );
        }
        if let Ok((val, ref_date)) = ipca_res {
            let _ = upsert_indicator(&conn, "IPCA", "IPCA Mensal", val, "% mês", &ref_date, None);
        }
        if let Ok((val, ref_date)) = igpm_res {
            let _ = upsert_indicator(&conn, "IGPM", "IGP-M Mensal", val, "% mês", &ref_date, None);
        }
        if let Ok(usd) = usd_res {
            let _ = upsert_indicator(
                &conn,
                "USDBRL",
                "Dólar (USD/BRL)",
                (usd * 10000.0).round() / 10000.0,
                "R$",
                "Ao vivo",
                None,
            );
        }

        for (portfolio, ticker, cents) in price_updates {
            let _ = conn.execute(
                "UPDATE investment_assets
                 SET current_price_cents = ?1, updated_at = CURRENT_TIMESTAMP
                 WHERE UPPER(ticker) = UPPER(?2) AND portfolio = ?3",
                params![cents, ticker, portfolio],
            );
        }

        if is_auto_wait_above_ceiling(&conn) {
            let _ = conn.execute(
                "UPDATE investment_assets
                 SET status = 'Aguardar', updated_at = CURRENT_TIMESTAMP
                 WHERE status = 'Comprar'
                   AND ceiling_price_cents IS NOT NULL
                   AND ceiling_price_cents > 0
                   AND current_price_cents > ceiling_price_cents",
                [],
            );
            let _ = conn.execute(
                "UPDATE investment_assets
                 SET status = 'Comprar', updated_at = CURRENT_TIMESTAMP
                 WHERE status = 'Aguardar'
                   AND ceiling_price_cents IS NOT NULL
                   AND ceiling_price_cents > 0
                   AND current_price_cents > 0
                   AND current_price_cents <= ceiling_price_cents",
                [],
            );
        }

        load_indicators(&conn)?
    };

    Ok(MarketRefreshResult {
        indicators,
        updated_tickers,
        failed_tickers,
    })
}

/* =========================================================
   DIVIDEND EVENTS CRUD
   ========================================================= */

#[tauri::command]
pub fn list_dividend_events(state: State<DbState>) -> Result<Vec<DividendEvent>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare(
            "SELECT id, ticker, asset_name, event_type, payment_date, quantity, unit_value_cents, total_cents
             FROM dividend_events
             ORDER BY payment_date DESC, id DESC",
        )
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(DividendEvent {
                id: row.get(0)?,
                ticker: row.get(1)?,
                asset_name: row.get(2)?,
                event_type: row.get(3)?,
                payment_date: row.get(4)?,
                quantity: row.get(5)?,
                unit_value_cents: row.get(6)?,
                total_cents: row.get(7)?,
            })
        })
        .map_err(|e| e.to_string())?;

    let mut events = Vec::new();
    for r in rows {
        events.push(r.map_err(|e| e.to_string())?);
    }
    Ok(events)
}

#[tauri::command]
pub fn create_dividend_event(
    state: State<DbState>,
    input: DividendEventInput,
) -> Result<DividendEvent, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let ticker = input.ticker.trim().to_uppercase();
    let asset_name = input.asset_name.trim().to_string();
    let event_type = if input.event_type.trim().is_empty() {
        "Dividendo".to_string()
    } else {
        input.event_type.trim().to_string()
    };

    conn.execute(
        "INSERT INTO dividend_events (ticker, asset_name, event_type, payment_date, quantity, unit_value_cents, total_cents)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
        params![
            ticker,
            asset_name,
            event_type,
            input.payment_date,
            input.quantity,
            input.unit_value_cents,
            input.total_cents,
        ],
    )
    .map_err(|e| e.to_string())?;

    let id = conn.last_insert_rowid();
    Ok(DividendEvent {
        id,
        ticker,
        asset_name,
        event_type,
        payment_date: input.payment_date,
        quantity: input.quantity,
        unit_value_cents: input.unit_value_cents,
        total_cents: input.total_cents,
    })
}

#[tauri::command]
pub fn delete_dividend_event(state: State<DbState>, id: i64) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM dividend_events WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}
