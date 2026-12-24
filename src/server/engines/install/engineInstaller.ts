import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, rename, rm, statfs, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { cleanErrorDetail } from '../../providers/shared/answerParts.ts';
import { findSystemProgram, readPassedVariables, runToEnd } from '../../programs.ts';
import type { InstallRecipe, RecipeFile } from '../engine.ts';
import { downloadFile, findDownloadDamage, findPlace, readSizeBytes } from './downloadFile.ts';
import { type DownloadJob, DownloadJobs } from './downloadJobs.ts';
import type { FolderBin } from './folderBin.ts';
import { hasFile, readInstallRecord, saveInstallRecord } from './installRecord.ts';
import { describeCommand } from './recipeCommand.ts';

const DOWNLOADS_FOLDER = 'downloads';
const SPARE_DISK_BYTES = 3_000_000_000;

export type InstallPlan = Pick<InstallRecipe, 'files' | 'notes' | 'prepare' | 'silentInstall'>;

export type InstallProgress = {
  isWorking: boolean;
  isComplete: boolean;
  isHandedOver: boolean;
  step: string;
  canPause: boolean;
  problem: string;
  missingFiles: RecipeFile[];
  doneBytes: number;
};

export class EngineInstaller {
  readonly #jobs = new DownloadJobs();
  readonly #handedOver = new Set<string>();
  readonly #bin: FolderBin;

  constructor(bin: FolderBin) {
    this.#bin = bin;
  }

  readProgress(plan: InstallPlan, engineFolder: string): InstallProgress {
    const job = this.#jobs.find(engineFolder);
    const record = readInstallRecord(engineFolder);
    const missingFiles = plan.files.filter((file) => !hasFile(record, file));
    const doneBytes = plan.files
      .map((file) =>
        missingFiles.includes(file)
          ? readSizeBytes(findDownloadPath(engineFolder, file))
          : file.sizeBytes,
      )
      .reduce((sum, bytes) => sum + bytes, 0);
    return {
      isWorking: job !== undefined,
      isComplete:
        plan.silentInstall === undefined &&
        missingFiles.length === 0 &&
        (plan.prepare === undefined || record.isPrepared),
      isHandedOver: this.#handedOver.has(engineFolder),
      step: job?.step ?? '',
      canPause: job?.canPause ?? false,
      problem: this.#jobs.readProblem(engineFolder),
      missingFiles,
      doneBytes,
    };
  }

  install(plan: InstallPlan, engineFolder: string): void {
    this.#handedOver.delete(engineFolder);
    this.#jobs.start(engineFolder, (job) => this.#installAll(plan, engineFolder, job));
  }

  pause(engineFolder: string): Promise<void> {
    return this.#jobs.pause(engineFolder);
  }

  async remove(engineFolder: string): Promise<string | null> {
    this.#jobs.forgetProblem(engineFolder);
    const problem = await this.#bin.moveIn(engineFolder);
    if (problem !== null) return problem;
    const leftover = await this.#bin.empty();
    if (leftover !== null) this.#jobs.setProblem(engineFolder, leftover);
    return null;
  }

  async #installAll(
    plan: InstallPlan,
    engineFolder: string,
    job: DownloadJob,
  ): Promise<string | null> {
    const { missingFiles } = this.readProgress(plan, engineFolder);
    await mkdir(join(engineFolder, DOWNLOADS_FOLDER), { recursive: true });
    await saveNotes(plan, engineFolder);
    const problem =
      (await findSpaceProblem(engineFolder, missingFiles)) ??
      (await installFiles(missingFiles, engineFolder, job)) ??
      (await prepare(plan, engineFolder, job));
    return problem ?? this.#runInstaller(plan, engineFolder, job);
  }

  async #runInstaller(
    { files: [installer], silentInstall }: InstallPlan,
    engineFolder: string,
    job: DownloadJob,
  ): Promise<string | null> {
    if (!installer || !silentInstall) return null;
    job.stopper.signal.throwIfAborted();
    job.step = `Running ${installer.what}, without a window`;
    job.canPause = false;
    const child = spawn(join(engineFolder, findPlace(installer)), silentInstall.arguments, {
      cwd: engineFolder,
      env: readPassedVariables(),
      detached: true,
      stdio: 'ignore',
    });
    const [exitCode] = (await once(child, 'exit')) as [number | null];
    if (exitCode !== 0) return `Its installer stopped with code ${exitCode}. Press Continue to try again, or use the official page.`;
    this.#handedOver.add(engineFolder);
    return this.remove(engineFolder);
  }
}

