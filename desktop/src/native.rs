use std::ptr::{null, null_mut};

use tauri::{Url, WebviewWindow};
use windows_sys::Win32::UI::Shell::ShellExecuteW;
use windows_sys::Win32::UI::WindowsAndMessaging::{
    IDYES, MB_DEFBUTTON2, MB_ICONERROR, MB_ICONQUESTION, MB_SETFOREGROUND, MB_YESNO,
    MESSAGEBOX_RESULT, MESSAGEBOX_STYLE, MessageBoxW, SW_SHOWNORMAL,
};

const LARGEST_SHELL_ERROR: isize = 32;

pub fn ask(window: &WebviewWindow, question: &str) -> bool {
    let style = MB_YESNO | MB_ICONQUESTION | MB_DEFBUTTON2;
    show_message(Some(window), question, style) == IDYES
}

pub fn show_problem(window: Option<&WebviewWindow>, problem: &str) {
    show_message(window, problem, MB_ICONERROR);
}

pub fn open_in_browser(address: &Url) -> Result<(), String> {
    if !matches!(address.scheme(), "http" | "https") {
        return Err(format!("Mica opens only web pages, not {address}"));
    }
    let file = to_wide(address.as_str());
    let result = unsafe {
        ShellExecuteW(
            null_mut(),
            null(),
            file.as_ptr(),
            null(),
            null(),
            SW_SHOWNORMAL,
        )
    };
    if result as isize > LARGEST_SHELL_ERROR {
        Ok(())
    } else {
        Err(format!("Windows could not open {address} in your browser."))
    }
}

fn show_message(
    window: Option<&WebviewWindow>,
    text: &str,
    style: MESSAGEBOX_STYLE,
) -> MESSAGEBOX_RESULT {
    let owner = window
        .and_then(|window| window.hwnd().ok())
        .map_or(null_mut(), |handle| handle.0);
    let text = to_wide(text);
    let title = to_wide("Mica");
    unsafe {
        MessageBoxW(
            owner,
            text.as_ptr(),
            title.as_ptr(),
            style | MB_SETFOREGROUND,
        )
    }
}

fn to_wide(text: &str) -> Vec<u16> {
    text.encode_utf16().chain([0]).collect()
}
