use std::io::Cursor;
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use calamine::{open_workbook_auto_from_rs, Data, Reader};
use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::db::DbState;

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct OfxImportResult {
    pub imported: usize,
    pub duplicates: usize,
    pub skipped: usize,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct B3ImportResult {
    pub created: usize,
    pub updated: usize,
    pub skipped: usize,
}

fn extract_ofx_tag(block: &str, tag: &str) -> Option<String> {
    let open = format!("<{}>", tag);
    let upper_block = block.to_uppercase();
    let start = upper_block.find(&open)? + open.len();
    let rest = &block[start..];

    // Ends at next '<' or newline (works for both OFX 1.x SGML and OFX 2.x XML)
    let end = rest
        .find('<')
        .unwrap_or(rest.len())
        .min(rest.find('\n').unwrap_or(rest.len()))
        .min(rest.find('\r').unwrap_or(rest.len()));

    let val = rest[..end].trim();
    if val.is_empty() {
        None
    } else {
        Some(val.to_string())
    }
}

fn parse_ofx_date(raw: &str) -> Option<String> {
    // OFX dates look like 20261012000000[-3:BRT] or 20261012
    let digits: String = raw.chars().take_while(|c| c.is_ascii_digit()).collect();
    if digits.len() < 8 {
        return None;
    }
    let y = &digits[0..4];
    let m = &digits[4..6];
    let d = &digits[6..8];
    Some(format!("{}-{}-{}", y, m, d))
}

fn infer_category(description: &str, kind: &str) -> &'static str {
    let lower = description.to_lowercase();
    if kind == "income" {
        if lower.contains("salario") || lower.contains("salário") || lower.contains("folha") {
            return "Salário";
        }
        if lower.contains("rendimento") || lower.contains("dividendo") || lower.contains("jcp") {
            return "Rendimentos";
        }
        if lower.contains("vale") {
            return "Vale Alimentação";
        }
        return "Outros";
    }

    if lower.contains("ifood")
        || lower.contains("mercado")
        || lower.contains("supermerc")
        || lower.contains("padaria")
        || lower.contains("restaurante")
        || lower.contains("lanch")
        || lower.contains("acougue")
        || lower.contains("hortifruti")
    {
        return "Alimentação";
    }
    if lower.contains("uber")
        || lower.contains("99pop")
        || lower.contains("posto")
        || lower.contains("combust")
        || lower.contains("estacion")
        || lower.contains("pedagio")
        || lower.contains("mecanica")
    {
        return "Transporte";
    }
    if lower.contains("spotify")
        || lower.contains("netflix")
        || lower.contains("amazon prime")
        || lower.contains("disney")
        || lower.contains("youtube")
        || lower.contains("proton")
        || lower.contains("assinatura")
    {
        return "Assinaturas";
    }
    if lower.contains("drogaria")
        || lower.contains("farmac")
        || lower.contains("hospital")
        || lower.contains("clinic")
        || lower.contains("medic")
        || lower.contains("odonto")
    {
        return "Saúde";
    }
    if lower.contains("steam")
        || lower.contains("playstation")
        || lower.contains("xbox")
        || lower.contains("nintendo")
        || lower.contains("kinguin")
    {
        return "Jogos";
    }
    if lower.contains("aluguel")
        || lower.contains("condomin")
        || lower.contains("energia")
        || lower.contains("cpfl")
        || lower.contains("enel")
        || lower.contains("sabesp")
        || lower.contains("internet")
        || lower.contains("vivo")
        || lower.contains("claro")
    {
        return "Moradia";
    }
    if lower.contains("emprestimo") || lower.contains("empréstimo") || lower.contains("financiamento") {
        return "Empréstimos";
    }
    if lower.contains("cinema") || lower.contains("livraria") || lower.contains("show") {
        return "Lazer";
    }
    "Outros"
}

fn infer_payment_method(description: &str, trntype: Option<&str>) -> &'static str {
    let lower = description.to_lowercase();
    if lower.contains("pix") {
        return "Pix";
    }
    if lower.contains("boleto") || lower.contains("fatura") {
        return "Boleto";
    }
    if lower.contains("ted") || lower.contains("doc") || lower.contains("transfer") {
        return "Transferência";
    }
    if let Some(t) = trntype {
        if t.eq_ignore_ascii_case("PAYMENT") {
            return "Boleto";
        }
        if t.eq_ignore_ascii_case("DEBIT") {
            return "Débito";
        }
    }
    "Débito"
}

