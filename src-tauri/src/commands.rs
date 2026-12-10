use std::collections::BTreeMap;
use rusqlite::params;
use tauri::State;

use crate::db::DbState;
use crate::models::{
    AppSettings, Category, CategoryTotal, Goal, GoalInput, Installment, InstallmentInput,
    InstallmentReliefItem, MonthlyHistoryPoint, MonthlySummary, RecurringExpense,
    RecurringExpenseInput, Transaction, TransactionInput,
};

fn ym_to_index(year: i32, month: i32) -> i32 {
    year * 12 + (month - 1)
}

fn index_to_ym(idx: i32) -> (i32, i32) {
    let year = idx.div_euclid(12);
    let month = idx.rem_euclid(12) + 1;
    (year, month)
}

fn parse_ym_str(ym: &str) -> Option<(i32, i32)> {
    let parts: Vec<&str> = ym.split('-').collect();
    if parts.len() < 2 {
        return None;
    }
    let y = parts[0].parse::<i32>().ok()?;
    let m = parts[1].parse::<i32>().ok()?;
    if (1..=12).contains(&m) {
        Some((y, m))
    } else {
        None
    }
}

fn installment_monthly_cents(inst: &Installment, offset: i32) -> i64 {
    if inst.installments_count <= 0 {
        return 0;
    }
    let count = inst.installments_count as i64;
    let base = inst.total_cents / count;
    let remainder = inst.total_cents % count;
    // Distribute rounding cents cleanly on the first installments
    if (offset as i64) < remainder.abs() {
        if inst.total_cents >= 0 {
            base + 1
        } else {
            base - 1
        }
    } else {
        base
    }
}

