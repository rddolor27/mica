use std::env;
use std::path::{PathBuf, absolute};

pub struct PackOrder {
    pub folder: PathBuf,
    pub setup_file: PathBuf,
}

#[derive(Default)]
pub struct Options {
    pub program_folder: Option<PathBuf>,
    pub registry_key: Option<String>,
    pub is_quiet: bool,
    pub shows_plan: bool,
    pub pack_order: Option<PackOrder>,
    pub problem: Option<String>,
}

impl Options {
    pub fn read() -> Self {
        let mut options = Self::default();
        let (mut packed_folder, mut setup_file) = (None, None);
        for argument in env::args_os().skip(1) {
            let argument = argument.to_string_lossy();
            match argument.split_once('=').unwrap_or((&argument, "")) {
                ("--quiet", "") => options.is_quiet = true,
                ("--show-plan", "") => options.shows_plan = true,
                ("--registry-key", key) => options.registry_key = Some(key.to_owned()),
                ("--folder", folder) if folder != "" => {
                    options.program_folder = absolute(folder).ok();
                }
                ("--pack", folder) if folder != "" => packed_folder = Some(PathBuf::from(folder)),
                ("--into", file) if file != "" => setup_file = Some(PathBuf::from(file)),
                _ => options.problem = Some(format!("Mica's setup does not know {argument}.")),
            }
        }
        options.pack_order = packed_folder
            .zip(setup_file)
            .map(|(folder, setup_file)| PackOrder { folder, setup_file });
        options
    }
}