#[tauri::command]
pub fn import_ofx_statement(
    state: State<DbState>,
    ofx_content: String,
) -> Result<OfxImportResult, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;

    let mut imported = 0usize;
    let mut duplicates = 0usize;
    let mut skipped = 0usize;

    let upper = ofx_content.to_uppercase();
    let mut cursor = 0usize;

    while let Some(rel_start) = upper[cursor..].find("<STMTTRN>") {
        let block_start = cursor + rel_start + "<STMTTRN>".len();
        let rel_end = upper[block_start..]
            .find("</STMTTRN>")
            .or_else(|| upper[block_start..].find("<STMTTRN>"))
            .unwrap_or(ofx_content.len() - block_start);
        let block = &ofx_content[block_start..block_start + rel_end];
        cursor = block_start + rel_end;

        let Some(dt_raw) = extract_ofx_tag(block, "DTPOSTED") else {
            skipped += 1;
            continue;
        };
        let Some(date) = parse_ofx_date(&dt_raw) else {
            skipped += 1;
            continue;
        };
        let Some(amt_raw) = extract_ofx_tag(block, "TRNAMT") else {
            skipped += 1;
            continue;
        };
        let amt_val = amt_raw
            .replace(',', ".")
            .parse::<f64>()
            .unwrap_or(0.0);
        if amt_val.abs() < 0.005 {
            skipped += 1;
            continue;
        }

        let kind = if amt_val > 0.0 { "income" } else { "expense" };
        let amount_cents = (amt_val.abs() * 100.0).round() as i64;
        let fitid = extract_ofx_tag(block, "FITID");
        let trntype = extract_ofx_tag(block, "TRNTYPE");
        let memo = extract_ofx_tag(block, "MEMO");
        let name = extract_ofx_tag(block, "NAME");

        let description = match (name, memo) {
            (Some(n), Some(m)) if !m.eq_ignore_ascii_case(&n) => format!("{} - {}", n, m),
            (Some(n), _) => n,
            (_, Some(m)) => m,
            _ => "Lançamento Bancário (OFX)".to_string(),
        };

        let ext_id = fitid.map(|f| format!("ofx:{}", f));
        if let Some(ref eid) = ext_id {
            let exists: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM transactions WHERE external_id = ?1",
                    params![eid],
                    |row| row.get(0),
                )
                .unwrap_or(0);
            if exists > 0 {
                duplicates += 1;
                continue;
            }
        }

        let category = infer_category(&description, kind);
        let payment = infer_payment_method(&description, trntype.as_deref());

        conn.execute(
            "INSERT INTO transactions (date, kind, category, description, amount_cents, payment_method, external_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7)",
            params![date, kind, category, description, amount_cents, payment, ext_id],
        )
        .map_err(|e| e.to_string())?;
        imported += 1;
    }

    Ok(OfxImportResult {
        imported,
        duplicates,
        skipped,
    })
}

fn parse_br_number(raw: &str) -> Option<f64> {
    let s = raw.trim().replace("R$", "").replace(' ', "");
    if s.is_empty() || s == "-" {
        return None;
    }
    let normalized = if s.contains(',') && s.contains('.') {
        s.replace('.', "").replace(',', ".")
    } else if s.contains(',') {
        s.replace(',', ".")
    } else {
        s
    };
    normalized.parse::<f64>().ok()
}

fn detect_b3_portfolio(ticker: &str, type_hint: &str, default_stock_portfolio: &str) -> String {
    let t_upper = ticker.to_uppercase();
    let hint_lower = type_hint.to_lowercase();

    if hint_lower.contains("imobili")
        || hint_lower.contains("fii")
        || hint_lower.contains("fiagro")
    {
        return "fiis".to_string();
    }
    if hint_lower.contains("tesouro")
        || hint_lower.contains("renda fixa")
        || hint_lower.contains("cdb")
        || hint_lower.contains("lci")
        || hint_lower.contains("lca")
        || hint_lower.contains("debenture")
    {
        return "renda_fixa".to_string();
    }
    // Heuristic: B3 FIIs usually end with 11 and are 6 chars (e.g., KNCR11, HGRE11)
    if t_upper.len() == 6 && t_upper.ends_with("11") && !hint_lower.contains("unit") {
        return "fiis".to_string();
    }

    match default_stock_portfolio {
        "acoes_valorizacao" | "acoes_dividendos" | "fiis" | "renda_fixa" => {
            default_stock_portfolio.to_string()
        }
        _ => "acoes_dividendos".to_string(),
    }
}

