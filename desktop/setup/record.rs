use std::fs;
use std::io::ErrorKind;
use std::path::{Path, PathBuf};

use crate::program_files::describe_problem;

const RECORD_FILE: &str = "installed.txt";

pub struct Record {
    pub version: String,
    pub shortcut: PathBuf,
    pub registry_key: String,
    pub files: Vec<String>,
}

impl Record {
    pub fn read(program_folder: &Path) -> Result<Option<Self>, String> {
        let path = find_record(program_folder);
        let text = match fs::read_to_string(&path) {
            Ok(text) => text,
            Err(error) if error.kind() == ErrorKind::NotFound => return Ok(None),
            Err(error) => return Err(describe_problem("read", &path, &error)),
        };
        let entries: Vec<_> = text
            .lines()
            .filter_map(|line| line.split_once('='))
            .collect();
        let find_all = |wanted| {
            let found = entries.iter().filter(move |(name, _)| *name == wanted);
            found.map(|(_, value)| (*value).to_owned())
        };
        let find = |wanted| find_all(wanted).next().unwrap_or_default();
        Ok(Some(Self {
            version: find("version"),
            shortcut: PathBuf::from(find("shortcut")),
            registry_key: find("registry"),
            files: find_all("file").collect(),
        }))
    }

    pub fn write(&self, program_folder: &Path) -> Result<(), String> {
        let path = find_record(program_folder);
        let mut lines = vec![
            format!("version={}", self.version),
            format!("shortcut={}", self.shortcut.display()),
            format!("registry={}", self.registry_key),
        ];
        lines.extend(self.files.iter().map(|name| format!("file={name}")));
        fs::create_dir_all(program_folder)
            .and_then(|()| fs::write(&path, lines.join("\n")))
            .map_err(|error| describe_problem("write", &path, &error))
    }

    pub fn delete(program_folder: &Path) -> Result<(), String> {
        let path = find_record(program_folder);
        fs::remove_file(&path).map_err(|error| describe_problem("delete", &path, &error))
    }
}

fn find_record(program_folder: &Path) -> PathBuf {
    program_folder.join(RECORD_FILE)
}
