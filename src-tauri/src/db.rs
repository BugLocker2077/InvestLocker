use std::path::Path;
use std::sync::Mutex;
use rusqlite::{params, Connection, Result};

use crate::models::AppSettings;

pub struct DbState(pub Mutex<Connection>);

pub fn init_database(db_path: &Path) -> Result<Connection> {
    if let Some(parent) = db_path.parent() {
        std::fs::create_dir_all(parent).ok();
    }

    let conn = Connection::open(db_path)?;
    conn.execute_batch(
        "
        PRAGMA journal_mode = WAL;
        PRAGMA foreign_keys = ON;
        ",
    )?;

    run_migrations(&conn)?;
    seed_default_categories(&conn)?;
    ensure_default_settings(&conn)?;

    Ok(conn)
}

fn run_migrations(conn: &Connection) -> Result<()> {
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS schema_migrations (
            version INTEGER PRIMARY KEY,
            applied_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS categories (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            kind TEXT NOT NULL CHECK(kind IN ('expense', 'income')),
            color TEXT NOT NULL DEFAULT '#10b981',
            UNIQUE(name, kind)
        );

        CREATE TABLE IF NOT EXISTS transactions (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            date TEXT NOT NULL,
            kind TEXT NOT NULL CHECK(kind IN ('expense', 'income')),
            category TEXT NOT NULL,
            description TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            payment_method TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_transactions_date ON transactions(date);
        CREATE INDEX IF NOT EXISTS idx_transactions_kind ON transactions(kind);

        CREATE TABLE IF NOT EXISTS recurring_expenses (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            description TEXT NOT NULL,
            category TEXT NOT NULL,
            amount_cents INTEGER NOT NULL,
            start_month TEXT NOT NULL,
            end_month TEXT,
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS installments (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            description TEXT NOT NULL,
            category TEXT NOT NULL,
            total_cents INTEGER NOT NULL,
            installments_count INTEGER NOT NULL CHECK(installments_count > 0),
            start_year INTEGER NOT NULL,
            start_month INTEGER NOT NULL CHECK(start_month BETWEEN 1 AND 12),
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE TABLE IF NOT EXISTS app_settings (
            key TEXT PRIMARY KEY,
            value TEXT NOT NULL
        );

        CREATE TABLE IF NOT EXISTS investment_assets (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            portfolio TEXT NOT NULL CHECK(portfolio IN ('acoes_valorizacao', 'acoes_dividendos', 'fiis', 'renda_fixa')),
            name TEXT NOT NULL,
            ticker TEXT NOT NULL,
            status TEXT NOT NULL CHECK(status IN ('Comprar', 'Aguardar', 'Evitar')) DEFAULT 'Comprar',
            target_pct REAL NOT NULL DEFAULT 0.0,
            current_price_cents INTEGER NOT NULL DEFAULT 0,
            ceiling_price_cents INTEGER,
            quantity REAL NOT NULL DEFAULT 0.0,
            currency TEXT NOT NULL DEFAULT 'BRL',
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );

        CREATE INDEX IF NOT EXISTS idx_investment_assets_portfolio ON investment_assets(portfolio);

        CREATE TABLE IF NOT EXISTS market_indicators (
            key TEXT PRIMARY KEY,
            label TEXT NOT NULL,
            value REAL NOT NULL,
            unit TEXT NOT NULL,
            reference_date TEXT NOT NULL,
            updated_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP,
            error TEXT
        );

        INSERT OR IGNORE INTO schema_migrations (version) VALUES (1);
        INSERT OR IGNORE INTO schema_migrations (version) VALUES (2);
        ",
    )?;

    // Migration v3: add external_id column to transactions for OFX deduplication
    let has_v3: i64 = conn
        .query_row(
            "SELECT COUNT(*) FROM schema_migrations WHERE version = 3",
            [],
            |row| row.get(0),
        )
        .unwrap_or(0);
    if has_v3 == 0 {
        let _ = conn.execute("ALTER TABLE transactions ADD COLUMN external_id TEXT", []);
        let _ = conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_transactions_external_id ON transactions(external_id)",
            [],
        );
        conn.execute(
            "INSERT OR IGNORE INTO schema_migrations (version) VALUES (3)",
            [],
        )?;
    }

    // Migration v4: financial goals / savings buckets
    conn.execute_batch(
        "
        CREATE TABLE IF NOT EXISTS goals (
            id INTEGER PRIMARY KEY AUTOINCREMENT,
            name TEXT NOT NULL,
            target_cents INTEGER NOT NULL CHECK(target_cents > 0),
            current_cents INTEGER NOT NULL DEFAULT 0,
            deadline_month TEXT,
            color TEXT NOT NULL DEFAULT '#10b981',
            created_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
        );
        INSERT OR IGNORE INTO schema_migrations (version) VALUES (4);
        ",
    )?;

    Ok(())
}

fn seed_default_categories(conn: &Connection) -> Result<()> {
    let count: i64 = conn.query_row("SELECT COUNT(*) FROM categories", [], |row| row.get(0))?;
    if count > 0 {
        return Ok(());
    }

    let expense_categories = [
        ("Alimentação", "#f59e0b"),
        ("Assinaturas", "#8b5cf6"),
        ("Jogos", "#ec4899"),
        ("Moradia", "#3b82f6"),
        ("Transporte", "#06b6d4"),
        ("Lazer", "#f97316"),
        ("Saúde", "#ef4444"),
        ("Educação", "#6366f1"),
        ("Roupas", "#14b8a6"),
        ("Presentes", "#d946ef"),
        ("Investimentos", "#10b981"),
        ("Empréstimos", "#e11d48"),
        ("Outros", "#64748b"),
    ];

    let income_categories = [
        ("Salário", "#10b981"),
        ("Vale Alimentação", "#22c55e"),
        ("Freelance (FTs)", "#06b6d4"),
        ("Bico", "#3b82f6"),
        ("Vendas", "#8b5cf6"),
        ("Rendimentos", "#eab308"),
        ("Outros", "#64748b"),
    ];

    let mut stmt = conn.prepare(
        "INSERT OR IGNORE INTO categories (name, kind, color) VALUES (?1, ?2, ?3)",
    )?;

    for (name, color) in expense_categories {
        stmt.execute(params![name, "expense", color])?;
    }
    for (name, color) in income_categories {
        stmt.execute(params![name, "income", color])?;
    }

    Ok(())
}

fn ensure_default_settings(conn: &Connection) -> Result<()> {
    let exists: i64 = conn.query_row(
        "SELECT COUNT(*) FROM app_settings WHERE key = 'app_settings'",
        [],
        |row| row.get(0),
    )?;
    if exists == 0 {
        let default_json =
            serde_json::to_string(&AppSettings::default()).unwrap_or_else(|_| "{}".to_string());
        conn.execute(
            "INSERT INTO app_settings (key, value) VALUES ('app_settings', ?1)",
            params![default_json],
        )?;
    }
    Ok(())
}
