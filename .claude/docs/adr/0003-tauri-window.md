# ADR 0003: Mica's own window is made with Tauri

| | |
|---|---|
| **Status** | Proposed (2026-12-23) |
| **Decided by** | the owner, when accepted. The owner already decided: a window of its own, no Electron, based on Rust |

## Context

The owner wants Mica to be a program with its own window that needs no browser, and to watch the office in a panel or in a browser. Electron was the first proposal. The owner refused it because it is slow. Today Mica is a local server in TypeScript and a page. The facts below were read in the official sources and the source code on 23 December 2026, and measured on this computer on 24 December 2026.

## Options

1. **Tauri 2.13.1** (12 December 2026, Apache-2.0 or MIT). A small Rust program that shows the page in WebView2, a part of Windows. One window at a time, the saved window size, the icon and an installer are ready to use.
2. **wry and tao** (the two libraries inside Tauri). Fewer packages, but we would write those four things ourselves.
3. **A window drawn by Rust only,** without a web page. The fastest one, but every screen of Mica and the office must be written again.

## Decision

Option 1 is proposed. Mica's screens stay as they are, and only the window is Rust.

- The Rust program starts the server with the Node.js that is already installed, and shows its page.
- Mica draws its own title bar, so the window looks like one piece. The page may use only the window's own buttons: minimize, maximize and close. The Rust program refuses every other order from the page.
- When the window is gone, also after a crash, the server stops. It notices that its input has closed.
- Links open in the normal browser. Mica's window never leaves Mica's own address.

## Consequences

- **Easier:** opening Mica like any other program, and an installer later.
- **Harder:** a second language in the project, and a compile step after a change in the Rust part. The page and the server still need no build step.
- **Node.js must be installed.** An installer would have to bring it along.
- **Voice input does not work in the window.** WebView2 says that speech recognition on this computer is not available. Mica explains this and names the address to open in Chrome. A speech model inside Mica would solve it, with a separate decision.
- **The window is not free of web technology.** WebView2 is the engine of Edge. It is already on this computer and is shared with other programs, so Mica doesn't bring its own copy like Electron does.
- **Speed:** the page is ready 1.4 to 1.6 seconds after the start. Mica uses about 250 MB of memory: 4 MB for the Rust program, 48 MB for the server and about 190 MB for WebView2.
- **Disk:** the program is 8 MB. The folder with the build files is about 1.5 GB and can be deleted at any time.
- **To undo it:** the server and the page don't know about Tauri. Only the folder `desktop/` does.

## Sources

[Tauri 2.13.1](https://github.com/tauri-apps/tauri/releases/tag/tauri-v2.13.1), [single instance](https://docs.rs/tauri-plugin-single-instance/2.5.5), [window state](https://docs.rs/tauri-plugin-window-state/2.5.1), [Windows installer](https://v2.tauri.app/distribute/windows-installer/), [job objects](https://learn.microsoft.com/en-us/windows/win32/procthread/job-objects), [speech in Edge](https://learn.microsoft.com/en-us/microsoft-edge/web-ai/speech-recognition-api).