#[tauri::command]
pub fn import_b3_positions_csv(
    state: State<DbState>,
    csv_content: String,
    default_stock_portfolio: String,
) -> Result<B3ImportResult, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut created = 0usize;
    let mut updated = 0usize;
    let mut skipped = 0usize;

    let mut lines = csv_content
        .lines()
        .map(|l| l.trim().trim_start_matches('\u{FEFF}'))
        .filter(|l| !l.is_empty());

    let Some(header_line) = lines.next() else {
        return Err("Arquivo CSV vazio.".to_string());
    };
    let sep = if header_line.contains(';') { ';' } else { ',' };
    let headers: Vec<String> = header_line
        .split(sep)
        .map(|h| h.trim().trim_matches('"').to_lowercase())
        .collect();

    let find_col_exact_or_contains = |exact: &[&str], needles: &[&str]| -> Option<usize> {
        headers
            .iter()
            .position(|h| exact.iter().any(|e| h == e))
            .or_else(|| {
                headers
                    .iter()
                    .position(|h| needles.iter().any(|n| h.contains(n)))
            })
    };

    let idx_ticker = find_col_exact_or_contains(
        &["código de negociação", "codigo de negociacao", "ticker"],
        &["código de negociação", "codigo de negociacao", "código", "codigo", "ticker"],
    );
    let idx_product = find_col_exact_or_contains(&["produto"], &["produto", "ativo", "nome"]);
    let idx_qty = find_col_exact_or_contains(&["quantidade", "qtd"], &["quantidade"]);
    let idx_price = find_col_exact_or_contains(
        &["preço de fechamento", "preco de fechamento"],
        &["preço de fechamento", "preco de fechamento", "preço", "preco", "valor unitário"],
    );
    let _idx_total_val = find_col_exact_or_contains(
        &["valor atualizado"],
        &["valor atualizado", "valor total"],
    );
    let idx_type = find_col_exact_or_contains(&["tipo"], &["tipo", "classe", "categoria"]);

    if idx_qty.is_none() || (idx_ticker.is_none() && idx_product.is_none()) {
        return Err(
            "Cabeçalho CSV da B3 não reconhecido. Certifique-se de exportar a tabela de Posição (com colunas Produto/Código e Quantidade)."
                .to_string(),
        );
    }

    for line in lines {
        let cols: Vec<&str> = line
            .split(sep)
            .map(|c| c.trim().trim_matches('"'))
            .collect();

        let raw_product = idx_product.and_then(|i| cols.get(i)).copied().unwrap_or("");
        let raw_ticker = idx_ticker.and_then(|i| cols.get(i)).copied().unwrap_or("");

        // B3 often puts "BBAS3 - BANCO DO BRASIL S.A." inside Produto
        let (ticker, name) = if !raw_ticker.is_empty() {
            let clean_name = raw_product
                .split(" - ")
                .nth(1)
                .unwrap_or(if raw_product.is_empty() {
                    raw_ticker
                } else {
                    raw_product
                })
                .trim()
                .to_string();
            (raw_ticker.trim().to_uppercase(), clean_name)
        } else if raw_product.contains(" - ") {
            let mut parts = raw_product.splitn(2, " - ");
            let t = parts.next().unwrap_or("").trim().to_uppercase();
            let n = parts.next().unwrap_or("").trim().to_string();
            (t, n)
        } else {
            skipped += 1;
            continue;
        };

        if ticker.len() < 3 {
            skipped += 1;
            continue;
        }

        let qty = idx_qty
            .and_then(|i| cols.get(i))
            .and_then(|v| parse_br_number(v))
            .unwrap_or(0.0);
        if qty <= 0.0 {
            skipped += 1;
            continue;
        }

        let price_cents = idx_price
            .and_then(|i| cols.get(i))
            .and_then(|v| parse_br_number(v))
            .map(|p| (p * 100.0).round() as i64)
            .unwrap_or(0);

        let type_hint = idx_type.and_then(|i| cols.get(i)).copied().unwrap_or("");

        // Check if ticker already exists in any portfolio
        let existing: Result<i64, _> = conn.query_row(
            "SELECT id FROM investment_assets WHERE UPPER(ticker) = UPPER(?1) LIMIT 1",
            params![ticker],
            |row| row.get(0),
        );

        if let Ok(existing_id) = existing {
            if price_cents > 0 {
                conn.execute(
                    "UPDATE investment_assets
                     SET quantity = ?1, current_price_cents = ?2, updated_at = CURRENT_TIMESTAMP
                     WHERE id = ?3",
                    params![qty, price_cents, existing_id],
                )
                .map_err(|e| e.to_string())?;
            } else {
                conn.execute(
                    "UPDATE investment_assets
                     SET quantity = ?1, updated_at = CURRENT_TIMESTAMP
                     WHERE id = ?2",
                    params![qty, existing_id],
                )
                .map_err(|e| e.to_string())?;
            }
            updated += 1;
        } else {
            let portfolio = detect_b3_portfolio(&ticker, type_hint, &default_stock_portfolio);
            conn.execute(
                "INSERT INTO investment_assets (portfolio, name, ticker, status, target_pct, current_price_cents, ceiling_price_cents, quantity, currency)
                 VALUES (?1, ?2, ?3, 'Comprar', 0.0, ?4, NULL, ?5, 'BRL')",
                params![portfolio, name, ticker, price_cents, qty],
            )
            .map_err(|e| e.to_string())?;
            created += 1;
        }
    }

    Ok(B3ImportResult {
        created,
        updated,
        skipped,
    })
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct B3PositionPreviewItem {
    pub ticker: String,
    pub name: String,
    pub quantity: f64,
    pub price_cents: i64,
    pub suggested_portfolio: String,
    pub existing_portfolio: Option<String>,
}

#[derive(Debug, serde::Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct B3PositionCommitItem {
    pub ticker: String,
    pub name: String,
    pub quantity: f64,
    pub price_cents: i64,
    pub portfolio: String, // "acoes_valorizacao" | "acoes_dividendos" | "fiis" | "renda_fixa" | "cripto" | "ignore"
}

