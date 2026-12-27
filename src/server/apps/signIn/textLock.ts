import { homedir, platform } from 'node:os';
import { join } from 'node:path';
import { refuse, type Refusal } from '../../folderWork/workFolder.ts';
import { findSystemProgram, runToEnd } from '../../programs.ts';

const LOCK_LIMIT_MS = 30_000;

type LockAction = 'Protect' | 'Unprotect';

type LockedText = { ok: true; text: string } | Refusal;

export function lockText(text: string): Promise<LockedText> {
  return askWindows('Protect', Buffer.from(text, 'utf8').toString('base64'));
}

export async function unlockText(lockedText: string): Promise<LockedText> {
  const unlocked = await askWindows('Unprotect', lockedText);
  return unlocked.ok
    ? { ok: true, text: Buffer.from(unlocked.text, 'base64').toString('utf8') }
    : unlocked;
}

async function askWindows(action: LockAction, input: string): Promise<LockedText> {
  if (platform() !== 'win32') return refuse('Mica can lock sign-ins only on Windows.');
  try {
    const { exitCode, output, errorOutput } = await runToEnd(
      {
        file: findSystemProgram(join('WindowsPowerShell', 'v1.0', 'powershell.exe')),
        arguments: ['-NoProfile', '-NonInteractive', '-Command', writeLockScript(action)],
        folder: homedir(),
      },
      AbortSignal.timeout(LOCK_LIMIT_MS),
      { input },
    );
    return exitCode === 0 && output !== ''
      ? { ok: true, text: output }
      : refuse(`Windows said: ${errorOutput.trim().split('\n')[0] ?? ''}`);
  } catch (error) {
    return refuse(error instanceof Error ? error.message : String(error));
  }
}

function writeLockScript(action: LockAction): string {
  return `
$ErrorActionPreference = 'Stop'
Add-Type -AssemblyName System.Security
$bytes = [Convert]::FromBase64String([Console]::In.ReadToEnd())
$changed = [Security.Cryptography.ProtectedData]::${action}($bytes, $null, 'CurrentUser')
[Console]::Out.Write([Convert]::ToBase64String($changed))
`;
}
