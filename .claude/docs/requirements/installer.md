# Installing Mica like a normal program: requirements

Status: the owner asked on 25 December 2026 that Mica can be installed as an app, with the other parts coming along. The answers marked "assumed" need the owner's yes. The technical choice is in [ADR 0007](../adr/0007-installer.md).

## Goal

A person installs Mica on a Windows PC with one file. They need no Node.js, no Rust and no terminal. They open Mica from the Start menu, and remove it under Apps in the Windows settings.

## Answers

| # | Question | Answer | Decided by |
|---|---|---|---|
| 1 | Can Mica be installed as an app? | Yes | Owner |
| 2 | Who makes the setup file, and how? | The owner, with `npm run package` in the project folder. It makes `dist/Mica-Setup.exe` | Assumed |
| 3 | For whom is Mica installed? | Only for the Windows user who starts the setup. Windows asks for no administrator | Assumed |
| 4 | What is in the file? | Mica, Node.js, the roles and all licences | Assumed |
| 5 | What about NOCA and the engines? | They are not in the file. Mica downloads NOCA from NVIDIA at its first start, and an engine when the owner presses Install | Assumed |
| 6 | Where do the work and the settings go? | `%LOCALAPPDATA%\Mica`, not in the program folder. The `.env` file with the keys goes there too | Assumed |
| 7 | What happens to the work when Mica is removed? | It stays. The remover says so and names the folder | Assumed |
| 8 | How does a person get a newer version? | They run the newer setup file. It replaces the program and keeps the work and settings. Mica doesn't look for updates itself | Assumed |
| 9 | Does Mica from the project folder change? | No. `npm start` still uses the installed Node.js, and `data/` and `.env` in the project folder | Assumed |
| 10 | Is the file signed? | No. A certificate costs money, so Windows can warn when the file comes from the internet | Open: the owner decides |

## Acceptance criteria

Checked on 25 December 2026 in test folders with spaces and non-English letters in their names, and without Node.js in the PATH: the points with a mark.

- [x] `npm run package` makes one file, without a download.
- [x] The setup installs all files and makes the entry in the Start menu.
- [x] The installed Mica opens its window, and starts with its own Node.js.
- [x] An idea runs in the installed Mica with the fake model.
- [x] The work, the settings and `.env` are in the data folder, and nothing is written in the program folder.
- [x] A second setup updates Mica, deletes program files that are no longer needed, and keeps the work.
- [x] The setup and the remover change nothing while Mica is open. They ask to close it.
- [x] The setup refuses a folder that already has other files.
- [x] Removing deletes the program and the entry in the Start menu. The work and files that Mica didn't make stay.
- [x] A damaged or half downloaded setup file installs nothing.
- [x] All licence texts are in the folder `licences` of the program.
- [x] No path or name of the owner's computer is in the programs.
- [x] Mica from the project folder works as before.
- [ ] The entry under Apps appears, and removes Mica. Only the values were checked, not the real entry.
- [ ] The messages of the setup look right on the screen.
- [ ] It works on a PC that never had Node.js or Rust, and on Windows 11.

## Out of scope

Signing the file, automatic updates, putting it on a download page, 32-bit and ARM Windows, macOS and Linux, and installing for all users of a PC.

## Follow-ups for the owner

- Decide about a certificate before other people download Mica.
- When a key is missing, Mica says "the .env file" but not where it is. In an installed Mica it is `%LOCALAPPDATA%\Mica\.env`.
- The installed Mica and the one from the project folder can't be open at the same time. The second one only shows the first.
