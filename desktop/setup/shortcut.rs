use std::fs;
use std::path::Path;

use windows::Win32::System::Com::{
    CLSCTX_INPROC_SERVER, COINIT_APARTMENTTHREADED, CoCreateInstance, CoInitializeEx, IPersistFile,
};
use windows::Win32::UI::Shell::{IShellLinkW, ShellLink};
use windows::core::{Error, HSTRING, Interface, w};

use crate::program_files::{accept_missing, describe_problem};

pub fn create(shortcut: &Path, program: &Path) -> Result<(), String> {
    fs::create_dir_all(shortcut.parent().unwrap_or(shortcut))
        .map_err(|error| describe_problem("write", shortcut, &error))?;
    save_link(shortcut, program).map_err(|error| describe_problem("write", shortcut, &error))
}

pub fn delete(shortcut: &Path) -> Result<(), String> {
    accept_missing(fs::remove_file(shortcut))
        .map_err(|error| describe_problem("delete", shortcut, &error))
}

fn save_link(shortcut: &Path, program: &Path) -> Result<(), Error> {
    unsafe {
        CoInitializeEx(None, COINIT_APARTMENTTHREADED).ok()?;
        let link: IShellLinkW = CoCreateInstance(&ShellLink, None, CLSCTX_INPROC_SERVER)?;
        link.SetPath(&HSTRING::from(program))?;
        link.SetWorkingDirectory(&HSTRING::from(program.parent().unwrap_or(program)))?;
        link.SetDescription(w!("AI agents that work as a small company"))?;
        link.cast::<IPersistFile>()?
            .Save(&HSTRING::from(shortcut), true)
    }
}
