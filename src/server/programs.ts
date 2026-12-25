import { type ChildProcess, execFile, spawn, spawnSync } from 'node:child_process';
import { platform } from 'node:os';
import { join } from 'node:path';
import { createLineReader, type LineReader } from './liveLines.ts';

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

export type ProgramStart = {
  file: string;
  arguments: string[];
  folder: string;
  variables?: NodeJS.ProcessEnv;
};

export type ProgramTalk = {
  input: string;
  isAnswered?(output: string): boolean;
  followLine?: LineReader;
};

export type ProgramResult = { exitCode: number | null; output: string; errorOutput: string };

export function startProgram({ file, arguments: values, folder, variables }: ProgramStart) {
  return spawn(file, values, {
    cwd: folder,
    env: { ...readPassedVariables(), ...variables },
    windowsHide: true,
  });
}

export function startCommand(command: string, folder: string) {
  return spawn(command, {
    shell: true,
    cwd: folder,
    env: readPassedVariables(),
    windowsHide: true,
  });
}

export function runToEnd(
  start: ProgramStart,
  signal: AbortSignal,
  { input, isAnswered, followLine }: ProgramTalk = { input: '' },
): Promise<ProgramResult> {
  signal.throwIfAborted();
  return new Promise((resolve, reject) => {
    const child = startProgram(start);
    const stop = () => stopWithItsChildren(child);
    let output = '';
    let errorOutput = '';
    const followText = followLine && createLineReader(followLine);
    child.stdout.setEncoding('utf8').on('data', (text) => {
      output += text;
      followText?.(text);
      if (isAnswered?.(output)) child.stdin.end();
    });
    child.stderr.setEncoding('utf8').on('data', (text) => (errorOutput += text));
    child.stdin.on('error', leaveReasonToExitCode);
    child.on('error', reject);
    child.on('close', (exitCode) => {
      signal.removeEventListener('abort', stop);
      if (signal.aborted) reject(signal.reason);
      else resolve({ exitCode, output, errorOutput });
    });
    signal.addEventListener('abort', stop);
    child.stdin.write(input);
    if (!isAnswered) child.stdin.end();
  });
}

export function readPassedVariables(): NodeJS.ProcessEnv {
  return Object.fromEntries(
    PASSED_VARIABLES.flatMap((name) => {
      const value = process.env[name];
      return value === undefined ? [] : [[name, value]];
    }),
  );
}

export function findSystemProgram(fileName: string): string {
  return join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', fileName);
}

export function stopWithItsChildren(child: ChildProcess): void {
  if (platform() !== 'win32') {
    child.kill();
    return;
  }
  const { file, values } = describeTreeStop(child);
  execFile(file, values, { windowsHide: true }, (error) => {
    if (error) child.kill();
  });
}

export function stopBeforeExit(child: ChildProcess): void {
  if (platform() !== 'win32') {
    child.kill();
    return;
  }
  const { file, values } = describeTreeStop(child);
  spawnSync(file, values, { windowsHide: true });
}

function describeTreeStop({ pid }: ChildProcess): { file: string; values: string[] } {
  return {
    file: findSystemProgram('taskkill.exe'),
    values: ['/pid', String(pid), '/t', '/f'],
  };
}

function leaveReasonToExitCode(): void {}
