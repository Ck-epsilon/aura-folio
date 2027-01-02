//! The main view's update entry.
//!
//! The official Host page gets one narrowly scoped, read-only status command
//! and one command that opens Folio's own update window. Both are limited to
//! the `main` window and are granted only to the loopback Host origin. The
//! page never receives download or install authority: those remain in the
//! dedicated update window and still require the existing explicit
//! confirmations. The injected script only paints the entry; update notes are
//! rendered as text, never as markup.

use std::sync::Arc;

use tauri::{AppHandle, State, WebviewWindow};

use crate::launcher::Launcher;
use crate::update_badge::{UpdateBadge, UpdateEntryStatus};

const CSS: &str = include_str!("update_entry/entry.css");
const JS: &str = include_str!("update_entry/entry.js");

pub(crate) fn initialization_script() -> String {
    let css = serde_json::to_string(CSS).expect("update entry CSS is valid JSON");
    JS.replace("__FOLIO_UPDATE_ENTRY_CSS__", &css)
}

fn require_main_window(window: &WebviewWindow) -> Result<(), String> {
    if window.label() != "main" {
        return Err("更新入口仅对 Folio 主窗口开放".into());
    }
    Ok(())
}

/// Read-only status for the main-view entry. It exposes only a newer version
/// and the already-sanitized public release notes from the last successful
/// signed-feed check. It never starts a network request.
#[tauri::command]
pub(crate) fn update_entry_status(
    window: WebviewWindow,
    badge: State<'_, UpdateBadge>,
) -> Result<UpdateEntryStatus, String> {
    require_main_window(&window)?;
    Ok(badge.entry_status())
}

/// The click is still a user-initiated check. This only opens the existing
/// updater flow, which re-reads the signed feed and keeps download and install
/// behind their own confirmations. It never writes DSH or Folio data itself.
#[tauri::command]
pub(crate) fn update_entry_open(
    window: WebviewWindow,
    app: AppHandle,
    launcher: State<'_, Arc<Launcher>>,
) -> Result<(), String> {
    require_main_window(&window)?;
    crate::updater::check_for_updates(app, launcher.inner().clone())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn injected_entry_has_status_and_open_but_no_download_or_install_command() {
        let script = initialization_script();
        assert!(!script.contains("__FOLIO_UPDATE_ENTRY_CSS__"));
        assert!(script.contains("update_entry_status"));
        assert!(script.contains("update_entry_open"));
        assert!(!script.contains("updater_action"));
        assert!(!script.contains("updater_state"));
        assert!(script.contains("attachShadow"));
        assert!(script.contains("textContent"));
        assert!(!script.contains("innerHTML"));
    }

    #[test]
    fn status_exposes_only_available_version_and_bounded_release_notes() {
        let directory = tempfile::tempdir().unwrap();
        let badge = UpdateBadge::load(directory.path(), "0.3.10", true);
        assert_eq!(
            badge.entry_status(),
            UpdateEntryStatus {
                available: false,
                version: None,
                notes: None,
            }
        );
        assert!(badge.remember("0.3.11", "<b>修复</b> 更新入口"));
        let status = badge.entry_status();
        assert!(status.available);
        assert_eq!(status.version.as_deref(), Some("0.3.11"));
        assert_eq!(status.notes.as_deref(), Some("修复 更新入口"));
        assert!(badge.remember("0.3.11", &"x".repeat(800)));
        let status = badge.entry_status();
        assert_eq!(status.notes.as_ref().map(String::len), Some(600));
    }
}
