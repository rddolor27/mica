use std::path::Path;
use std::{env, fs, process};

use crate::apps_entry;
use crate::message::Talk;
use crate::places::find_data_folder;
use crate::program_files::{
    REMOVER, delete_empty_folder, delete_files, describe_problem, wait_until_closed,
};
use crate::record::Record;
use crate::shortcut;

pub fn remove(talk: &Talk) -> Result<(), String> {
    let program = env::current_exe().map_err(|error| error.to_string())?;
    let folder = program.parent().unwrap_or(&program);
    let Some(mut record) = Record::read(folder)? else {
        return Err("This setup file is not complete. Get it again.".to_owned());
    };
    let data_folder = find_data_folder()?;
    let question = format!(
        "Remove Mica from this computer?\n\n\
         Your work, your settings and the engines that Mica downloaded stay in\n{}\n\n\
         Delete that folder yourself if you don't need it any more.",
        data_folder.display()
    );
    if !talk.is_agreed(&question) {
        return Ok(());
    }
    wait_until_closed(folder, talk)?;

    record.files.retain(|name| name != REMOVER);
    delete_files(folder, &record.files)?;
    shortcut::delete(&record.shortcut)?;
    apps_entry::delete(&record.registry_key)?;
    Record::delete(folder)?;
    move_out_of(folder, &program)?;
    talk.tell(&format!(
        "Mica is removed. Your work and settings are still in\n{}",
        data_folder.display()
    ));
    Ok(())
}

fn move_out_of(folder: &Path, program: &Path) -> Result<(), String> {
    let temporary_folder = env::temp_dir();
    let new_place = temporary_folder.join(format!("remove-mica-{}.exe", process::id()));
    env::set_current_dir(&temporary_folder)
        .and_then(|()| fs::rename(program, new_place))
        .and_then(|()| delete_empty_folder(folder))
        .map_err(|error| describe_problem("delete", folder, &error))
}
