use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use argon2::{
    password_hash::{PasswordHash, PasswordHasher, PasswordVerifier, SaltString},
    Argon2,
};
use base64::{engine::general_purpose::STANDARD as B64, Engine as _};
use rand::RngCore;
use rusqlite::params;
use serde::{Deserialize, Serialize};
use tauri::State;

use crate::db::DbState;
use crate::models::{
    AppSettings, Category, Installment, InvestmentAsset, RecurringExpense, Transaction,
};

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct LockStatus {
    pub enabled: bool,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct BackupPayload {
    version: u32,
    categories: Vec<Category>,
    transactions: Vec<Transaction>,
    recurring_expenses: Vec<RecurringExpense>,
    installments: Vec<Installment>,
    investment_assets: Vec<InvestmentAsset>,
    settings: AppSettings,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
struct EncryptedEnvelope {
    format: String, // "investlocker-ilock-v1"
    salt_b64: String,
    nonce_b64: String,
    ciphertext_b64: String,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct CsvImportResult {
    pub imported: usize,
    pub skipped: usize,
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: String,
    pub update_available: bool,
    pub release_url: String,
    pub download_url: Option<String>,
    pub asset_name: Option<String>,
    pub notes: Option<String>,
}

#[derive(Debug, Deserialize)]
struct GithubReleaseAsset {
    name: String,
    browser_download_url: String,
}

#[derive(Debug, Deserialize)]
struct GithubReleaseApi {
    tag_name: String,
    html_url: String,
    body: Option<String>,
    #[serde(default)]
    assets: Vec<GithubReleaseAsset>,
}

fn parse_semver_tuple(v: &str) -> (u32, u32, u32) {
    let clean = v.trim().trim_start_matches('v').trim_start_matches('V');
    let parts: Vec<u32> = clean
        .split('.')
        .map(|p| p.split('-').next().unwrap_or("0").parse::<u32>().unwrap_or(0))
        .collect();
    (
        *parts.first().unwrap_or(&0),
        *parts.get(1).unwrap_or(&0),
        *parts.get(2).unwrap_or(&0),
    )
}

#[tauri::command]
pub async fn check_for_updates() -> Result<UpdateCheckResult, String> {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(10))
        .user_agent("InvestLocker-Updater/0.1")
        .build()
        .map_err(|e| e.to_string())?;

    let url = "https://api.github.com/repos/BugLocker2077/InvestLocker/releases/latest";
    let resp = client
        .get(url)
        .header("Accept", "application/vnd.github+json")
        .send()
        .await
        .map_err(|e| format!("Sem conexão com o GitHub: {}", e))?;

    if resp.status().as_u16() == 404 {
        return Ok(UpdateCheckResult {
            current_version: current.clone(),
            latest_version: current,
            update_available: false,
            release_url: "https://github.com/BugLocker2077/InvestLocker/releases".to_string(),
            download_url: None,
            asset_name: None,
            notes: Some("Nenhum release publicado ainda no GitHub.".to_string()),
        });
    }

    if !resp.status().is_success() {
        return Err(format!("GitHub retornou HTTP {}", resp.status().as_u16()));
    }

    let rel: GithubReleaseApi = resp.json().await.map_err(|e| e.to_string())?;
    let latest_clean = rel
        .tag_name
        .trim()
        .trim_start_matches('v')
        .trim_start_matches('V')
        .to_string();
    let update_available = parse_semver_tuple(&latest_clean) > parse_semver_tuple(&current);

    let preferred_asset = rel
        .assets
        .iter()
        .find(|a| {
            let lower = a.name.to_lowercase();
            lower.ends_with("setup.exe") || lower.ends_with(".exe")
        })
        .or_else(|| {
            rel.assets
                .iter()
                .find(|a| a.name.to_lowercase().ends_with(".msi"))
        });

    Ok(UpdateCheckResult {
        current_version: current,
        latest_version: latest_clean,
        update_available,
        release_url: rel.html_url,
        download_url: preferred_asset.map(|a| a.browser_download_url.clone()),
        asset_name: preferred_asset.map(|a| a.name.clone()),
        notes: rel.body,
    })
}

#[tauri::command]
pub fn open_external_url(url: String) -> Result<(), String> {
    let trimmed = url.trim();
    if !(trimmed.starts_with("https://")
        || trimmed.starts_with("http://")
        || trimmed.starts_with("mailto:"))
    {
        return Err("URL externa inválida.".to_string());
    }

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        std::process::Command::new("cmd")
            .args(["/C", "start", "", trimmed])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Falha ao abrir navegador: {}", e))?;
    }

    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Falha ao abrir navegador: {}", e))?;
    }

    #[cfg(target_os = "linux")]
    {
        std::process::Command::new("xdg-open")
            .arg(trimmed)
            .spawn()
            .map_err(|e| format!("Falha ao abrir navegador: {}", e))?;
    }

    Ok(())
}