#[tauri::command]
pub fn preview_b3_positions_csv(
    state: State<DbState>,
    csv_content: String,
) -> Result<Vec<B3PositionPreviewItem>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut items = Vec::new();

    let mut lines = csv_content
        .lines()
        .map(|l| l.trim().trim_start_matches('\u{FEFF}'))
        .filter(|l| !l.is_empty());

    let Some(header_line) = lines.next() else {
        return Err("Arquivo CSV vazio.".to_string());
    };
    let sep = if header_line.contains(';') { ';' } else { ',' };
    let headers: Vec<String> = header_line
        .split(sep)
        .map(|h| h.trim().trim_matches('"').to_lowercase())
        .collect();

    let find_col_exact_or_contains = |exact: &[&str], needles: &[&str]| -> Option<usize> {
        headers
            .iter()
            .position(|h| exact.iter().any(|e| h == e))
            .or_else(|| {
                headers
                    .iter()
                    .position(|h| needles.iter().any(|n| h.contains(n)))
            })
    };

    let idx_ticker = find_col_exact_or_contains(
        &["código de negociação", "codigo de negociacao", "ticker"],
        &["código de negociação", "codigo de negociacao", "código", "codigo", "ticker"],
    );
    let idx_product = find_col_exact_or_contains(&["produto"], &["produto", "ativo", "nome"]);
    let idx_qty = find_col_exact_or_contains(&["quantidade", "qtd"], &["quantidade"]);
    let idx_price = find_col_exact_or_contains(
        &["preço de fechamento", "preco de fechamento"],
        &["preço de fechamento", "preco de fechamento", "preço", "preco", "valor unitário"],
    );
    let _idx_total_val = find_col_exact_or_contains(
        &["valor atualizado"],
        &["valor atualizado", "valor total"],
    );
    let idx_type = find_col_exact_or_contains(&["tipo"], &["tipo", "classe", "categoria"]);

    if idx_qty.is_none() || (idx_ticker.is_none() && idx_product.is_none()) {
        return Err(
            "Cabeçalho CSV da B3 não reconhecido. Certifique-se de exportar a tabela de Posição (com colunas Produto/Código e Quantidade)."
                .to_string(),
        );
    }

    for line in lines {
        let cols: Vec<&str> = line
            .split(sep)
            .map(|c| c.trim().trim_matches('"'))
            .collect();

        let raw_product = idx_product.and_then(|i| cols.get(i)).copied().unwrap_or("");
        let raw_ticker = idx_ticker.and_then(|i| cols.get(i)).copied().unwrap_or("");

        let (ticker, name) = if !raw_ticker.is_empty() {
            let clean_name = raw_product
                .split(" - ")
                .nth(1)
                .unwrap_or(if raw_product.is_empty() {
                    raw_ticker
                } else {
                    raw_product
                })
                .trim()
                .to_string();
            (raw_ticker.trim().to_uppercase(), clean_name)
        } else if raw_product.contains(" - ") {
            let mut parts = raw_product.splitn(2, " - ");
            let t = parts.next().unwrap_or("").trim().to_uppercase();
            let n = parts.next().unwrap_or("").trim().to_string();
            (t, n)
        } else {
            continue;
        };

        if raw_product.eq_ignore_ascii_case("total")
            || raw_ticker.eq_ignore_ascii_case("total")
            || raw_product.to_lowercase().starts_with("total ")
        {
            continue;
        }

        if ticker.len() < 3 || ticker == "TOTAL" {
            continue;
        }

        let qty = idx_qty
            .and_then(|i| cols.get(i))
            .and_then(|v| parse_br_number(v))
            .unwrap_or(0.0);
        if qty <= 0.0 {
            continue;
        }

        let mut price_cents = idx_price
            .and_then(|i| cols.get(i))
            .and_then(|v| parse_br_number(v))
            .map(|p| (p * 100.0).round() as i64)
            .unwrap_or(0);

        if price_cents == 0 {
            if let Some(total_val) = _idx_total_val
                .and_then(|i| cols.get(i))
                .and_then(|v| parse_br_number(v))
            {
                if total_val > 0.0 && qty > 0.0 {
                    price_cents = ((total_val / qty) * 100.0).round() as i64;
                }
            }
        }

        let type_hint = idx_type.and_then(|i| cols.get(i)).copied().unwrap_or("");

        let existing_portfolio: Option<String> = conn
            .query_row(
                "SELECT portfolio FROM investment_assets WHERE UPPER(ticker) = UPPER(?1) LIMIT 1",
                params![ticker],
                |row| row.get(0),
            )
            .ok();

        let suggested_portfolio = existing_portfolio
            .clone()
            .unwrap_or_else(|| detect_b3_portfolio(&ticker, type_hint, "acoes_dividendos"));

        if let Some(existing_item) = items
            .iter_mut()
            .find(|it: &&mut B3PositionPreviewItem| it.ticker.eq_ignore_ascii_case(&ticker))
        {
            existing_item.quantity += qty;
            if price_cents > 0 {
                existing_item.price_cents = price_cents;
            }
        } else {
            items.push(B3PositionPreviewItem {
                ticker,
                name,
                quantity: qty,
                price_cents,
                suggested_portfolio,
                existing_portfolio,
            });
        }
    }

    if items.is_empty() {
        return Err("Nenhum ativo válido com quantidade > 0 encontrado no CSV.".to_string());
    }

    Ok(items)
}

#[tauri::command]
pub fn commit_b3_positions_import(
    state: State<DbState>,
    items: Vec<B3PositionCommitItem>,
) -> Result<B3ImportResult, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut created = 0usize;
    let mut updated = 0usize;
    let mut skipped = 0usize;

    for item in items {
        let portfolio = item.portfolio.trim();
        if portfolio == "ignore"
            || !matches!(
                portfolio,
                "acoes_valorizacao" | "acoes_dividendos" | "fiis" | "renda_fixa" | "cripto"
            )
        {
            skipped += 1;
            continue;
        }

        let ticker = item.ticker.trim().to_uppercase();
        if ticker.len() < 2 || item.quantity <= 0.0 {
            skipped += 1;
            continue;
        }

        let existing: Result<i64, _> = conn.query_row(
            "SELECT id FROM investment_assets WHERE UPPER(ticker) = UPPER(?1) LIMIT 1",
            params![ticker],
            |row| row.get(0),
        );

        if let Ok(existing_id) = existing {
            if item.price_cents > 0 {
                conn.execute(
                    "UPDATE investment_assets
                     SET portfolio = ?1, quantity = ?2, current_price_cents = ?3, updated_at = CURRENT_TIMESTAMP
                     WHERE id = ?4",
                    params![portfolio, item.quantity, item.price_cents, existing_id],
                )
                .map_err(|e| e.to_string())?;
            } else {
                conn.execute(
                    "UPDATE investment_assets
                     SET portfolio = ?1, quantity = ?2, updated_at = CURRENT_TIMESTAMP
                     WHERE id = ?3",
                    params![portfolio, item.quantity, existing_id],
                )
                .map_err(|e| e.to_string())?;
            }
            updated += 1;
        } else {
            conn.execute(
                "INSERT INTO investment_assets (portfolio, name, ticker, status, target_pct, current_price_cents, average_price_cents, ceiling_price_cents, quantity, currency)
                 VALUES (?1, ?2, ?3, 'Comprar', 0.0, ?4, 0, NULL, ?5, 'BRL')",
                params![portfolio, item.name.trim(), ticker, item.price_cents, item.quantity],
            )
            .map_err(|e| e.to_string())?;
            created += 1;
        }
    }

    Ok(B3ImportResult {
        created,
        updated,
        skipped,
    })
}

