import { mkdtemp, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import type { Program } from '../../findProgram.ts';
import { type ProgramResult, type ProgramTalk, runToEnd } from '../../programs.ts';

export type ProgramRequest = ProgramTalk & {
  arguments: string[];
  files?: Record<string, string>;
};

type ProgramCall = ProgramRequest & { signal: AbortSignal };

export async function runProgram(program: Program, call: ProgramCall): Promise<ProgramResult> {
  call.signal.throwIfAborted();
  const folder = await mkdtemp(join(tmpdir(), 'mica-'));
  try {
    for (const [name, content] of Object.entries(call.files ?? {})) {
      await writeFile(join(folder, name), content);
    }
    const programArguments = [...program.firstArguments, ...call.arguments];
    const start = { file: program.file, arguments: programArguments, folder };
    return await runToEnd(start, call.signal, call);
  } finally {
    await rm(folder, { recursive: true, force: true, maxRetries: 10, retryDelay: 100 });
  }
}