#[tauri::command]
pub async fn download_and_install_update(
    app: tauri::AppHandle,
    download_url: String,
    asset_name: Option<String>,
) -> Result<String, String> {
    let trimmed = download_url.trim();
    let allowed = trimmed.starts_with("https://github.com/BugLocker2077/InvestLocker/")
        || trimmed.starts_with("https://objects.githubusercontent.com/")
        || trimmed.starts_with("https://release-assets.githubusercontent.com/");
    if !allowed {
        return Err("URL de download não pertence ao repositório oficial InvestLocker.".to_string());
    }

    let client = reqwest::Client::builder()
        .timeout(std::time::Duration::from_secs(180))
        .user_agent("InvestLocker-Updater/0.1")
        .build()
        .map_err(|e| e.to_string())?;

    let resp = client
        .get(trimmed)
        .send()
        .await
        .map_err(|e| format!("Erro ao baixar atualização: {}", e))?;

    if !resp.status().is_success() {
        return Err(format!(
            "Falha no download (HTTP {}). Tente abrir no GitHub.",
            resp.status().as_u16()
        ));
    }

    let bytes = resp
        .bytes()
        .await
        .map_err(|e| format!("Erro ao ler arquivo baixado: {}", e))?;

    if bytes.len() < 100_000 {
        return Err("Arquivo baixado parece incompleto. Tente novamente ou baixe pelo GitHub.".to_string());
    }

    let safe_name = asset_name
        .as_deref()
        .and_then(|n| std::path::Path::new(n).file_name())
        .and_then(|n| n.to_str())
        .filter(|n| {
            let l = n.to_lowercase();
            l.ends_with(".exe") || l.ends_with(".msi")
        })
        .unwrap_or("InvestLocker-update-setup.exe");

    let dest_path = std::env::temp_dir().join(safe_name);
    std::fs::write(&dest_path, &bytes)
        .map_err(|e| format!("Falha ao salvar instalador em temp: {}", e))?;

    #[cfg(target_os = "windows")]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        let path_str = dest_path.to_string_lossy().to_string();
        std::process::Command::new("cmd")
            .args(["/C", "start", "", &path_str])
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|e| format!("Falha ao iniciar o instalador: {}", e))?;
    }

    // Close InvestLocker shortly after launching the installer so files can be updated cleanly
    let app_handle = app.clone();
    std::thread::spawn(move || {
        std::thread::sleep(std::time::Duration::from_millis(700));
        app_handle.exit(0);
    });

    Ok(format!("Instalador {} iniciado.", safe_name))
}

#[tauri::command]
pub fn get_lock_status(state: State<DbState>) -> Result<LockStatus, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let hash: Result<String, _> = conn.query_row(
        "SELECT value FROM app_settings WHERE key = 'lock_hash'",
        [],
        |row| row.get(0),
    );
    Ok(LockStatus {
        enabled: hash.map(|h| !h.trim().is_empty()).unwrap_or(false),
    })
}