/* =========================================================
   3. B3 INVESTOR AREA DIVIDENDS / PROVENTOS (.CSV) IMPORTER
   ========================================================= */

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct B3DividendsImportResult {
    pub imported: usize,
    pub duplicates: usize,
    pub skipped: usize,
}

fn normalize_br_date(raw: &str) -> Option<String> {
    let s = raw.trim();
    if s.len() >= 10 && s.as_bytes()[4] == b'-' && s.as_bytes()[7] == b'-' {
        return Some(s[..10].to_string());
    }
    let parts: Vec<&str> = s.split('/').collect();
    if parts.len() == 3 {
        let d = parts[0].trim().parse::<u32>().ok()?;
        let m = parts[1].trim().parse::<u32>().ok()?;
        let y = parts[2].trim().parse::<u32>().ok()?;
        if (1..=31).contains(&d) && (1..=12).contains(&m) && y >= 2000 {
            return Some(format!("{:04}-{:02}-{:02}", y, m, d));
        }
    }
    None
}

fn normalize_event_type(raw: &str) -> String {
    let lower = raw.trim().to_lowercase();
    if lower.contains("juros") || lower.contains("jcp") {
        "JCP".to_string()
    } else if lower.contains("rendimento") {
        "Rendimento".to_string()
    } else if lower.contains("dividendo") {
        "Dividendo".to_string()
    } else if raw.trim().is_empty() {
        "Provento".to_string()
    } else {
        raw.trim().to_string()
    }
}

#[tauri::command]
pub fn import_b3_dividends_csv(
    state: State<DbState>,
    csv_content: String,
) -> Result<B3DividendsImportResult, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut lines = csv_content
        .lines()
        .map(|l| l.trim().trim_start_matches('\u{FEFF}'))
        .filter(|l| !l.is_empty());

    let Some(header_line) = lines.next() else {
        return Err("Arquivo CSV de proventos vazio.".to_string());
    };

    let sep = if header_line.matches(';').count() >= header_line.matches(',').count() {
        ';'
    } else {
        ','
    };

    let headers: Vec<String> = header_line
        .split(sep)
        .map(|h| h.trim().trim_matches('"').to_lowercase())
        .collect();

    let find_col = |needles: &[&str]| -> Option<usize> {
        headers
            .iter()
            .position(|h| needles.iter().any(|n| h.contains(n)))
    };

    let idx_product = find_col(&["produto", "ativo", "papel", "ticker", "código", "codigo"]);
    let idx_date = find_col(&["pagamento", "data"]);
    let idx_event = find_col(&["tipo de evento", "evento", "tipo"]);
    let idx_qty = find_col(&["quantidade", "qtd"]);
    let idx_unit = find_col(&["preço unitário", "preco unitario", "valor unitário", "unitario"]);
    let idx_total = find_col(&["valor líquido", "valor liquido", "valor total", "total", "líquido", "liquido"]);

    if idx_product.is_none() || idx_date.is_none() || idx_total.is_none() {
        return Err(
            "Cabeçalho de Proventos B3 não reconhecido. Esperado colunas como Produto, Pagamento e Valor líquido."
                .to_string(),
        );
    }

    let mut imported = 0usize;
    let mut duplicates = 0usize;
    let mut skipped = 0usize;

    for line in lines {
        let cols: Vec<&str> = line
            .split(sep)
            .map(|c| c.trim().trim_matches('"'))
            .collect();
        if cols.len() < 3 {
            skipped += 1;
            continue;
        }

        let raw_product = idx_product.and_then(|i| cols.get(i)).copied().unwrap_or("");
        let (ticker, asset_name) = if raw_product.contains(" - ") {
            let mut parts = raw_product.splitn(2, " - ");
            let t = parts.next().unwrap_or("").trim().to_uppercase();
            let n = parts.next().unwrap_or("").trim().to_string();
            (t, n)
        } else {
            let t = raw_product.trim().to_uppercase();
            (t.clone(), t)
        };

        if ticker.len() < 3 {
            skipped += 1;
            continue;
        }

        let Some(payment_date) = idx_date
            .and_then(|i| cols.get(i))
            .and_then(|v| normalize_br_date(v))
        else {
            skipped += 1;
            continue;
        };

        let total_cents = idx_total
            .and_then(|i| cols.get(i))
            .and_then(|v| parse_br_number(v))
            .map(|v| (v * 100.0).round() as i64)
            .unwrap_or(0);

        if total_cents <= 0 {
            skipped += 1;
            continue;
        }

        let qty = idx_qty
            .and_then(|i| cols.get(i))
            .and_then(|v| parse_br_number(v))
            .unwrap_or(0.0);

        let unit_value_cents = idx_unit
            .and_then(|i| cols.get(i))
            .and_then(|v| parse_br_number(v))
            .map(|v| (v * 100.0).round() as i64)
            .unwrap_or_else(|| {
                if qty > 0.0 {
                    ((total_cents as f64) / qty).round() as i64
                } else {
                    0
                }
            });

        let event_type = normalize_event_type(
            idx_event.and_then(|i| cols.get(i)).copied().unwrap_or(""),
        );

        let ext_id = format!(
            "b3div:{}:{}:{}:{}",
            ticker, payment_date, event_type, total_cents
        );

        let exists: i64 = conn
            .query_row(
                "SELECT COUNT(*) FROM dividend_events WHERE external_id = ?1",
                params![ext_id],
                |row| row.get(0),
            )
            .unwrap_or(0);

        if exists > 0 {
            duplicates += 1;
            continue;
        }

        conn.execute(
            "INSERT INTO dividend_events (ticker, asset_name, event_type, payment_date, quantity, unit_value_cents, total_cents, external_id)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
            params![
                ticker,
                asset_name,
                event_type,
                payment_date,
                qty,
                unit_value_cents,
                total_cents,
                ext_id,
            ],
        )
        .map_err(|e| e.to_string())?;
        imported += 1;
    }

    Ok(B3DividendsImportResult {
        imported,
        duplicates,
        skipped,
    })
}

