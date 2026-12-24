#![windows_subsystem = "windows"]

mod apps_entry;
mod install;
mod message;
mod options;
mod packed_files;
mod places;
mod program_files;
mod record;
mod remove;
mod shortcut;

use std::process::ExitCode;

use message::Talk;
use options::Options;

fn main() -> ExitCode {
    let options = Options::read();
    let talk = Talk {
        is_quiet: options.is_quiet,
    };
    match run(&options, &talk) {
        Ok(()) => ExitCode::SUCCESS,
        Err(problem) => {
            talk.show_problem(&problem);
            ExitCode::FAILURE
        }
    }
}

fn run(options: &Options, talk: &Talk) -> Result<(), String> {
    if let Some(problem) = &options.problem {
        return Err(problem.clone());
    }
    if let Some(order) = &options.pack_order {
        return packed_files::add_to_program(&order.folder, &order.setup_file);
    }
    match packed_files::read_own()? {
        Some(packed) if options.shows_plan => install::show_plan(&packed, options),
        Some(packed) => install::install(&packed, options, talk),
        None => remove::remove(talk),
    }
}