fn generate_recovery_key() -> String {
    // Unambiguous alphabet (no 0/O/1/I/L)
    const ALPHABET: &[u8] = b"23456789ABCDEFGHJKMNPQRSTUVWXYZ";
    let mut bytes = [0u8; 16];
    rand::rngs::OsRng.fill_bytes(&mut bytes);
    let chars: Vec<char> = bytes
        .iter()
        .map(|b| ALPHABET[(*b as usize) % ALPHABET.len()] as char)
        .collect();
    format!(
        "ILOCK-{}-{}-{}-{}",
        chars[0..4].iter().collect::<String>(),
        chars[4..8].iter().collect::<String>(),
        chars[8..12].iter().collect::<String>(),
        chars[12..16].iter().collect::<String>(),
    )
}

fn hash_secret_argon2(secret: &str) -> Result<String, String> {
    let mut salt_bytes = [0u8; 16];
    rand::rngs::OsRng.fill_bytes(&mut salt_bytes);
    let salt = SaltString::encode_b64(&salt_bytes).map_err(|e| e.to_string())?;
    Argon2::default()
        .hash_password(secret.as_bytes(), &salt)
        .map(|h| h.to_string())
        .map_err(|e| e.to_string())
}

#[derive(Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RecoveryKeyResponse {
    pub recovery_key: String,
}

#[tauri::command]
pub fn set_app_lock(state: State<DbState>, secret: String) -> Result<RecoveryKeyResponse, String> {
    let trimmed = secret.trim();
    if trimmed.len() < 4 {
        return Err("O PIN ou senha precisa ter pelo menos 4 caracteres.".to_string());
    }
    let lock_hash = hash_secret_argon2(trimmed)?;
    let recovery_key = generate_recovery_key();
    let recovery_hash = hash_secret_argon2(&recovery_key)?;

    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES ('lock_hash', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![lock_hash],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES ('recovery_hash', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![recovery_hash],
    )
    .map_err(|e| e.to_string())?;

    Ok(RecoveryKeyResponse { recovery_key })
}

#[tauri::command]
pub fn verify_app_lock(state: State<DbState>, secret: String) -> Result<bool, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let stored: String = conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'lock_hash'",
            [],
            |row| row.get(0),
        )
        .map_err(|_| "Bloqueio não configurado.".to_string())?;

    let parsed = PasswordHash::new(&stored).map_err(|e| e.to_string())?;
    Ok(Argon2::default()
        .verify_password(secret.trim().as_bytes(), &parsed)
        .is_ok())
}

