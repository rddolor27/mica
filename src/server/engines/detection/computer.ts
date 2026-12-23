import { execFile } from 'node:child_process';
import { arch, cpus, platform, release, totalmem, version } from 'node:os';
import { join } from 'node:path';
import { promisify } from 'node:util';
import type { ComputerInfo, GraphicsCard } from '../../../shared/engines.ts';

const COMMAND_OPTIONS = {
  timeout: 5000,
  windowsHide: true,
  env: {
    SystemRoot: process.env.SystemRoot,
    ProgramFiles: process.env.ProgramFiles,
    PATH: process.env.PATH,
  },
};
const CARD_FIELDS = 'name,memory.total,memory.free,compute_cap,driver_version';

const runCommand = promisify(execFile);

export type NvidiaCard = GraphicsCard & { computeCapability: string; driverVersion: string };

export type Computer = {
  platform: string;
  arch: string;
  systemName: string;
  systemVersion: string;
  processor: string;
  appleChip: number | null;
  memoryGb: number;
  nvidiaCards: NvidiaCard[];
  cardProblem: string | null;
};

export async function readComputer(): Promise<Computer> {
  const [system, cards] = await Promise.all([readSystem(), readNvidiaCards()]);
  const processor = cpus()[0]?.model.trim() ?? 'Unknown processor';
  return {
    platform: platform(),
    arch: arch(),
    ...system,
    processor,
    appleChip: Number(/^Apple M(\d+)/.exec(processor)?.[1] ?? 0) || null,
    memoryGb: Math.round(totalmem() / 1024 ** 3),
    ...cards,
  };
}

export function describeComputer(computer: Computer): ComputerInfo {
  const { systemName, processor, memoryGb, nvidiaCards, cardProblem } = computer;
  return {
    systemName,
    processor,
    memoryGb,
    graphicsCards: nvidiaCards.map(({ name, memoryMb, freeMemoryMb }) => ({
      name,
      memoryMb,
      freeMemoryMb,
    })),
    cardProblem,
  };
}

async function readSystem(): Promise<{ systemName: string; systemVersion: string }> {
  switch (platform()) {
    case 'win32':
      return { systemName: version(), systemVersion: release() };
    case 'darwin': {
      const { stdout } = await runCommand(
        '/usr/bin/sw_vers',
        ['-productVersion'],
        COMMAND_OPTIONS,
      );
      return { systemName: `macOS ${stdout.trim()}`, systemVersion: stdout.trim() };
    }
    default:
      return { systemName: `${platform()} ${release()}`, systemVersion: release() };
  }
}

async function readNvidiaCards(): Promise<Pick<Computer, 'nvidiaCards' | 'cardProblem'>> {
  try {
    const { stdout } = await runCommand(
      findNvidiaCommand(),
      [`--query-gpu=${CARD_FIELDS}`, '--format=csv,noheader,nounits'],
      COMMAND_OPTIONS,
    );
    return { nvidiaCards: stdout.trim().split('\n').map(readNvidiaCard), cardProblem: null };
  } catch (error) {
    const hasNoDriver = (error as NodeJS.ErrnoException).code === 'ENOENT';
    return {
      nvidiaCards: [],
      cardProblem: hasNoDriver ? null : 'The NVIDIA driver did not say which graphics card is here.',
    };
  }
}

function findNvidiaCommand(): string {
  return platform() === 'win32'
    ? join(process.env.SystemRoot ?? 'C:\\Windows', 'System32', 'nvidia-smi.exe')
    : 'nvidia-smi';
}

function readNvidiaCard(line: string): NvidiaCard {
  const [name = '', memoryMb, freeMemoryMb, computeCapability = '', driverVersion = ''] = line
    .split(',')
    .map((value) => value.trim());
  return {
    name,
    memoryMb: Number(memoryMb),
    freeMemoryMb: Number(freeMemoryMb),
    computeCapability,
    driverVersion,
  };
}
