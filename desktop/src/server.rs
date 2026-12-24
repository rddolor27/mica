use std::env;
use std::ffi::OsString;
use std::io::{self, BufRead, BufReader};
use std::os::windows::process::CommandExt;
use std::path::{Path, PathBuf};
use std::process::{Command, Stdio};
use std::thread;

use tauri::Url;
use windows_sys::Win32::System::Threading::CREATE_NO_WINDOW;

const SERVER_FILE: &str = "src/server/windowServer.ts";
const KEYS_FILE: &str = ".env";
const DATA_FOLDER_VARIABLE: &str = "MICA_DATA_DIR";

pub enum ServerNews {
    Ready(Url),
    Working,
    Resting,
}

struct Place {
    program_folder: PathBuf,
    node: PathBuf,
    keys_file: PathBuf,
    data_folder: Option<PathBuf>,
}

pub fn run_until_stopped(tell: impl FnMut(ServerNews)) -> String {
    let Some(place) = env::current_exe().ok().and_then(|file| find_place(&file)) else {
        return "Mica can't find its own files. Install Mica again.".to_owned();
    };
    run_node(&place, tell).unwrap_or_else(|error| {
        format!(
            "Mica could not run Node.js: {error}\n\n\
             It needs Node.js 24 or newer, from https://nodejs.org."
        )
    })
}

fn find_place(program: &Path) -> Option<Place> {
    let program_folder = program
        .ancestors()
        .skip(1)
        .find(|folder| folder.join(SERVER_FILE).exists())?;
    let own_node = program_folder.join("node.exe");
    if !own_node.exists() {
        return Some(Place {
            program_folder: program_folder.to_owned(),
            node: PathBuf::from("node"),
            keys_file: program_folder.join(KEYS_FILE),
            data_folder: None,
        });
    }
    let data_folder = match env::var_os(DATA_FOLDER_VARIABLE) {
        Some(folder) => PathBuf::from(folder),
        None => PathBuf::from(env::var_os("LOCALAPPDATA")?).join("Mica"),
    };
    Some(Place {
        program_folder: program_folder.to_owned(),
        node: own_node,
        keys_file: data_folder.join(KEYS_FILE),
        data_folder: Some(data_folder),
    })
}

fn run_node(place: &Place, mut tell: impl FnMut(ServerNews)) -> io::Result<String> {
    let mut node = Command::new(&place.node);
    if place.keys_file.exists() {
        let mut keys_option = OsString::from("--env-file=");
        keys_option.push(&place.keys_file);
        node.arg(keys_option);
    }
    if let Some(data_folder) = &place.data_folder {
        node.env(DATA_FOLDER_VARIABLE, data_folder);
    }
    let mut server = node
        .args(["--disable-warning=ExperimentalWarning", SERVER_FILE])
        .current_dir(&place.program_folder)
        .stdin(Stdio::piped())
        .stdout(Stdio::piped())
        .stderr(Stdio::piped())
        .creation_flags(CREATE_NO_WINDOW)
        .spawn()?;

    let output = server.stdout.take().expect("the output is piped");
    let problems = server.stderr.take().expect("the problems are piped");
    let problem_reader = thread::spawn(|| io::read_to_string(problems));
    for line in BufReader::new(output).lines() {
        if let Some(news) = read_news(&line?) {
            tell(news);
        }
    }
    let problem = problem_reader.join().expect("reading never panics")?;
    Ok(format!("Mica has stopped.\n\n{problem}"))
}

fn read_news(line: &str) -> Option<ServerNews> {
    match line {
        "working" => Some(ServerNews::Working),
        "resting" => Some(ServerNews::Resting),
        _ => {
            let address = line.strip_prefix("ready ")?;
            Url::parse(address).ok().map(ServerNews::Ready)
        }
    }
}