/* =========================================================
   4. NATIVE EXCEL (.XLSX / .XLS) SUPPORT FOR B3 EXPORTS
   ========================================================= */

fn cell_to_text(cell: &Data) -> String {
    match cell {
        Data::String(s) => s.trim().to_string(),
        Data::Float(f) => {
            if (f.fract()).abs() < 1e-9 {
                format!("{}", *f as i64)
            } else {
                format!("{}", f)
            }
        }
        Data::Int(i) => i.to_string(),
        Data::Bool(b) => b.to_string(),
        Data::DateTimeIso(s) | Data::DurationIso(s) => s.trim().to_string(),
        Data::DateTime(dt) => excel_serial_to_iso_date(dt.as_f64()).unwrap_or_default(),
        _ => String::new(),
    }
}

fn cell_to_number(cell: &Data) -> Option<f64> {
    match cell {
        Data::Float(f) => Some(*f),
        Data::Int(i) => Some(*i as f64),
        Data::String(s) => parse_br_number(s),
        _ => None,
    }
}

/// Convert Excel serial date (days since 1899-12-30) to YYYY-MM-DD using civil-from-days.
fn excel_serial_to_iso_date(serial: f64) -> Option<String> {
    let days = serial.floor() as i64;
    if !(1..=100_000).contains(&days) {
        return None;
    }
    // Unix epoch (1970-01-01) is Excel serial 25569
    let z = (days - 25569) + 719468;
    let era = if z >= 0 { z } else { z - 146096 } / 146097;
    let doe = (z - era * 146097) as u64;
    let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = if m <= 2 { y + 1 } else { y };
    if (1990..=2100).contains(&year) {
        Some(format!("{:04}-{:02}-{:02}", year, m, d))
    } else {
        None
    }
}

fn cell_to_iso_date(cell: &Data) -> Option<String> {
    match cell {
        Data::DateTime(dt) => excel_serial_to_iso_date(dt.as_f64()),
        Data::Float(f) => excel_serial_to_iso_date(*f),
        Data::Int(i) => excel_serial_to_iso_date(*i as f64),
        Data::DateTimeIso(s) | Data::String(s) => normalize_br_date(s),
        _ => None,
    }
}

fn is_b3_total_or_empty(product: &str, ticker: &str) -> bool {
    let p = product.trim().to_lowercase();
    let t = ticker.trim().to_lowercase();
    if p.is_empty() && t.is_empty() {
        return true;
    }
    p == "total"
        || t == "total"
        || p.starts_with("total ")
        || p == "-"
        || t == "-"
}

fn make_short_fixed_income_ticker(product: &str) -> String {
    let upper = product.trim().to_uppercase();
    let alnum: String = upper
        .chars()
        .filter(|c| c.is_ascii_alphanumeric())
        .take(10)
        .collect();
    if alnum.len() >= 3 {
        alnum
    } else {
        "RFIXA".to_string()
    }
}

