use std::fmt::{self, Display};
use std::path::{Path, PathBuf};
use std::ptr;

use windows::Win32::Foundation::{ERROR_FILE_NOT_FOUND, WIN32_ERROR};
use windows::Win32::System::Registry::{
    HKEY_CURRENT_USER, REG_DWORD, REG_SZ, RRF_RT_REG_SZ, RegDeleteKeyW, RegGetValueW,
    RegSetKeyValueW,
};
use windows::core::HSTRING;

use crate::program_files::{MICA, REMOVER};

const PROGRAM_FOLDER: &str = "InstallLocation";
const LONGEST_PATH: usize = 32_768;

pub enum Value {
    Text(String),
    Number(u32),
}

impl Display for Value {
    fn fmt(&self, formatter: &mut fmt::Formatter) -> fmt::Result {
        match self {
            Self::Text(text) => write!(formatter, "text {text}"),
            Self::Number(number) => write!(formatter, "number {number}"),
        }
    }
}

pub fn describe(
    program_folder: &Path,
    version: &str,
    size_bytes: u64,
) -> Vec<(&'static str, Value)> {
    let find = |name| program_folder.join(name).display().to_string();
    let size_kb = u32::try_from(size_bytes / 1024).unwrap_or(u32::MAX);
    vec![
        ("DisplayName", Value::Text("Mica".to_owned())),
        ("DisplayVersion", Value::Text(version.to_owned())),
        ("DisplayIcon", Value::Text(find(MICA))),
        ("Publisher", Value::Text("Mica".to_owned())),
        (
            PROGRAM_FOLDER,
            Value::Text(program_folder.display().to_string()),
        ),
        (
            "UninstallString",
            Value::Text(format!("\"{}\"", find(REMOVER))),
        ),
        (
            "QuietUninstallString",
            Value::Text(format!("\"{}\" --quiet", find(REMOVER))),
        ),
        ("EstimatedSize", Value::Number(size_kb)),
        ("NoModify", Value::Number(1)),
        ("NoRepair", Value::Number(1)),
    ]
}

pub fn write(key: &str, values: &[(&str, Value)]) -> Result<(), String> {
    if key.is_empty() {
        return Ok(());
    }
    for (name, value) in values {
        write_value(key, name, value)
            .ok()
            .map_err(|error| format!("Windows did not add Mica to its list of apps: {error}"))?;
    }
    Ok(())
}

pub fn delete(key: &str) -> Result<(), String> {
    if key.is_empty() {
        return Ok(());
    }
    match unsafe { RegDeleteKeyW(HKEY_CURRENT_USER, &HSTRING::from(key)) } {
        ERROR_FILE_NOT_FOUND => Ok(()),
        result => result
            .ok()
            .map_err(|error| format!("Windows kept Mica in its list of apps: {error}")),
    }
}

pub fn find_program_folder(key: &str) -> Option<PathBuf> {
    if key.is_empty() {
        return None;
    }
    let mut text = vec![0_u16; LONGEST_PATH];
    let mut size = u32::try_from(size_of_val(text.as_slice())).ok()?;
    let result = unsafe {
        RegGetValueW(
            HKEY_CURRENT_USER,
            &HSTRING::from(key),
            &HSTRING::from(PROGRAM_FOLDER),
            RRF_RT_REG_SZ,
            None,
            Some(text.as_mut_ptr().cast()),
            Some(&mut size),
        )
    };
    let length = (size as usize / size_of::<u16>()).checked_sub(1)?;
    (result.is_ok() && length > 0)
        .then(|| PathBuf::from(HSTRING::from_wide(&text[..length]).to_os_string()))
}

fn write_value(key: &str, name: &str, value: &Value) -> WIN32_ERROR {
    let (kind, bytes) = match value {
        Value::Text(text) => {
            let wide = text.encode_utf16().chain([0]);
            (REG_SZ, wide.flat_map(u16::to_le_bytes).collect())
        }
        Value::Number(number) => (REG_DWORD, number.to_le_bytes().to_vec()),
    };
    unsafe {
        RegSetKeyValueW(
            HKEY_CURRENT_USER,
            &HSTRING::from(key),
            &HSTRING::from(name),
            kind.0,
            Some(ptr::from_ref(bytes.as_slice()).cast()),
            u32::try_from(bytes.len()).expect("a value in the list of apps is short"),
        )
    }
}
