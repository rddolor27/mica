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
- **It leads Edge or Chrome with an own, empty profile.**
- **Every action goes through the same question to the owner** as in ADR 0005.

## Risks to solve while building

- **The browser controller listens on the whole network, not only on this computer.** Its start program has that fixed to `0.0.0.0:8001`. The secret token protects it, and Windows may ask about the firewall. If we can't close it, the owner must know before it is on by default.
- **Its settings file turns off protections of the browser** (`disable_security`, `bypass_csp`, `--no-sandbox`). The first two can be turned on again with variables. For the third, Mica can start the browser itself, with all protections, and give NOCA its address (`BROWSER_CDP_URL`). If that doesn't work, we should not use it for websites from the internet.
- **It is new and experimental.** The first version came out on 16 December 2026. Its commands can change with each version, so Mica stays on one checked version.
- **Text on a website can try to trick the agent.** Pages are marked as information, not orders, and the sending step always asks.

## Consequences

- **Easier:** agents can work with websites that have no other way in, with any model that can use tools.
- **Harder:** one more program to keep up to date, and a longer first start.
- **To undo it:** delete its folder in `src/server/`, its tools and its downloaded files. Nothing else depends on it.