#[tauri::command]
pub fn remove_app_lock(state: State<DbState>, current_secret: String) -> Result<(), String> {
    let ok = verify_app_lock(state.clone(), current_secret)?;
    if !ok {
        return Err("PIN/senha atual incorreto.".to_string());
    }
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "DELETE FROM app_settings WHERE key IN ('lock_hash', 'recovery_hash')",
        [],
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn regenerate_recovery_key(
    state: State<DbState>,
    current_secret: String,
) -> Result<RecoveryKeyResponse, String> {
    let ok = verify_app_lock(state.clone(), current_secret)?;
    if !ok {
        return Err("PIN/senha atual incorreto.".to_string());
    }
    let recovery_key = generate_recovery_key();
    let recovery_hash = hash_secret_argon2(&recovery_key)?;
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES ('recovery_hash', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![recovery_hash],
    )
    .map_err(|e| e.to_string())?;
    Ok(RecoveryKeyResponse { recovery_key })
}

#[tauri::command]
pub fn recover_with_key(
    state: State<DbState>,
    recovery_key: String,
    new_secret: String,
) -> Result<RecoveryKeyResponse, String> {
    let normalized_key = recovery_key.trim().to_uppercase();
    let trimmed_secret = new_secret.trim();
    if trimmed_secret.len() < 4 {
        return Err("O novo PIN/senha precisa ter pelo menos 4 caracteres.".to_string());
    }

    let stored_recovery: String = {
        let conn = state.0.lock().map_err(|e| e.to_string())?;
        conn.query_row(
            "SELECT value FROM app_settings WHERE key = 'recovery_hash'",
            [],
            |row| row.get(0),
        )
        .map_err(|_| "Chave de recuperação não configurada para este cofre.".to_string())?
    };

    let parsed = PasswordHash::new(&stored_recovery).map_err(|e| e.to_string())?;
    let valid = Argon2::default()
        .verify_password(normalized_key.as_bytes(), &parsed)
        .is_ok();
    if !valid {
        return Err("Chave de recuperação inválida.".to_string());
    }

    // Rotate both lock password and recovery key (single-use recovery key)
    let new_lock_hash = hash_secret_argon2(trimmed_secret)?;
    let next_recovery_key = generate_recovery_key();
    let next_recovery_hash = hash_secret_argon2(&next_recovery_key)?;

    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES ('lock_hash', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![new_lock_hash],
    )
    .map_err(|e| e.to_string())?;
    conn.execute(
        "INSERT INTO app_settings (key, value) VALUES ('recovery_hash', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![next_recovery_hash],
    )
    .map_err(|e| e.to_string())?;

    Ok(RecoveryKeyResponse {
        recovery_key: next_recovery_key,
    })
}

#[tauri::command]
pub fn emergency_reset_vault(state: State<DbState>, confirmation: String) -> Result<(), String> {
    if confirmation.trim().to_uppercase() != "RESETAR" {
        return Err("Digite RESETAR exatamente para confirmar o reset de emergência.".to_string());
    }
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    conn.execute_batch(
        "
        DELETE FROM transactions;
        DELETE FROM recurring_expenses;
        DELETE FROM installments;
        DELETE FROM investment_assets;
        DELETE FROM app_settings WHERE key IN ('lock_hash', 'recovery_hash');
        ",
    )
    .map_err(|e| e.to_string())?;
    Ok(())
}

fn collect_backup_payload(conn: &rusqlite::Connection) -> Result<BackupPayload, String> {
    let mut cat_stmt = conn
        .prepare("SELECT id, name, kind, color FROM categories ORDER BY id")
        .map_err(|e| e.to_string())?;
    let categories = cat_stmt
        .query_map([], |row| {
            Ok(Category {
                id: row.get(0)?,
                name: row.get(1)?,
                kind: row.get(2)?,
                color: row.get(3)?,
            })
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let mut tx_stmt = conn
        .prepare("SELECT id, date, kind, category, description, amount_cents, payment_method FROM transactions ORDER BY id")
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
        .prepare("SELECT id, COALESCE(kind, 'expense'), description, category, amount_cents, start_month, end_month FROM recurring_expenses ORDER BY id")
        .map_err(|e| e.to_string())?;
    let recurring_expenses = rec_stmt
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
        .prepare("SELECT id, description, category, total_cents, installments_count, start_year, start_month FROM installments ORDER BY id")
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

    let mut inv_stmt = conn
        .prepare("SELECT id, portfolio, name, ticker, status, target_pct, current_price_cents, average_price_cents, ceiling_price_cents, quantity, currency, updated_at FROM investment_assets ORDER BY id")
        .map_err(|e| e.to_string())?;
    let investment_assets = inv_stmt
        .query_map([], |row| {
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
        })
        .map_err(|e| e.to_string())?
        .collect::<Result<Vec<_>, _>>()
        .map_err(|e| e.to_string())?;

    let settings = conn
        .query_row(
            "SELECT value FROM app_settings WHERE key = 'app_settings'",
            [],
            |row| row.get::<_, String>(0),
        )
        .ok()
        .and_then(|j| serde_json::from_str::<AppSettings>(&j).ok())
        .unwrap_or_default();

    Ok(BackupPayload {
        version: 1,
        categories,
        transactions,
        recurring_expenses,
        installments,
        investment_assets,
        settings,
    })
}

#[tauri::command]
pub fn export_encrypted_backup(
    state: State<DbState>,
    passphrase: String,
) -> Result<String, String> {
    if passphrase.trim().len() < 4 {
        return Err("Use uma senha de pelo menos 4 caracteres para proteger o backup.".to_string());
    }

    let payload = {
        let conn = state.0.lock().map_err(|e| e.to_string())?;
        collect_backup_payload(&conn)?
    };
    let plaintext = serde_json::to_vec(&payload).map_err(|e| e.to_string())?;

    let mut salt = [0u8; 16];
    let mut nonce_bytes = [0u8; 12];
    rand::rngs::OsRng.fill_bytes(&mut salt);
    rand::rngs::OsRng.fill_bytes(&mut nonce_bytes);

    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(passphrase.trim().as_bytes(), &salt, &mut key)
        .map_err(|e| e.to_string())?;

    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|e| e.to_string())?;
    let nonce = Nonce::from_slice(&nonce_bytes);
    let ciphertext = cipher
        .encrypt(nonce, plaintext.as_ref())
        .map_err(|_| "Falha ao criptografar backup.".to_string())?;

    let envelope = EncryptedEnvelope {
        format: "investlocker-ilock-v1".to_string(),
        salt_b64: B64.encode(salt),
        nonce_b64: B64.encode(nonce_bytes),
        ciphertext_b64: B64.encode(ciphertext),
    };

    serde_json::to_string_pretty(&envelope).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn import_encrypted_backup(
    state: State<DbState>,
    content: String,
    passphrase: String,
) -> Result<String, String> {
    let envelope: EncryptedEnvelope = serde_json::from_str(&content)
        .map_err(|_| "Arquivo .ilock inválido ou corrompido.".to_string())?;
    if envelope.format != "investlocker-ilock-v1" {
        return Err("Formato de backup .ilock não suportado.".to_string());
    }

    let salt = B64
        .decode(envelope.salt_b64)
        .map_err(|_| "Salt inválido no backup.".to_string())?;
    let nonce_bytes = B64
        .decode(envelope.nonce_b64)
        .map_err(|_| "Nonce inválido no backup.".to_string())?;
    let ciphertext = B64
        .decode(envelope.ciphertext_b64)
        .map_err(|_| "Conteúdo criptografado inválido.".to_string())?;

    let mut key = [0u8; 32];
    Argon2::default()
        .hash_password_into(passphrase.trim().as_bytes(), &salt, &mut key)
        .map_err(|e| e.to_string())?;

    let cipher = Aes256Gcm::new_from_slice(&key).map_err(|e| e.to_string())?;
    let nonce = Nonce::from_slice(&nonce_bytes);
    let plaintext = cipher
        .decrypt(nonce, ciphertext.as_ref())
        .map_err(|_| "Senha incorreta ou arquivo adulterado.".to_string())?;

    let payload: BackupPayload = serde_json::from_slice(&plaintext)
        .map_err(|_| "Falha ao ler dados restaurados.".to_string())?;

    let mut conn = state.0.lock().map_err(|e| e.to_string())?;
    let tx = conn.transaction().map_err(|e| e.to_string())?;

    tx.execute_batch(
        "
        DELETE FROM categories;
        DELETE FROM transactions;
        DELETE FROM recurring_expenses;
        DELETE FROM installments;
        DELETE FROM investment_assets;
        ",
    )
    .map_err(|e| e.to_string())?;

    for c in &payload.categories {
        tx.execute(
            "INSERT OR IGNORE INTO categories (name, kind, color) VALUES (?1, ?2, ?3)",
            params![c.name, c.kind, c.color],
        )
        .map_err(|e| e.to_string())?;
    }

    for t in &payload.transactions {
        tx.execute(
            "INSERT INTO transactions (date, kind, category, description, amount_cents, payment_method)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![t.date, t.kind, t.category, t.description, t.amount_cents, t.payment_method],
        )
        .map_err(|e| e.to_string())?;
    }

    for r in &payload.recurring_expenses {
        tx.execute(
            "INSERT INTO recurring_expenses (kind, description, category, amount_cents, start_month, end_month)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![r.kind, r.description, r.category, r.amount_cents, r.start_month, r.end_month],
        )
        .map_err(|e| e.to_string())?;
    }

    for i in &payload.installments {
        tx.execute(
            "INSERT INTO installments (description, category, total_cents, installments_count, start_year, start_month)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![i.description, i.category, i.total_cents, i.installments_count, i.start_year, i.start_month],
        )
        .map_err(|e| e.to_string())?;
    }

    for a in &payload.investment_assets {
        tx.execute(
            "INSERT INTO investment_assets (portfolio, name, ticker, status, target_pct, current_price_cents, average_price_cents, ceiling_price_cents, quantity, currency)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10)",
            params![
                a.portfolio,
                a.name,
                a.ticker,
                a.status,
                a.target_pct,
                a.current_price_cents,
                a.average_price_cents,
                a.ceiling_price_cents,
                a.quantity,
                a.currency,
            ],
        )
        .map_err(|e| e.to_string())?;
    }

    let settings_json = serde_json::to_string(&payload.settings).map_err(|e| e.to_string())?;
    tx.execute(
        "INSERT INTO app_settings (key, value) VALUES ('app_settings', ?1)
         ON CONFLICT(key) DO UPDATE SET value = excluded.value",
        params![settings_json],
    )
    .map_err(|e| e.to_string())?;

    tx.commit().map_err(|e| e.to_string())?;

    Ok(format!(
        "Restaurado: {} lançamentos, {} fixas, {} parcelamentos e {} ativos.",
        payload.transactions.len(),
        payload.recurring_expenses.len(),
        payload.installments.len(),
        payload.investment_assets.len()
    ))
}

#[tauri::command]
pub fn export_transactions_csv(state: State<DbState>) -> Result<String, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut stmt = conn
        .prepare("SELECT date, kind, category, description, amount_cents, payment_method FROM transactions ORDER BY date DESC, id DESC")
        .map_err(|e| e.to_string())?;

    let mut out = String::from("\u{FEFF}Data;Tipo;Categoria;Descrição;Valor (R$);Forma de Pagamento\n");
    let rows = stmt
        .query_map([], |row| {
            Ok((
                row.get::<_, String>(0)?,
                row.get::<_, String>(1)?,
                row.get::<_, String>(2)?,
                row.get::<_, String>(3)?,
                row.get::<_, i64>(4)?,
                row.get::<_, Option<String>>(5)?,
            ))
        })
        .map_err(|e| e.to_string())?;

    for row in rows {
        let (date, kind, cat, desc, cents, method) = row.map_err(|e| e.to_string())?;
        let tipo = if kind == "income" { "Receita" } else { "Despesa" };
        let val = format!("{:.2}", (cents as f64) / 100.0).replace('.', ",");
        let clean_desc = desc.replace(';', ",");
        let clean_cat = cat.replace(';', ",");
        let clean_method = method.unwrap_or_default().replace(';', ",");
        out.push_str(&format!(
            "{};{};{};{};{};{}\n",
            date, tipo, clean_cat, clean_desc, val, clean_method
        ));
    }

    Ok(out)
}

fn parse_flexible_amount_cents(raw: &str) -> Option<i64> {
    let s = raw.trim().replace("R$", "").replace(' ', "");
    if s.is_empty() {
        return None;
    }
    let normalized = if s.contains(',') && s.contains('.') {
        // e.g. 1.234,56
        s.replace('.', "").replace(',', ".")
    } else if s.contains(',') {
        // e.g. 123,45
        s.replace(',', ".")
    } else {
        s
    };
    let val = normalized.parse::<f64>().ok()?;
    if val <= 0.0 {
        return None;
    }
    Some((val * 100.0).round() as i64)
}

fn normalize_date(raw: &str) -> Option<String> {
    let s = raw.trim();
    if s.len() == 10 && s.chars().nth(4) == Some('-') && s.chars().nth(7) == Some('-') {
        return Some(s.to_string());
    }
    // DD/MM/YYYY
    let parts: Vec<&str> = s.split('/').collect();
    if parts.len() == 3 && parts[2].len() == 4 {
        let d = parts[0].parse::<u32>().ok()?;
        let m = parts[1].parse::<u32>().ok()?;
        let y = parts[2].parse::<u32>().ok()?;
        if (1..=31).contains(&d) && (1..=12).contains(&m) {
            return Some(format!("{:04}-{:02}-{:02}", y, m, d));
        }
    }
    None
}

#[tauri::command]
pub fn import_transactions_csv(
    state: State<DbState>,
    csv_content: String,
    default_kind: String, // "expense" | "income"
) -> Result<CsvImportResult, String> {
    let conn = state.0.lock().map_err(|e| e.to_string())?;
    let mut imported = 0usize;
    let mut skipped = 0usize;

    for raw_line in csv_content.lines() {
        let line = raw_line.trim().trim_start_matches('\u{FEFF}');
        if line.is_empty() {
            continue;
        }
        let sep = if line.contains(';') { ';' } else { ',' };
        let cols: Vec<&str> = line.split(sep).map(|c| c.trim().trim_matches('"')).collect();
        if cols.len() < 4 {
            continue;
        }

        // Skip header rows
        if cols[0].eq_ignore_ascii_case("data") {
            continue;
        }

        let Some(date) = normalize_date(cols[0]) else {
            skipped += 1;
            continue;
        };

        // Supports:
        // 1) Spreadsheet format: Data, Mês/Ano, Categoria, Descrição, Valor, [Forma de Pagamento]
        // 2) Export format: Data;Tipo;Categoria;Descrição;Valor;Forma de Pagamento
        // 3) Simple format: Data, Categoria, Descrição, Valor
        let (kind, category, description, amount_opt, payment) =
            if cols.len() >= 5 && (cols[1].eq_ignore_ascii_case("receita") || cols[1].eq_ignore_ascii_case("despesa")) {
                let k = if cols[1].eq_ignore_ascii_case("receita") {
                    "income".to_string()
                } else {
                    "expense".to_string()
                };
                (
                    k,
                    cols[2].to_string(),
                    cols[3].to_string(),
                    parse_flexible_amount_cents(cols[4]),
                    cols.get(5).map(|s| s.to_string()).filter(|s| !s.is_empty()),
                )
            } else if cols.len() >= 5 && cols[1].contains('/') && cols[1].len() <= 7 {
                // Spreadsheet: Data, MM/YYYY, Categoria, Descrição, Valor, [Forma de Pagamento]
                (
                    default_kind.clone(),
                    cols[2].to_string(),
                    cols[3].to_string(),
                    parse_flexible_amount_cents(cols[4]),
                    cols.get(5).map(|s| s.to_string()).filter(|s| !s.is_empty()),
                )
            } else {
                (
                    default_kind.clone(),
                    cols[1].to_string(),
                    cols[2].to_string(),
                    parse_flexible_amount_cents(cols[3]),
                    cols.get(4).map(|s| s.to_string()).filter(|s| !s.is_empty()),
                )
            };

        let Some(amount_cents) = amount_opt else {
            skipped += 1;
            continue;
        };

        if description.is_empty() {
            skipped += 1;
            continue;
        }

        let cat = if category.is_empty() {
            "Outros".to_string()
        } else {
            category
        };

        conn.execute(
            "INSERT INTO transactions (date, kind, category, description, amount_cents, payment_method)
             VALUES (?1, ?2, ?3, ?4, ?5, ?6)",
            params![date, kind, cat, description, amount_cents, payment],
        )
        .map_err(|e| e.to_string())?;
        imported += 1;
    }

    Ok(CsvImportResult { imported, skipped })
}
