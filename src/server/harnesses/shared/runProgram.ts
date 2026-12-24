import { type ChildProcess, execFile, spawn } from 'node:child_process';
import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { platform, tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Program } from './findProgram.ts';

const PASSED_VARIABLES = [
  'PATH',
  'PATHEXT',
  'SystemRoot',
  'SystemDrive',
  'ComSpec',
  'OS',
  'ProgramFiles',
  'ProgramData',
  'APPDATA',
  'LOCALAPPDATA',
  'USERPROFILE',
  'USERNAME',
  'HOMEDRIVE',
  'HOMEPATH',
  'TEMP',
  'TMP',
  'HOME',
  'USER',
  'LANG',
  'TMPDIR',
];

export type ProgramRequest = {
  arguments: string[];
  input: string;
  files?: Record<string, string>;
  isAnswered?(output: string): boolean;
};

type ProgramCall = ProgramRequest & { signal: AbortSignal };

export type ProgramResult = { exitCode: number | null; output: string; errorOutput: string };

export async function runProgram(program: Program, call: ProgramCall): Promise<ProgramResult> {
  call.signal.throwIfAborted();
  const folder = await mkdtemp(join(tmpdir(), 'mica-'));
  try {
    for (const [name, content] of Object.entries(call.files ?? {})) {
      await writeFile(join(folder, name), content);
    }
    return await runInFolder(program, call, folder);
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}

function runInFolder(program: Program, call: ProgramCall, folder: string): Promise<ProgramResult> {
  return new Promise((resolve, reject) => {
    const child = spawn(program.file, [...program.firstArguments, ...call.arguments], {
      cwd: folder,
      env: readPassedVariables(),
      windowsHide: true,
    });
    const stop = () => stopWithItsChildren(child);
    let output = '';
    let errorOutput = '';
    child.stdout.setEncoding('utf8').on('data', (text) => {
      output += text;
      if (call.isAnswered?.(output)) child.stdin.end();
    });
    child.stderr.setEncoding('utf8').on('data', (text) => (errorOutput += text));
    child.stdin.on('error', leaveReasonToExitCode);
    child.on('error', reject);
    child.on('close', (exitCode) => {
      call.signal.removeEventListener('abort', stop);
      if (call.signal.aborted) reject(call.signal.reason);
      else resolve({ exitCode, output, errorOutput });
    });
    call.signal.addEventListener('abort', stop);
    if (call.signal.aborted) stop();
    child.stdin.write(call.input);
    if (!call.isAnswered) child.stdin.end();
  });
}

function leaveReasonToExitCode(): void {}

function readPassedVariables(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    PASSED_VARIABLES.flatMap((name) => {
      const value = process.env[name];
      return value === undefined ? [] : [[name, value]];
    }),
  );
}

function stopWithItsChildren(child: ChildProcess): void {
  if (platform() !== 'win32') {
    child.kill();
    return;
  }
  const taskkill = join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'taskkill.exe');
  execFile(taskkill, ['/pid', String(child.pid), '/t', '/f'], { windowsHide: true }, (error) => {
    if (error) child.kill();
  });
}