fn load_all_data(
    conn: &rusqlite::Connection,
) -> Result<(Vec<Transaction>, Vec<RecurringExpense>, Vec<Installment>), String> {
    let mut tx_stmt = conn
        .prepare(
            "SELECT id, date, kind, category, description, amount_cents, payment_method
             FROM transactions ORDER BY date DESC, id DESC",
        )
        .map_err(|e| e.to_string())?;
    let transactions = tx_stmt
        .query_map([], |row| {
            Ok(Transaction {
                id: row.get(0)?,
                date: row.get(1)?,
                kind: row.get(2)?,
                category: row.get(3)?,
                description: row.get(4)?,
                amount_cents: row.get(5)?,
                payment_method: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut rec_stmt = conn
        .prepare(
            "SELECT id, COALESCE(kind, 'expense'), description, category, amount_cents, start_month, end_month
             FROM recurring_expenses ORDER BY id DESC",
        )
        .map_err(|e| e.to_string())?;
    let recurrings = rec_stmt
        .query_map([], |row| {
            Ok(RecurringExpense {
                id: row.get(0)?,
                kind: row.get(1)?,
                description: row.get(2)?,
                category: row.get(3)?,
                amount_cents: row.get(4)?,
                start_month: row.get(5)?,
                end_month: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut inst_stmt = conn
        .prepare(
            "SELECT id, description, category, total_cents, installments_count, start_year, start_month
             FROM installments ORDER BY start_year ASC, start_month ASC, id DESC",
        )
        .map_err(|e| e.to_string())?;
    let installments = inst_stmt
        .query_map([], |row| {
            Ok(Installment {
                id: row.get(0)?,
                description: row.get(1)?,
                category: row.get(2)?,
                total_cents: row.get(3)?,
                installments_count: row.get(4)?,
                start_year: row.get(5)?,
                start_month: row.get(6)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    Ok((transactions, recurrings, installments))
}

#[tauri::command]
pub fn get_categories(state: State<DbState>) -> Result<Vec<Category>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, kind, color FROM categories ORDER BY kind, name")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(Category {
                id: row.get(0)?,
                name: row.get(1)?,
                kind: row.get(2)?,
                color: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn add_category(
    state: State<DbState>,
    name: String,
    kind: String,
    color: String,
) -> Result<Category, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let trimmed = name.trim().to_string();
    if trimmed.is_empty() {
        return Err("Nome da categoria não pode ser vazio".to_string());
    }
    conn.execute(
        "INSERT INTO categories (name, kind, color) VALUES (?1, ?2, ?3)",
        params![trimmed, kind, color],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(Category {
        id,
        name: trimmed,
        kind,
        color,
    })
}

#[tauri::command]
pub fn delete_category(state: State<DbState>, id: i64) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM categories WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_transactions(
    state: State<DbState>,
    kind: Option<String>,
    year: Option<i32>,
    month: Option<i32>,
) -> Result<Vec<Transaction>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let (all_txs, _, _) = load_all_data(&conn)?;
    let prefix = match (year, month) {
        (Some(y), Some(m)) => Some(format!("{:04}-{:02}", y, m)),
        (Some(y), None) => Some(format!("{:04}-", y)),
        _ => None,
    };

    let filtered = all_txs
        .into_iter()
        .filter(|tx| {
            if let Some(ref k) = kind {
                if &tx.kind != k {
                    return false;
                }
            }
            if let Some(ref p) = prefix {
                if !tx.date.starts_with(p) {
                    return false;
                }
            }
            true
        })
        .collect();

    Ok(filtered)
}

#[tauri::command]
pub fn create_transaction(
    state: State<DbState>,
    input: TransactionInput,
) -> Result<Transaction, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO transactions (date, kind, category, description, amount_cents, payment_method)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            input.date,
            input.kind,
            input.category,
            input.description,
            input.amount_cents,
            input.payment_method
        ],
    )
    .map_err(|e| e.to_string())?;

    let id = conn.last_insert_rowid();
    Ok(Transaction {
        id,
        date: input.date,
        kind: input.kind,
        category: input.category,
        description: input.description,
        amount_cents: input.amount_cents,
        payment_method: input.payment_method,
    })
}

#[tauri::command]
pub fn update_transaction(
    state: State<DbState>,
    id: i64,
    input: TransactionInput,
) -> Result<Transaction, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE transactions
         SET date = ?1, kind = ?2, category = ?3, description = ?4, amount_cents = ?5, payment_method = ?6
         WHERE id = ?7",
        params![
            input.date,
            input.kind,
            input.category,
            input.description,
            input.amount_cents,
            input.payment_method,
            id
        ],
    )
    .map_err(|e| e.to_string())?;

    Ok(Transaction {
        id,
        date: input.date,
        kind: input.kind,
        category: input.category,
        description: input.description,
        amount_cents: input.amount_cents,
        payment_method: input.payment_method,
    })
}

#[tauri::command]
pub fn delete_transaction(state: State<DbState>, id: i64) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM transactions WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_recurring_expenses(state: State<DbState>) -> Result<Vec<RecurringExpense>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let (_, recurrings, _) = load_all_data(&conn)?;
    Ok(recurrings)
}

#[tauri::command]
pub fn create_recurring_expense(
    state: State<DbState>,
    input: RecurringExpenseInput,
) -> Result<RecurringExpense, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let kind = if input.kind == "income" {
        "income".to_string()
    } else {
        "expense".to_string()
    };
    let end_month = input.end_month.filter(|s| !s.trim().is_empty());
    conn.execute(
        "INSERT INTO recurring_expenses (kind, description, category, amount_cents, start_month, end_month)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            kind,
            input.description,
            input.category,
            input.amount_cents,
            input.start_month,
            end_month
        ],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(RecurringExpense {
        id,
        kind,
        description: input.description,
        category: input.category,
        amount_cents: input.amount_cents,
        start_month: input.start_month,
        end_month,
    })
}

#[tauri::command]
pub fn update_recurring_expense(
    state: State<DbState>,
    id: i64,
    input: RecurringExpenseInput,
) -> Result<RecurringExpense, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let kind = if input.kind == "income" {
        "income".to_string()
    } else {
        "expense".to_string()
    };
    let end_month = input.end_month.filter(|s| !s.trim().is_empty());
    conn.execute(
        "UPDATE recurring_expenses
         SET kind = ?1, description = ?2, category = ?3, amount_cents = ?4, start_month = ?5, end_month = ?6
         WHERE id = ?7",
        params![
            kind,
            input.description,
            input.category,
            input.amount_cents,
            input.start_month,
            end_month,
            id
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(RecurringExpense {
        id,
        kind,
        description: input.description,
        category: input.category,
        amount_cents: input.amount_cents,
        start_month: input.start_month,
        end_month,
    })
}

#[tauri::command]
pub fn delete_recurring_expense(state: State<DbState>, id: i64) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM recurring_expenses WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn list_installments(state: State<DbState>) -> Result<Vec<Installment>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let (_, _, installments) = load_all_data(&conn)?;
    Ok(installments)
}

#[tauri::command]
pub fn create_installment(
    state: State<DbState>,
    input: InstallmentInput,
) -> Result<Installment, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO installments (description, category, total_cents, installments_count, start_year, start_month)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
        params![
            input.description,
            input.category,
            input.total_cents,
            input.installments_count,
            input.start_year,
            input.start_month
        ],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(Installment {
        id,
        description: input.description,
        category: input.category,
        total_cents: input.total_cents,
        installments_count: input.installments_count,
        start_year: input.start_year,
        start_month: input.start_month,
    })
}

#[tauri::command]
pub fn update_installment(
    state: State<DbState>,
    id: i64,
    input: InstallmentInput,
) -> Result<Installment, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "UPDATE installments
         SET description = ?1, category = ?2, total_cents = ?3, installments_count = ?4, start_year = ?5, start_month = ?6
         WHERE id = ?7",
        params![
            input.description,
            input.category,
            input.total_cents,
            input.installments_count,
            input.start_year,
            input.start_month,
            id
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(Installment {
        id,
        description: input.description,
        category: input.category,
        total_cents: input.total_cents,
        installments_count: input.installments_count,
        start_year: input.start_year,
        start_month: input.start_month,
    })
}

#[tauri::command]
pub fn delete_installment(state: State<DbState>, id: i64) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM installments WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn get_monthly_summary(
    state: State<DbState>,
    year: i32,
    month: i32,
) -> Result<MonthlySummary, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let (transactions, recurrings, installments) = load_all_data(&conn)?;
    let target_idx = ym_to_index(year, month);
    let target_prefix = format!("{:04}-{:02}", year, month);

    let mut total_income_cents: i64 = 0;
    let mut variable_expense_cents: i64 = 0;
    let mut fixed_expense_cents: i64 = 0;
    let mut installment_expense_cents: i64 = 0;

    let mut expense_map: BTreeMap<String, i64> = BTreeMap::new();
    let mut income_map: BTreeMap<String, i64> = BTreeMap::new();

    // Overall accumulated totals up to the selected month (inclusive)
    let mut overall_income_cents: i64 = 0;
    let mut overall_expense_cents: i64 = 0;

    for tx in &transactions {
        if let Some((ty, tm)) = parse_ym_str(&tx.date) {
            let tx_idx = ym_to_index(ty, tm);
            if tx_idx <= target_idx {
                if tx.kind == "income" {
                    overall_income_cents += tx.amount_cents;
                } else {
                    overall_expense_cents += tx.amount_cents;
                }
            }
        }

        if tx.date.starts_with(&target_prefix) {
            if tx.kind == "income" {
                total_income_cents += tx.amount_cents;
                *income_map.entry(tx.category.clone()).or_insert(0) += tx.amount_cents;
            } else {
                variable_expense_cents += tx.amount_cents;
                *expense_map.entry(tx.category.clone()).or_insert(0) += tx.amount_cents;
            }
        }
    }

    for rec in &recurrings {
        if let Some((sy, sm)) = parse_ym_str(&rec.start_month) {
            let start_idx = ym_to_index(sy, sm);
            let end_idx = rec
                .end_month
                .as_deref()
                .and_then(parse_ym_str)
                .map(|(ey, em)| ym_to_index(ey, em))
                .unwrap_or(i32::MAX);

            if target_idx >= start_idx && target_idx <= end_idx {
                if rec.kind == "income" {
                    total_income_cents += rec.amount_cents;
                    *income_map.entry(rec.category.clone()).or_insert(0) += rec.amount_cents;
                } else {
                    fixed_expense_cents += rec.amount_cents;
                    *expense_map.entry(rec.category.clone()).or_insert(0) += rec.amount_cents;
                }
            }

            if target_idx >= start_idx {
                let effective_end = target_idx.min(end_idx);
                let active_months = (effective_end - start_idx + 1) as i64;
                if active_months > 0 {
                    if rec.kind == "income" {
                        overall_income_cents += active_months * rec.amount_cents;
                    } else {
                        overall_expense_cents += active_months * rec.amount_cents;
                    }
                }
            }
        }
    }

    for inst in &installments {
        let start_idx = ym_to_index(inst.start_year, inst.start_month);
        let end_idx = start_idx + inst.installments_count - 1;

        if target_idx >= start_idx && target_idx <= end_idx {
            let offset = target_idx - start_idx;
            let val = installment_monthly_cents(inst, offset);
            installment_expense_cents += val;
            *expense_map.entry(inst.category.clone()).or_insert(0) += val;
        }

        if target_idx >= start_idx {
            let effective_end = target_idx.min(end_idx);
            for idx in start_idx..=effective_end {
                overall_expense_cents += installment_monthly_cents(inst, idx - start_idx);
            }
        }
    }

    let total_expense_cents =
        variable_expense_cents + fixed_expense_cents + installment_expense_cents;
    let balance_cents = total_income_cents - total_expense_cents;
    let savings_rate = if total_income_cents > 0 {
        (balance_cents as f64) / (total_income_cents as f64)
    } else {
        0.0
    };

    let mut expenses_by_category: Vec<CategoryTotal> = expense_map
        .into_iter()
        .map(|(category, total_cents)| CategoryTotal {
            category,
            total_cents,
        })
        .collect();
    expenses_by_category.sort_by(|a, b| b.total_cents.cmp(&a.total_cents));

    let mut incomes_by_category: Vec<CategoryTotal> = income_map
        .into_iter()
        .map(|(category, total_cents)| CategoryTotal {
            category,
            total_cents,
        })
        .collect();
    incomes_by_category.sort_by(|a, b| b.total_cents.cmp(&a.total_cents));

    Ok(MonthlySummary {
        year,
        month,
        total_income_cents,
        total_expense_cents,
        variable_expense_cents,
        fixed_expense_cents,
        installment_expense_cents,
        balance_cents,
        savings_rate,
        expenses_by_category,
        incomes_by_category,
        overall_income_cents,
        overall_expense_cents,
        overall_balance_cents: overall_income_cents - overall_expense_cents,
    })
}

#[tauri::command]
pub fn get_monthly_history(
    state: State<DbState>,
    start_year: i32,
    start_month: i32,
    months_count: i32,
) -> Result<Vec<MonthlyHistoryPoint>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let (transactions, recurrings, installments) = load_all_data(&conn)?;
    let start_idx = ym_to_index(start_year, start_month);
    let safe_count = months_count.clamp(1, 120);

    let mut points = Vec::with_capacity(safe_count as usize);

    for step in 0..safe_count {
        let idx = start_idx + step;
        let (y, m) = index_to_ym(idx);
        let prefix = format!("{:04}-{:02}", y, m);

        let mut income_cents: i64 = 0;
        let mut variable_expense_cents: i64 = 0;
        let mut fixed_cents: i64 = 0;
        let mut installment_cents: i64 = 0;

        for tx in &transactions {
            if tx.date.starts_with(&prefix) {
                if tx.kind == "income" {
                    income_cents += tx.amount_cents;
                } else {
                    variable_expense_cents += tx.amount_cents;
                }
            }
        }

        for rec in &recurrings {
            if let Some((sy, sm)) = parse_ym_str(&rec.start_month) {
                let s_idx = ym_to_index(sy, sm);
                let e_idx = rec
                    .end_month
                    .as_deref()
                    .and_then(parse_ym_str)
                    .map(|(ey, em)| ym_to_index(ey, em))
                    .unwrap_or(i32::MAX);
                if idx >= s_idx && idx <= e_idx {
                    if rec.kind == "income" {
                        income_cents += rec.amount_cents;
                    } else {
                        fixed_cents += rec.amount_cents;
                    }
                }
            }
        }

        for inst in &installments {
            let s_idx = ym_to_index(inst.start_year, inst.start_month);
            let e_idx = s_idx + inst.installments_count - 1;
            if idx >= s_idx && idx <= e_idx {
                installment_cents += installment_monthly_cents(inst, idx - s_idx);
            }
        }

        let expense_cents = variable_expense_cents + fixed_cents + installment_cents;
        let balance_cents = income_cents - expense_cents;
        let savings_rate = if income_cents > 0 {
            (balance_cents as f64) / (income_cents as f64)
        } else {
            0.0
        };
        let has_data = income_cents > 0 || expense_cents > 0;

        points.push(MonthlyHistoryPoint {
            year: y,
            month: m,
            label: format!("{:02}/{}", m, y),
            income_cents,
            expense_cents,
            fixed_cents,
            installment_cents,
            variable_expense_cents,
            balance_cents,
            savings_rate,
            has_data,
        });
    }

    Ok(points)
}

#[tauri::command]
pub fn get_installment_relief_timeline(
    state: State<DbState>,
    from_year: i32,
    from_month: i32,
) -> Result<Vec<InstallmentReliefItem>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let (_, _, installments) = load_all_data(&conn)?;
    let from_idx = ym_to_index(from_year, from_month);

    let mut items: Vec<InstallmentReliefItem> = Vec::new();

    for inst in installments {
        let start_idx = ym_to_index(inst.start_year, inst.start_month);
        let last_idx = start_idx + inst.installments_count - 1;
        if last_idx < from_idx {
            continue;
        }
        let relief_idx = last_idx + 1;
        let (last_y, last_m) = index_to_ym(last_idx);
        let (rel_y, rel_m) = index_to_ym(relief_idx);
        let remaining = (last_idx - from_idx.max(start_idx)) + 1;

        items.push(InstallmentReliefItem {
            installment_id: inst.id,
            description: inst.description.clone(),
            category: inst.category.clone(),
            last_payment_label: format!("{:02}/{}", last_m, last_y),
            relief_year: rel_y,
            relief_month: rel_m,
            relief_label: format!("{:02}/{}", rel_m, rel_y),
            monthly_cents: installment_monthly_cents(&inst, 0),
            remaining_installments: remaining,
        });
    }

    items.sort_by_key(|i| ym_to_index(i.relief_year, i.relief_month));
    Ok(items)
}

