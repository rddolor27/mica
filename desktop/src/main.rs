#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod native;
mod server;

use std::sync::Arc;
use std::sync::atomic::{AtomicBool, Ordering};
use std::thread;

use server::ServerNews;
use tauri::webview::{NewWindowResponse, PageLoadEvent};
use tauri::{
    AppHandle, Manager, Url, WebviewUrl, WebviewWindow, WebviewWindowBuilder, WindowEvent,
};
use tauri_plugin_window_state::StateFlags;

const WINDOW: &str = "main";
const CLOSE_QUESTION: &str = "The agents are still working. If you close Mica now, they stop. \
    Their work is saved, and you can continue it after the next start.\n\nClose Mica?";

fn main() {
    let remembered = StateFlags::SIZE | StateFlags::POSITION | StateFlags::MAXIMIZED;
    let run = tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _, _| {
            bring_to_front(app)
        }))
        .plugin(
            tauri_plugin_window_state::Builder::new()
                .with_state_flags(remembered)
                .build(),
        )
        .setup(|app| {
            let app = app.handle().clone();
            thread::spawn(move || run_server(&app));
            Ok(())
        })
        .run(tauri::generate_context!());
    if let Err(error) = run {
        native::show_problem(None, &format!("Mica could not start: {error}"));
    }
}

fn run_server(app: &AppHandle) {
    let is_team_working = Arc::new(AtomicBool::new(false));
    let problem = server::run_until_stopped(|news| match news {
        ServerNews::Ready(address) => {
            if let Err(error) = open_window(app, address, Arc::clone(&is_team_working)) {
                stop_with_problem(app, &format!("Mica could not open its window: {error}"));
            }
        }
        ServerNews::Working => is_team_working.store(true, Ordering::Relaxed),
        ServerNews::Resting => is_team_working.store(false, Ordering::Relaxed),
    });
    stop_with_problem(app, &problem);
}

fn open_window(
    app: &AppHandle,
    address: Url,
    is_team_working: Arc<AtomicBool>,
) -> tauri::Result<()> {
    let mut settings = app.config().app.windows[0].clone();
    settings.url = WebviewUrl::External(address.clone());
    let (navigating_app, linking_app) = (app.clone(), app.clone());
    let window = WebviewWindowBuilder::from_config(app, &settings)?
        .on_navigation(move |target| {
            let stays_in_mica = target.origin() == address.origin();
            if !stays_in_mica {
                open_in_browser(&navigating_app, target);
            }
            stays_in_mica
        })
        .on_new_window(move |target, _| {
            open_in_browser(&linking_app, &target);
            NewWindowResponse::Deny
        })
        .on_document_title_changed(|window, title| {
            tell_failure(window.app_handle(), window.set_title(&title));
        })
        .on_page_load(|window, page| {
            if page.event() == PageLoadEvent::Finished {
                tell_failure(window.app_handle(), window.show());
            }
        })
        .build()?;

    let closing_window = window.clone();
    window.on_window_event(move |event| {
        if let WindowEvent::CloseRequested { api, .. } = event
            && is_team_working.load(Ordering::Relaxed)
        {
            api.prevent_close();
            let window = closing_window.clone();
            thread::spawn(move || close_after_yes(&window));
        }
    });
    Ok(())
}

fn close_after_yes(window: &WebviewWindow) {
    if native::ask(window, CLOSE_QUESTION) {
        tell_failure(window.app_handle(), window.destroy());
    }
}

fn bring_to_front(app: &AppHandle) {
    if let Some(window) = app.get_webview_window(WINDOW) {
        tell_failure(app, window.unminimize().and_then(|()| window.set_focus()));
    }
}

fn open_in_browser(app: &AppHandle, address: &Url) {
    tell_failure(app, native::open_in_browser(address));
}

fn tell_failure(app: &AppHandle, action: Result<(), impl ToString>) {
    if let Err(error) = action {
        let app = app.clone();
        let problem = error.to_string();
        thread::spawn(move || show_problem(&app, &problem));
    }
}

fn stop_with_problem(app: &AppHandle, problem: &str) {
    show_problem(app, problem);
    app.exit(1);
}

fn show_problem(app: &AppHandle, problem: &str) {
    native::show_problem(app.get_webview_window(WINDOW).as_ref(), problem);
}
