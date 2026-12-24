# ADR 0007: Mica has its own small setup program

| | |
|---|---|
| **Status** | Proposed (2026-12-25) |
| **Decided by** | the owner, when accepted. The owner already decided: Mica can be installed as an app |

## Context

Today a person needs Node.js, Rust and a terminal to start Mica. The owner wants a program that can be installed. The project rules say: no new tool, no new package and no download without the owner. So we looked first at what is already on this computer: Rust, Node.js 24.18.0, and the parts of Windows itself. The usual tools for installers (NSIS, WiX, Inno Setup, the Tauri command line) are not here. Facts were read and measured on 25 December 2026.

## Options

1. **A setup program of our own in Rust.** It uses the `windows` package, which is already in our list because Tauri needs it, and the compression that is part of Windows. No download. We must write and care for about 1,000 lines.
2. **The installer of Tauri,** with NSIS or WiX. Known and well tested, and NSIS can install without an administrator too. It needs the Tauri command line and NSIS or WiX, and none of them is on this computer.
3. **IExpress,** a part of Windows, with a PowerShell script. No download, but it has a very old look. Programs that unpack and run a script can also look like malware to an antivirus program.
4. **A setup in C#** with the compiler that comes with Windows. No download, but a third language in the project.
5. **A ZIP file.** The simplest, but without an entry in the Start menu or under Apps, and updates are done by hand.

## Decision

Option 1 is proposed. The code is in `desktop/setup/`.

- `npm run package` makes `dist/Mica-Setup.exe`. It builds the Rust programs, and collects Mica's files, Node.js and all licences.
- The same program removes Mica. With files inside it installs, and without them it is `Remove Mica.exe`.
- The files are packed into a resource of the program, not added behind its end. So the file can still be signed later.
- The program goes to `%LOCALAPPDATA%\Programs\Mica`, and the work, settings and keys to `%LOCALAPPDATA%\Mica`. Neither place needs an administrator.
- The setup keeps a list of the files that it made. It deletes only those.
- `Mica-Setup.exe --show-plan` lists every place and every registry value, and changes nothing.

## Consequences

- **Easier:** a person needs one file and no other program. We need no new tool or package.
- **Harder:** we care for the setup ourselves. A mistake in it can delete or damage files on a PC, so a change needs a check with test folders.
- **Size:** the file has 34 MB, and the installed program 106 MB. Node.js is 92.5 MB of that. NOCA and the engines are not in it.
- **Windows can warn.** SmartScreen warns about a downloaded program that it doesn't know, and this file has no signature. The person must choose "More info" and then "Run anyway". Windows 11 with Smart App Control can block an unknown program without a signature completely.
- **A certificate costs money.** It also may not stop the warning at once: a newly signed file can still show it.
- **We must update Node.js.** The packed Node.js gets no updates by itself. A security fix in Node.js needs a new Mica setup. A new Node.js version also needs its licence text in `desktop/setup/licences/`, and the script stops when it is missing.
- **WebView2 is not in the file.** Windows 10 and 11 normally have it already, but we did not check this on a clean PC. Without it, the window of Mica can't open.
- **What stays after removing:** the work and settings, the window's own cache in `%LOCALAPPDATA%\local.mica.desktop`, and the small remover in the temporary folder, because Windows can't delete a program that runs.
- **To undo it:** delete `desktop/setup/`, the `setup` part in `desktop/Cargo.toml` and the script in `package.json`. If the owner allows the tools of option 2 later, the places for the program and the data can stay the same.

## Sources

[SmartScreen](https://learn.microsoft.com/en-us/windows/security/operating-system-security/virus-and-threat-protection/microsoft-defender-smartscreen/), [Tauri: Windows installer](https://v2.tauri.app/distribute/windows-installer/), [Tauri: signing on Windows](https://v2.tauri.app/distribute/sign/windows/), [Windows Compression API](https://learn.microsoft.com/en-us/windows/win32/cmpapi/-compression-portal), [Node.js licence](https://github.com/nodejs/node/blob/v24.18.0/LICENSE).