async function saveNotes(
  { notes = [] }: InstallPlan,
  engineFolder: string,
): Promise<void> {
  for (const { place, text } of notes) {
    const notePath = join(engineFolder, place);
    await mkdir(dirname(notePath), { recursive: true });
    await writeFile(notePath, text);
  }
}

async function installFiles(
  files: RecipeFile[],
  engineFolder: string,
  job: DownloadJob,
): Promise<string | null> {
  const { signal } = job.stopper;
  for (const file of files) {
    const downloadPath = findDownloadPath(engineFolder, file);
    job.step = `Downloading ${file.what}`;
    const lostDownload = await downloadFile(file, downloadPath, signal);
    if (lostDownload !== null) return lostDownload;
    job.step = `Checking ${file.what}`;
    const damage = await findDownloadDamage(file, downloadPath, signal);
    if (damage !== null) return damage;
    job.step = `Putting ${file.what} in its place`;
    const misplacement = await placeFile(file, downloadPath, engineFolder, signal);
    if (misplacement !== null) return misplacement;
    const { checksums } = readInstallRecord(engineFolder);
    saveInstallRecord(engineFolder, {
      checksums: [...checksums, file.sha256],
      isPrepared: false,
    });
  }
  return null;
}

async function placeFile(
  file: RecipeFile,
  downloadPath: string,
  engineFolder: string,
  signal: AbortSignal,
): Promise<string | null> {
  if (!file.unpack) {
    const targetPath = join(engineFolder, findPlace(file));
    await mkdir(dirname(targetPath), { recursive: true });
    await rename(downloadPath, targetPath);
    return null;
  }
  const targetFolder = join(engineFolder, file.id);
  await rm(targetFolder, { recursive: true, force: true, maxRetries: 10, retryDelay: 200 });
  await mkdir(targetFolder);
  const { exitCode, errorOutput } = await runToEnd(
    {
      file: findSystemProgram('tar.exe'),
      arguments: ['-xf', downloadPath, `--strip-components=${file.unpack.topFolders}`],
      folder: targetFolder,
    },
    signal,
  );
  if (exitCode !== 0) return `Windows could not unpack it. ${cleanErrorDetail(errorOutput)}`;
  await rm(downloadPath);
  return null;
}

async function prepare(
  { prepare: command }: InstallPlan,
  engineFolder: string,
  job: DownloadJob,
): Promise<string | null> {
  const record = readInstallRecord(engineFolder);
  if (!command || record.isPrepared) return null;
  job.step = `Getting ${command.what}`;
  const { exitCode, errorOutput } = await runToEnd(
    describeCommand(command, engineFolder),
    job.stopper.signal,
  );
  if (exitCode !== 0) {
    return `It could not get ${command.what}. ${cleanErrorDetail(errorOutput.trim())}`;
  }
  saveInstallRecord(engineFolder, { ...record, isPrepared: true });
  return null;
}

async function findSpaceProblem(
  engineFolder: string,
  missingFiles: RecipeFile[],
): Promise<string | null> {
  const { bavail, bsize } = await statfs(engineFolder);
  const freeBytes = bavail * bsize;
  const neededBytes =
    SPARE_DISK_BYTES +
    missingFiles
      .map((file) => file.sizeBytes - readSizeBytes(findDownloadPath(engineFolder, file)))
      .reduce((sum, bytes) => sum + bytes, 0);
  return freeBytes >= neededBytes
    ? null
    : `It needs ${toGigabytes(neededBytes)} GB of free disk space, and this disk has ${toGigabytes(freeBytes)} GB.`;
}

function toGigabytes(bytes: number): string {
  return (bytes / 1e9).toFixed(1);
}

function findDownloadPath(engineFolder: string, { sha256 }: RecipeFile): string {
  return join(engineFolder, DOWNLOADS_FOLDER, `${sha256.slice(0, 16)}.part`);
}
