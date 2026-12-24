use std::fs;
use std::path::Path;
use std::process::Command;

use crate::apps_entry;
use crate::message::Talk;
use crate::options::Options;
use crate::packed_files::{PackedFile, list_files};
use crate::places::{Places, find_data_folder};
use crate::program_files::{MICA, delete_files, describe_problem, wait_until_closed, write_file};
use crate::record::Record;
use crate::shortcut;

const VERSION: &str = env!("CARGO_PKG_VERSION");
const BYTES_PER_MB: u64 = 1_000_000;

pub fn install(packed: &[u8], options: &Options, talk: &Talk) -> Result<(), String> {
    let files = list_files(packed)?;
    let places = Places::choose(options)?;
    let folder = &places.program_folder;
    let old = Record::read(folder)?;
    if old.is_none() && has_other_files(folder) {
        return Err(format!(
            "{} already has other files. Choose an empty folder for Mica.",
            folder.display()
        ));
    }
    if !talk.is_agreed(&describe_question(folder, old.as_ref(), measure(&files))?) {
        return Ok(());
    }
    wait_until_closed(folder, talk)?;

    let new_names: Vec<String> = files.iter().map(|file| file.name.to_owned()).collect();
    let mut leftover_names = old.map_or(Vec::new(), |old| old.files);
    leftover_names.retain(|name| !new_names.contains(name));
    let mut record = Record {
        version: VERSION.to_owned(),
        shortcut: places.shortcut.clone(),
        registry_key: places.registry_key.clone(),
        files: [new_names.as_slice(), &leftover_names].concat(),
    };
    record.write(folder)?;
    files.iter().try_for_each(|file| write_file(folder, file))?;
    delete_files(folder, &leftover_names)?;
    record.files = new_names;
    record.write(folder)?;

    let program = folder.join(MICA);
    shortcut::create(&places.shortcut, &program)?;
    let entry = apps_entry::describe(folder, VERSION, measure(&files));
    apps_entry::write(&places.registry_key, &entry)?;
    if talk.is_quiet {
        talk.tell(&format!(
            "Mica {VERSION} is installed in {}.",
            folder.display()
        ));
    }
    if talk.is_wanted("Mica is installed. You find it in the Start menu.\n\nOpen it now?") {
        let opened = Command::new(&program).current_dir(folder).spawn();
        opened.map_err(|error| describe_problem("open", &program, &error))?;
    }
    Ok(())
}

pub fn show_plan(packed: &[u8], options: &Options) -> Result<(), String> {
    let files = list_files(packed)?;
    let places = Places::choose(options)?;
    let size_bytes = measure(&files);
    println!("version: {VERSION}");
    println!("program folder: {}", places.program_folder.display());
    println!("data folder: {}", find_data_folder()?.display());
    println!("start menu: {}", places.shortcut.display());
    println!("files: {} with {size_bytes} bytes", files.len());
    println!("registry key: {}", places.registry_key);
    for (name, value) in apps_entry::describe(&places.program_folder, VERSION, size_bytes) {
        println!("  {name}: {value}");
    }
    Ok(())
}

fn describe_question(folder: &Path, old: Option<&Record>, size: u64) -> Result<String, String> {
    let data_folder = find_data_folder()?;
    let (folder, data_folder) = (folder.display(), data_folder.display());
    Ok(match old {
        Some(old) => format!(
            "Update Mica from version {} to {VERSION}?\n\n\
             Your work and settings stay as they are, in\n{data_folder}",
            old.version
        ),
        None => format!(
            "Install Mica {VERSION}?\n\n\
             The program needs {} MB and goes to\n{folder}\n\n\
             Your work and settings go to\n{data_folder}\n\n\
             It is installed only for you. Windows needs no administrator for it.",
            size.div_ceil(BYTES_PER_MB)
        ),
    })
}

fn has_other_files(folder: &Path) -> bool {
    fs::read_dir(folder).is_ok_and(|mut entries| entries.next().is_some())
}

fn measure(files: &[PackedFile]) -> u64 {
    files.iter().map(|file| file.bytes.len() as u64).sum()
}