#[tauri::command]
pub fn get_settings(state: State<DbState>) -> Result<AppSettings, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let raw: Result<String, _> = conn.query_row(
        "SELECT value FROM app_settings WHERE key = 'app_settings'",
        [],
        |row| row.get(0),
    );
    match raw {
        Ok(json) => Ok(serde_json::from_str(&json).unwrap_or_default()),
        Err(_) => Ok(AppSettings::default()),
    }
}

#[tauri::command]
pub fn save_settings(state: State<DbState>, settings: AppSettings) -> Result<AppSettings, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let json = serde_json::to_string(&settings).map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES ('app_settings', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![json],
    )
    .map_err(|e| e.to_string())?;
    Ok(settings)
}

#[tauri::command]
pub fn load_demo_data(state: State<DbState>, year: i32, month: i32) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute_batch(
        "
        DELETE FROM transactions;
        DELETE FROM recurring_expenses;
        DELETE FROM installments;
        DELETE FROM investment_assets;
        DELETE FROM goals;
        ",
    )
    .map_err(|e| e.to_string())?;

    let ym = format!("{:04}-{:02}", year, month);
    let prev_idx = ym_to_index(year, month) - 1;
    let (py, pm) = index_to_ym(prev_idx);
    let prev_ym = format!("{:04}-{:02}", py, pm);

    // Demo incomes
    let demo_txs = [
        (format!("{}-05", ym), "income", "Salário", "Salário Mensal (Demo)", 580000_i64, Some("Pix")),
        (format!("{}-01", ym), "income", "Vale Alimentação", "Benefício Alimentação", 85000, Some("Cartão VA")),
        (format!("{}-14", ym), "income", "Freelance (FTs)", "Projeto Web Landing Page", 120000, Some("Pix")),
        (format!("{}-05", prev_ym), "income", "Salário", "Salário Mensal (Demo)", 580000, Some("Pix")),
        (format!("{}-01", prev_ym), "income", "Vale Alimentação", "Benefício Alimentação", 85000, Some("Cartão VA")),
        // Demo variable expenses
        (format!("{}-03", ym), "expense", "Alimentação", "Supermercado Central", 48250, Some("Cartão de crédito")),
        (format!("{}-07", ym), "expense", "Transporte", "Combustível Posto Shell", 21500, Some("Cartão de crédito")),
        (format!("{}-09", ym), "expense", "Lazer", "Cinema + Jantar", 16490, Some("Cartão de crédito")),
        (format!("{}-11", ym), "expense", "Saúde", "Farmácia Popular", 8940, Some("Débito")),
        (format!("{}-15", ym), "expense", "Jogos", "Promoção Steam", 9990, Some("Cartão de crédito")),
        (format!("{}-18", ym), "expense", "Investimentos", "Aporte Mensal Carteira", 120000, Some("Pix")),
        (format!("{}-10", prev_ym), "expense", "Alimentação", "Supermercado Central", 51200, Some("Cartão de crédito")),
        (format!("{}-16", prev_ym), "expense", "Transporte", "Revisão Preventiva", 34000, Some("Cartão de crédito")),
        (format!("{}-20", prev_ym), "expense", "Investimentos", "Aporte Mensal Carteira", 100000, Some("Pix")),
    ];

    for (date, kind, cat, desc, amt, method) in demo_txs {
        conn.execute(
            "INSERT INTO transactions (date, kind, category, description, amount_cents, payment_method)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![date, kind, cat, desc, amt, method],
        )
        .map_err(|e| e.to_string())?;
    }

    // Demo recurring expenses
    let demo_recs = [
        ("Aluguel + Condomínio", "Moradia", 165000_i64, prev_ym.clone(), None::<String>),
        ("Internet Fibra 500MB", "Moradia", 11990, prev_ym.clone(), None),
        ("Streaming Música", "Assinaturas", 2390, prev_ym.clone(), None),
        ("Seguro Auto", "Transporte", 21000, prev_ym.clone(), None),
        ("Plataforma de Análises", "Assinaturas", 2990, prev_ym.clone(), None),
    ];

    for (desc, cat, amt, start_m, end_m) in demo_recs {
        conn.execute(
            "INSERT INTO recurring_expenses (description, category, amount_cents, start_month, end_month)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![desc, cat, amt, start_m, end_m],
        )
        .map_err(|e| e.to_string())?;
    }

    // Demo installments
    let demo_insts = [
        ("Notebook Trabalho", "Educação", 480000_i64, 10, py, pm),
        ("Financiamento Equipamento", "Empréstimos", 360000, 6, py, pm),
        ("Monitor Ultrawide", "Lazer", 180000, 3, year, month),
    ];

    for (desc, cat, total, cnt, sy, sm) in demo_insts {
        conn.execute(
            "INSERT INTO installments (description, category, total_cents, installments_count, start_year, start_month)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![desc, cat, total, cnt, sy, sm],
        )
        .map_err(|e| e.to_string())?;
    }

    // Demo investments across the 4 independent sub-portfolios (fictional data)
    let demo_assets: Vec<(&str, &str, &str, &str, f64, i64, Option<i64>, f64)> = vec![
        // Ações - Valorização (100% meta)
        ("acoes_valorizacao", "Prio S.A.", "PRIO3", "Comprar", 0.30, 4450, Some(6000), 12.0),
        ("acoes_valorizacao", "Klabin S.A.", "KLBN4", "Comprar", 0.25, 395, Some(550), 80.0),
        ("acoes_valorizacao", "B3 S.A.", "B3SA3", "Aguardar", 0.25, 1340, Some(1400), 30.0),
        ("acoes_valorizacao", "Vivara Participações", "VIVA3", "Comprar", 0.20, 2180, Some(2600), 10.0),
        // Ações - Dividendos (100% meta)
        ("acoes_dividendos", "Banco do Brasil S.A.", "BBAS3", "Comprar", 0.30, 2740, Some(3200), 40.0),
        ("acoes_dividendos", "BB Seguridade", "BBSE3", "Aguardar", 0.25, 3620, Some(3550), 15.0),
        ("acoes_dividendos", "Vale S.A.", "VALE3", "Comprar", 0.25, 5980, Some(7500), 12.0),
        ("acoes_dividendos", "Itaúsa S.A.", "ITSA4", "Comprar", 0.20, 1025, Some(1150), 60.0),
        // FIIs (100% meta)
        ("fiis", "Kinea Rendimentos Imobiliários", "KNCR11", "Comprar", 0.35, 10320, Some(10600), 10.0),
        ("fiis", "Kinea Securities FII", "KNSC11", "Comprar", 0.35, 895, Some(950), 90.0),
        ("fiis", "Pátria Escritórios FII", "HGRE11", "Aguardar", 0.30, 11250, Some(11000), 4.0),
        // Renda Fixa (100% meta)
        ("renda_fixa", "Tesouro Selic 2029", "SELIC29", "Comprar", 0.60, 10000, None, 4.0),
        ("renda_fixa", "CDB Liquidez Diária 110% CDI", "CDB110", "Comprar", 0.40, 10000, None, 2.0),
    ];

    for (portfolio, name, ticker, status, target_pct, price_cents, ceiling, qty) in demo_assets {
        conn.execute(
            "INSERT INTO investment_assets (portfolio, name, ticker, status, target_pct, current_price_cents, ceiling_price_cents, quantity, currency)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, 'BRL')",
            params![portfolio, name, ticker, status, target_pct, price_cents, ceiling, qty],
        )
        .map_err(|e| e.to_string())?;
    }

    // Demo goals
    let demo_goals = [
        ("Reserva de Emergência (6 meses)", 1800000_i64, 950000_i64, Some("2027-06"), "#10b981"),
        ("Troca de Notebook / Setup", 650000_i64, 240000_i64, Some("2027-03"), "#3b82f6"),
        ("Viagem de Férias", 500000_i64, 420000_i64, Some("2026-12"), "#f59e0b"),
    ];
    for (name, target, current, deadline, color) in demo_goals {
        conn.execute(
            "INSERT INTO goals (name, target_cents, current_cents, deadline_month, color)
             VALUES (?1, ?2, ?3, ?4, ?5)",
            params![name, target, current, deadline, color],
        )
        .map_err(|e| e.to_string())?;
    }

    Ok(())
}

