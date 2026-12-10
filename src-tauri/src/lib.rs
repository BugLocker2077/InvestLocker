mod commands;
mod db;
mod importers;
mod investments;
mod models;
mod security_backup;

use std::sync::Mutex;
use tauri::Manager;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .setup(|app| {
            let app_dir = app
                .path()
                .app_data_dir()
                .expect("Falha ao resolver diretório de dados do app");
            let db_path = app_dir.join("investlocker.db");
            let conn = db::init_database(&db_path)
                .expect("Falha ao inicializar banco SQLite do InvestLocker");
            app.manage(db::DbState(Mutex::new(conn)));
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::get_categories,
            commands::add_category,
            commands::delete_category,
            commands::list_transactions,
            commands::create_transaction,
            commands::update_transaction,
            commands::delete_transaction,
            commands::list_recurring_expenses,
            commands::create_recurring_expense,
            commands::update_recurring_expense,
            commands::delete_recurring_expense,
            commands::list_installments,
            commands::create_installment,
            commands::update_installment,
            commands::delete_installment,
            commands::get_monthly_summary,
            commands::get_monthly_history,
            commands::get_installment_relief_timeline,
            commands::get_settings,
            commands::save_settings,
            commands::load_demo_data,
            commands::clear_all_data,
            commands::list_goals,
            commands::create_goal,
            commands::update_goal,
            commands::delete_goal,
            investments::list_investment_assets,
            investments::create_investment_asset,
            investments::update_investment_asset,
            investments::delete_investment_asset,
            investments::list_market_indicators,
            investments::refresh_market_data,
            investments::lookup_ticker,
            investments::list_dividend_events,
            investments::create_dividend_event,
            investments::delete_dividend_event,
            security_backup::get_lock_status,
            security_backup::set_app_lock,
            security_backup::verify_app_lock,
            security_backup::remove_app_lock,
            security_backup::regenerate_recovery_key,
            security_backup::recover_with_key,
            security_backup::emergency_reset_vault,
            security_backup::export_encrypted_backup,
            security_backup::import_encrypted_backup,
            security_backup::export_transactions_csv,
            security_backup::import_transactions_csv,
            security_backup::check_for_updates,
            security_backup::open_external_url,
            security_backup::download_and_install_update,
            importers::import_ofx_statement,
            importers::import_b3_positions_csv,
            importers::preview_b3_positions_csv,
            importers::preview_b3_positions_xlsx,
            importers::commit_b3_positions_import,
            importers::import_b3_dividends_csv,
            importers::import_b3_dividends_xlsx,
        ])
        .run(tauri::generate_context!())
        .expect("Erro ao executar InvestLocker");
}
