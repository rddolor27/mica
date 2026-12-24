# ADR 0006: Mica uses the controllers of NOCA, not its agent

| | |
|---|---|
| **Status** | Proposed (2026-12-25) |
| **Decided by** | the owner, when accepted. The owner already decided: NOCA is part of Mica by default |

## Context

The owner wants NVIDIA's [NOCA](https://github.com/NVIDIA/NOCA) in Mica by default. It lets an agent use a browser and a screen. NOCA is a complete product with its own agent, command line and sandbox, and Mica is a harness too. So we must choose which half to use. Facts were read at commit `0807956`, version 0.0.2, on 25 December 2026.

## Options

1. **Only its controllers, led by Mica's own agents.** They are normal Windows programs that take commands over HTTPS on this computer. The owner's model, permission questions, limits and event log all stay the same. We write the tools and the safety around them.
2. **All of NOCA, started by Mica.** Less to write. But it doesn't run on Windows without WSL2 and Docker, it wants a second computer to control, its documented model needs an NVIDIA key, and its agent would work outside Mica's permissions and event log.
3. **Our own browser control, without NOCA.** Edge can be led directly, and nothing has to be downloaded. But it isn't what the owner asked for.

## Decision

Option 1 is proposed, with the browser controller first.

- **Mica downloads the package from NVIDIA** (`noca-controllers-windows-v0.0.2.zip`, 82.5 MB) and checks its SHA-256. It doesn't ship a copy: NVIDIA's own list of open licence points for this package isn't finished.
- **Mica starts it only when an agent needs it,** with a new certificate and a new secret token each time. It stops with the work.
- **Mica starts the browser itself:** Chrome, or Edge when there is no Chrome, with its protections on and an own, empty profile. NOCA only gets the address of that browser (`BROWSER_CDP_URL`), so its own unsafe settings are not used.
- **All traffic of that browser goes through a gate in Mica.** The gate looks up each name itself and closes this computer, the home network and all ports except 80 and 443. The owner can open one test page on this computer. Mica itself always stays closed, so an agent can't answer its own questions.
- **Every action goes through the same question to the owner** as in ADR 0005. Mica reads from the browser what an element really is. It doesn't trust the words of the agent or the page.
- **The agent on the web has no folder.** An agent that reads private files, reads outside text and can send things could be tricked into leaking them. So these are two different ways of working.

## Risks

- **The browser controller listens on the whole network, not only on this computer.** Its start program has that fixed to `0.0.0.0:8001`, so we can't change it. The firewall of Windows asks about it the first time. **Cancel** is the right answer: Mica only needs this computer. Behind that, the secret token and the certificate protect it, and it runs only while an agent works on the web.
- **The programs in the package are not signed.** Mica checks the file against the checksum on NVIDIA's release page. This shows that it is NVIDIA's file, not that it has no mistakes.
- **It sends usage data by default,** through its part `browser-use`, and writes whole pages into a log. Mica turns off both, and deletes the folder of the session at the end.
- **It is new and experimental.** The first version came out on 16 December 2026. Its commands can change with each version, so Mica stays on one checked version. In 0.0.2, "scroll up" scrolls down. So Mica scrolls by itself.
- **Text on a website can try to trick the agent.** Pages are marked as information, not orders. A new website, each button and each text ask the owner.
- **A link can do something too.** Opening a link on an allowed website doesn't ask. On a badly made website, a plain link can log out or delete something. This matters most on websites where the owner has signed in.

## Consequences

- **Easier:** agents can work with websites that have no other way in, with any model that can use tools.
- **Harder:** one more program to keep up to date, and a longer first start.
- **To undo it:** delete its folder in `src/server/`, its tools and its downloaded files. Nothing else depends on it.