#[tauri::command]
pub fn preview_b3_positions_xlsx(
    state: State<DbState>,
    file_base64: String,
) -> Result<Vec<B3PositionPreviewItem>, String> {
    let bytes = B64
        .decode(file_base64.trim())
        .map_err(|e| format!("Falha ao decodificar arquivo Excel: {}", e))?;
    let cursor = Cursor::new(bytes);
    let mut workbook = open_workbook_auto_from_rs(cursor)
        .map_err(|e| format!("Não foi possível abrir a planilha Excel (.xlsx): {}", e))?;

    let sheet_names = workbook.sheet_names().to_vec();
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut items = Vec::new();

    for sheet_name in sheet_names {
        let Ok(range) = workbook.worksheet_range(&sheet_name) else {
            continue;
        };
        let sheet_lower = sheet_name.to_lowercase();
        let rows: Vec<Vec<Data>> = range.rows().map(|r| r.to_vec()).collect();
        if rows.is_empty() {
            continue;
        }

        // Find header row (usually row 0, but scan first 5 rows just in case)
        let mut header_idx_opt: Option<usize> = None;
        for (r_idx, row) in rows.iter().take(5).enumerate() {
            let joined: String = row
                .iter()
                .map(|c| cell_to_text(c).to_lowercase())
                .collect::<Vec<_>>()
                .join(" | ");
            if joined.contains("produto") || joined.contains("código de negociação") || joined.contains("codigo de negociacao") {
                header_idx_opt = Some(r_idx);
                break;
            }
        }
        let Some(header_idx) = header_idx_opt else {
            continue;
        };

        let headers: Vec<String> = rows[header_idx]
            .iter()
            .map(|c| cell_to_text(c).to_lowercase())
            .collect();

        let find_col = |exact: &[&str], needles: &[&str]| -> Option<usize> {
            headers
                .iter()
                .position(|h| exact.iter().any(|e| h == e))
                .or_else(|| {
                    headers
                        .iter()
                        .position(|h| needles.iter().any(|n| h.contains(n)))
                })
        };

        let idx_ticker = find_col(
            &["código de negociação", "codigo de negociacao", "ticker"],
            &["código de negociação", "codigo de negociacao", "código", "codigo", "ticker"],
        );
        let idx_product = find_col(&["produto"], &["produto", "ativo", "nome"]);
        let idx_qty = find_col(&["quantidade", "qtd"], &["quantidade"]);
        let idx_price = find_col(
            &["preço de fechamento", "preco de fechamento", "preço atualizado", "preco atualizado"],
            &["preço de fechamento", "preco de fechamento", "preço", "preco", "valor unitário"],
        );
        let idx_total_val = find_col(
            &["valor atualizado"],
            &["valor atualizado", "valor líquido", "valor liquido", "valor total"],
        );
        let idx_type = find_col(&["tipo"], &["tipo", "classe", "categoria"]);

        if idx_product.is_none() && idx_ticker.is_none() {
            continue;
        }

        let is_rf_sheet = sheet_lower.contains("renda fixa")
            || sheet_lower.contains("tesouro")
            || sheet_lower.contains("título")
            || sheet_lower.contains("titulo");
        let is_fii_sheet = sheet_lower.contains("fundo") || sheet_lower.contains("fii");

        for row in rows.iter().skip(header_idx + 1) {
            let raw_product = idx_product
                .and_then(|i| row.get(i))
                .map(cell_to_text)
                .unwrap_or_default();
            let raw_ticker = idx_ticker
                .and_then(|i| row.get(i))
                .map(cell_to_text)
                .unwrap_or_default();

            if is_b3_total_or_empty(&raw_product, &raw_ticker) {
                continue;
            }

            let (ticker, name) = if !raw_ticker.is_empty() && raw_ticker != "-" {
                let clean_name = raw_product
                    .split(" - ")
                    .nth(1)
                    .unwrap_or(if raw_product.is_empty() {
                        &raw_ticker
                    } else {
                        &raw_product
                    })
                    .trim()
                    .to_string();
                (raw_ticker.trim().to_uppercase(), clean_name)
            } else if raw_product.contains(" - ") && !is_rf_sheet {
                let mut parts = raw_product.splitn(2, " - ");
                let t = parts.next().unwrap_or("").trim().to_uppercase();
                let n = parts.next().unwrap_or("").trim().to_string();
                (t, n)
            } else if is_rf_sheet && !raw_product.is_empty() {
                (make_short_fixed_income_ticker(&raw_product), raw_product.trim().to_string())
            } else {
                continue;
            };

            if ticker.len() < 2 || ticker == "TOTAL" {
                continue;
            }

            let mut qty = idx_qty
                .and_then(|i| row.get(i))
                .and_then(cell_to_number)
                .unwrap_or(0.0);

            let mut price_cents = idx_price
                .and_then(|i| row.get(i))
                .and_then(cell_to_number)
                .map(|p| (p * 100.0).round() as i64)
                .unwrap_or(0);

            let total_val = idx_total_val
                .and_then(|i| row.get(i))
                .and_then(cell_to_number)
                .unwrap_or(0.0);

            if qty <= 0.0 && is_rf_sheet && total_val > 0.0 {
                qty = 1.0;
                price_cents = (total_val * 100.0).round() as i64;
            }

            if qty <= 0.0 {
                continue;
            }

            if price_cents == 0 && total_val > 0.0 {
                price_cents = ((total_val / qty) * 100.0).round() as i64;
            }

            let type_hint = idx_type
                .and_then(|i| row.get(i))
                .map(cell_to_text)
                .unwrap_or_default();
            let combined_hint = format!("{} {}", sheet_name, type_hint);

            let existing_portfolio: Option<String> = conn
                .query_row(
                    "SELECT portfolio FROM investment_assets WHERE UPPER(ticker) = UPPER(?1) LIMIT 1",
                    params![ticker],
                    |r| r.get(0),
                )
                .ok();

            let suggested_portfolio = existing_portfolio.clone().unwrap_or_else(|| {
                if is_rf_sheet {
                    "renda_fixa".to_string()
                } else if is_fii_sheet {
                    "fiis".to_string()
                } else {
                    detect_b3_portfolio(&ticker, &combined_hint, "acoes_dividendos")
                }
            });

            if let Some(existing_item) = items
                .iter_mut()
                .find(|it: &&mut B3PositionPreviewItem| it.ticker.eq_ignore_ascii_case(&ticker))
            {
                existing_item.quantity += qty;
                if price_cents > 0 {
                    existing_item.price_cents = price_cents;
                }
            } else {
                items.push(B3PositionPreviewItem {
                    ticker,
                    name,
                    quantity: qty,
                    price_cents,
                    suggested_portfolio,
                    existing_portfolio,
                });
            }
        }
    }

    if items.is_empty() {
        return Err(
            "Nenhum ativo válido encontrado na planilha Excel da B3. Verifique se exportou o relatório de Posição."
                .to_string(),
        );
    }

    Ok(items)
}