#[tauri::command]
pub fn list_goals(state: State<DbState>) -> Result<Vec<Goal>, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT id, name, target_cents, current_cents, deadline_month, color FROM goals ORDER BY id DESC")
        .map_err(|e| e.to_string())?;
    let rows = stmt
        .query_map([], |row| {
            Ok(Goal {
                id: row.get(0)?,
                name: row.get(1)?,
                target_cents: row.get(2)?,
                current_cents: row.get(3)?,
                deadline_month: row.get(4)?,
                color: row.get(5)?,
            })
        })
        .map_err(|e| e.to_string())?;
    rows.collect::<Result<Vec<_>, _>>().map_err(|e| e.to_string())
}

#[tauri::command]
pub fn create_goal(state: State<DbState>, input: GoalInput) -> Result<Goal, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let deadline = input.deadline_month.filter(|s| !s.trim().is_empty());
    conn.execute(
        "INSERT INTO goals (name, target_cents, current_cents, deadline_month, color)
         VALUES (?1, ?2, ?3, ?4, ?5)",
        params![
            input.name.trim(),
            input.target_cents,
            input.current_cents,
            deadline,
            input.color
        ],
    )
    .map_err(|e| e.to_string())?;
    let id = conn.last_insert_rowid();
    Ok(Goal {
        id,
        name: input.name.trim().to_string(),
        target_cents: input.target_cents,
        current_cents: input.current_cents,
        deadline_month: deadline,
        color: input.color,
    })
}

#[tauri::command]
pub fn update_goal(state: State<DbState>, id: i64, input: GoalInput) -> Result<Goal, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let deadline = input.deadline_month.filter(|s| !s.trim().is_empty());
    conn.execute(
        "UPDATE goals
         SET name = ?1, target_cents = ?2, current_cents = ?3, deadline_month = ?4, color = ?5
         WHERE id = ?6",
        params![
            input.name.trim(),
            input.target_cents,
            input.current_cents,
            deadline,
            input.color,
            id
        ],
    )
    .map_err(|e| e.to_string())?;
    Ok(Goal {
        id,
        name: input.name.trim().to_string(),
        target_cents: input.target_cents,
        current_cents: input.current_cents,
        deadline_month: deadline,
        color: input.color,
    })
}

#[tauri::command]
pub fn delete_goal(state: State<DbState>, id: i64) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute("DELETE FROM goals WHERE id = ?1", params![id])
        .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn clear_all_data(state: State<DbState>) -> Result<(), String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute_batch(
        "
        DELETE FROM transactions;
        DELETE FROM recurring_expenses;
        DELETE FROM installments;
        DELETE FROM investment_assets;
        DELETE FROM goals;
        ",
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}
