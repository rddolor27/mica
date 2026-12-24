use std::env;
use std::path::PathBuf;

use crate::apps_entry;
use crate::options::Options;

const APPS_KEY: &str = r"Software\Microsoft\Windows\CurrentVersion\Uninstall\Mica";
const SHORTCUT: &str = r"Microsoft\Windows\Start Menu\Programs\Mica.lnk";

pub struct Places {
    pub program_folder: PathBuf,
    pub shortcut: PathBuf,
    pub registry_key: String,
}

impl Places {
    pub fn choose(options: &Options) -> Result<Self, String> {
        let registry_key = options.registry_key.clone().unwrap_or(APPS_KEY.to_owned());
        let program_folder = match &options.program_folder {
            Some(folder) => folder.clone(),
            None => match apps_entry::find_program_folder(&registry_key) {
                Some(folder) => folder,
                None => find_user_folder("LOCALAPPDATA")?.join(r"Programs\Mica"),
            },
        };
        Ok(Self {
            program_folder,
            shortcut: find_user_folder("APPDATA")?.join(SHORTCUT),
            registry_key,
        })
    }
}

pub fn find_data_folder() -> Result<PathBuf, String> {
    Ok(find_user_folder("LOCALAPPDATA")?.join("Mica"))
}

fn find_user_folder(variable: &str) -> Result<PathBuf, String> {
    env::var_os(variable).map(PathBuf::from).ok_or(format!(
        "Windows did not say where your folder {variable} is."
    ))
}
