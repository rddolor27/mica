use std::collections::BTreeSet;
use std::fmt::Display;
use std::fs::{self, OpenOptions};
use std::io::{self, ErrorKind};
use std::path::{Component, Path};

use crate::message::Talk;
use crate::packed_files::PackedFile;

pub const MICA: &str = "mica.exe";
pub const REMOVER: &str = "Remove Mica.exe";
const RUNNING_FILES: [&str; 2] = [MICA, "node.exe"];

pub fn wait_until_closed(folder: &Path, talk: &Talk) -> Result<(), String> {
    while RUNNING_FILES
        .iter()
        .any(|name| is_in_use(&folder.join(name)))
    {
        if !talk.wants_to_retry("Mica is still open. Close it, then press Retry.") {
            return Err("Nothing was changed, because Mica is still open.".to_owned());
        }
    }
    Ok(())
}

pub fn write_file(folder: &Path, file: &PackedFile) -> Result<(), String> {
    let path = folder.join(file.name);
    fs::create_dir_all(path.parent().unwrap_or(folder))
        .and_then(|()| fs::write(&path, file.bytes))
        .map_err(|error| describe_problem("write", &path, &error))
}

pub fn delete_files<'a>(
    folder: &Path,
    names: impl IntoIterator<Item = &'a String>,
) -> Result<(), String> {
    let mut parents = BTreeSet::new();
    for name in names.into_iter().filter(|name| is_inside(name)) {
        let path = folder.join(name);
        accept_missing(fs::remove_file(&path))
            .map_err(|error| describe_problem("delete", &path, &error))?;
        parents.extend(Path::new(name).ancestors().skip(1).map(Path::to_owned));
    }
    for parent in parents
        .iter()
        .rev()
        .filter(|parent| *parent != Path::new(""))
    {
        let path = folder.join(parent);
        delete_empty_folder(&path).map_err(|error| describe_problem("delete", &path, &error))?;
    }
    Ok(())
}

pub fn delete_empty_folder(folder: &Path) -> io::Result<()> {
    match fs::remove_dir(folder) {
        Err(error) if error.kind() == ErrorKind::DirectoryNotEmpty => Ok(()),
        result => accept_missing(result),
    }
}

pub fn accept_missing(result: io::Result<()>) -> io::Result<()> {
    match result {
        Err(error) if error.kind() == ErrorKind::NotFound => Ok(()),
        result => result,
    }
}

pub fn is_inside(name: &str) -> bool {
    let mut parts = Path::new(name).components().peekable();
    parts.peek().is_some() && parts.all(|part| matches!(part, Component::Normal(_)))
}

pub fn describe_problem(action: &str, path: &Path, error: &dyn Display) -> String {
    format!(
        "Mica's setup could not {action} {}.\n\nWindows says: {error}",
        path.display()
    )
}

fn is_in_use(path: &Path) -> bool {
    matches!(
        OpenOptions::new().write(true).open(path),
        Err(error) if error.kind() != ErrorKind::NotFound
    )
}
