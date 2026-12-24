use windows::Win32::UI::WindowsAndMessaging::{
    IDRETRY, IDYES, MB_ICONERROR, MB_ICONINFORMATION, MB_ICONQUESTION, MB_ICONWARNING,
    MB_RETRYCANCEL, MB_SETFOREGROUND, MB_YESNO, MESSAGEBOX_RESULT, MESSAGEBOX_STYLE, MessageBoxW,
};
use windows::core::{HSTRING, w};

pub struct Talk {
    pub is_quiet: bool,
}

impl Talk {
    pub fn is_agreed(&self, question: &str) -> bool {
        self.is_quiet || show(question, MB_YESNO | MB_ICONQUESTION) == IDYES
    }

    pub fn is_wanted(&self, offer: &str) -> bool {
        !self.is_quiet && show(offer, MB_YESNO | MB_ICONQUESTION) == IDYES
    }

    pub fn wants_to_retry(&self, problem: &str) -> bool {
        !self.is_quiet && show(problem, MB_RETRYCANCEL | MB_ICONWARNING) == IDRETRY
    }

    pub fn tell(&self, news: &str) {
        if self.is_quiet {
            println!("{news}");
        } else {
            show(news, MB_ICONINFORMATION);
        }
    }

    pub fn show_problem(&self, problem: &str) {
        if self.is_quiet {
            eprintln!("{problem}");
        } else {
            show(problem, MB_ICONERROR);
        }
    }
}

fn show(text: &str, style: MESSAGEBOX_STYLE) -> MESSAGEBOX_RESULT {
    unsafe {
        MessageBoxW(
            None,
            &HSTRING::from(text),
            w!("Mica"),
            style | MB_SETFOREGROUND,
        )
    }
}