#[tauri::command]
pub fn import_b3_dividends_xlsx(
    state: State<DbState>,
    file_base64: String,
) -> Result<B3DividendsImportResult, String> {
    let bytes = B64
        .decode(file_base64.trim())
        .map_err(|e| format!("Falha ao decodificar arquivo Excel: {}", e))?;
    let cursor = Cursor::new(bytes);
    let mut workbook = open_workbook_auto_from_rs(cursor)
        .map_err(|e| format!("Não foi possível abrir a planilha Excel (.xlsx): {}", e))?;

    let sheet_names = workbook.sheet_names().to_vec();
    let conn = state.0.lock().map_err(|e| e.to_string())?;

    let mut imported = 0usize;
    let mut duplicates = 0usize;
    let mut skipped = 0usize;
    let mut found_valid_sheet = false;

    for sheet_name in sheet_names {
        let Ok(range) = workbook.worksheet_range(&sheet_name) else {
            continue;
        };
        let rows: Vec<Vec<Data>> = range.rows().map(|r| r.to_vec()).collect();
        if rows.is_empty() {
            continue;
        }

        let mut header_idx_opt: Option<usize> = None;
        for (r_idx, row) in rows.iter().take(5).enumerate() {
            let joined: String = row
                .iter()
                .map(|c| cell_to_text(c).to_lowercase())
                .collect::<Vec<_>>()
                .join(" | ");
            if joined.contains("produto") && (joined.contains("pagamento") || joined.contains("data")) {
                header_idx_opt = Some(r_idx);
                break;
            }
        }
        let Some(header_idx) = header_idx_opt else {
            continue;
        };

        let headers: Vec<String> = rows[header_idx]
            .iter()
            .map(|c| cell_to_text(c).to_lowercase())
            .collect();

        let find_col = |needles: &[&str]| -> Option<usize> {
            headers
                .iter()
                .position(|h| needles.iter().any(|n| h.contains(n)))
        };

        let idx_product = find_col(&["produto", "ativo", "papel", "ticker", "código", "codigo"]);
        let idx_date = find_col(&["pagamento", "data"]);
        let idx_event = find_col(&["tipo de evento", "evento", "movimentação", "movimentacao", "tipo"]);
        let idx_qty = find_col(&["quantidade", "qtd"]);
        let idx_unit = find_col(&["preço unitário", "preco unitario", "valor unitário", "unitario"]);
        let idx_total = find_col(&["valor líquido", "valor liquido", "valor da operação", "valor da operacao", "valor total", "total", "líquido", "liquido"]);

        if idx_product.is_none() || idx_date.is_none() || idx_total.is_none() {
            continue;
        }
        found_valid_sheet = true;

        for row in rows.iter().skip(header_idx + 1) {
            let raw_product = idx_product
                .and_then(|i| row.get(i))
                .map(cell_to_text)
                .unwrap_or_default();

            if is_b3_total_or_empty(&raw_product, "") {
                continue;
            }

            let (ticker, asset_name) = if raw_product.contains(" - ") {
                let mut parts = raw_product.splitn(2, " - ");
                let t = parts.next().unwrap_or("").trim().to_uppercase();
                let n = parts.next().unwrap_or("").trim().to_string();
                (t, n)
            } else {
                let t = raw_product.trim().to_uppercase();
                (t.clone(), t)
            };

            if ticker.len() < 3 || ticker == "TOTAL" {
                skipped += 1;
                continue;
            }

            let Some(payment_date) = idx_date
                .and_then(|i| row.get(i))
                .and_then(cell_to_iso_date)
            else {
                skipped += 1;
                continue;
            };

            let total_cents = idx_total
                .and_then(|i| row.get(i))
                .and_then(cell_to_number)
                .map(|v| (v * 100.0).round() as i64)
                .unwrap_or(0);

            if total_cents <= 0 {
                skipped += 1;
                continue;
            }

            let qty = idx_qty
                .and_then(|i| row.get(i))
                .and_then(cell_to_number)
                .unwrap_or(0.0);

            let unit_value_cents = idx_unit
                .and_then(|i| row.get(i))
                .and_then(cell_to_number)
                .map(|v| (v * 100.0).round() as i64)
                .unwrap_or_else(|| {
                    if qty > 0.0 {
                        ((total_cents as f64) / qty).round() as i64
                    } else {
                        0
                    }
                });

            let raw_event = idx_event
                .and_then(|i| row.get(i))
                .map(cell_to_text)
                .unwrap_or_default();
            let event_type = normalize_event_type(&raw_event);

            let ext_id = format!(
                "b3div:{}:{}:{}:{}",
                ticker, payment_date, event_type, total_cents
            );

            let exists: i64 = conn
                .query_row(
                    "SELECT COUNT(*) FROM dividend_events WHERE external_id = ?1",
                    params![ext_id],
                    |r| r.get(0),
                )
                .unwrap_or(0);

            if exists > 0 {
                duplicates += 1;
                continue;
            }

            conn.execute(
                "INSERT INTO dividend_events (ticker, asset_name, event_type, payment_date, quantity, unit_value_cents, total_cents, external_id)
                 VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8)",
                params![
                    ticker,
                    asset_name,
                    event_type,
                    payment_date,
                    qty,
                    unit_value_cents,
                    total_cents,
                    ext_id,
                ],
            )
            .map_err(|e| e.to_string())?;
            imported += 1;
        }
    }

    if !found_valid_sheet {
        return Err(
            "Cabeçalho de Proventos B3 não encontrado no Excel. Esperado colunas como Produto, Pagamento e Valor líquido."
                .to_string(),
        );
    }

    Ok(B3DividendsImportResult {
        imported,
        duplicates,
        skipped,
    })
}
