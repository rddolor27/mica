use std::io::{self, BufRead, BufReader};
use std::os::windows::process::CommandExt;
use std::path::Path;
use std::process::{Command, Stdio};
use std::thread;

use tauri::Url;
use windows_sys::Win32::System::Threading::CREATE_NO_WINDOW;

const SERVER_FILE: &str = "src/server/windowServer.ts";
const KEYS_FILE: &str = ".env";

pub enum ServerNews {
    Ready(Url),
    Working,
    Resting,
}

pub fn run_until_stopped(tell: impl FnMut(ServerNews)) -> String {
    run_node(tell).unwrap_or_else(|error| {
        format!(
            "Mica could not run Node.js: {error}\n\n\
             It needs Node.js 24 or newer, from https://nodejs.org."
        )
    })
}

fn run_node(mut tell: impl FnMut(ServerNews)) -> io::Result<String> {
    let project_folder = Path::new(env!("CARGO_MANIFEST_DIR")).join("..");
    let mut node = Command::new("node");
    if project_folder.join(KEYS_FILE).exists() {
        node.arg(format!("--env-file={KEYS_FILE}"));
    }
    let mut server = node
        .args(["--disable-warning=ExperimentalWarning", SERVER_FILE])
        .current_dir(project_folder)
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
