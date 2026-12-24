import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdir, rename, rm, statfs, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { cleanErrorDetail } from '../../providers/shared/answerParts.ts';
import { findSystemProgram, readPassedVariables, runToEnd } from '../../programs.ts';
import type { InstallRecipe, RecipeFile } from '../engine.ts';
import { downloadFile, findDownloadDamage, readFileName, readSizeBytes } from './downloadFile.ts';
import type { FolderBin } from './folderBin.ts';
import { hasFile, readInstallRecord, saveInstallRecord } from './installRecord.ts';
import { describeCommand } from './recipeCommand.ts';

const DOWNLOADS_FOLDER = 'downloads';
const SPARE_DISK_BYTES = 3_000_000_000;

type InstallJob = {
  stopper: AbortController;
  step: string;
  canPause: boolean;
  ending: Promise<void>;
};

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
  readonly #jobs = new Map<string, InstallJob>();
  readonly #problems = new Map<string, string>();
  readonly #handedOver = new Set<string>();
  readonly #bin: FolderBin;

  constructor(bin: FolderBin) {
    this.#bin = bin;
  }

  readProgress(recipe: InstallRecipe, engineFolder: string): InstallProgress {
    const job = this.#jobs.get(engineFolder);
    const record = readInstallRecord(engineFolder);
    const missingFiles = recipe.files.filter((file) => !hasFile(record, file));
    const doneBytes = recipe.files
      .map((file) =>
        missingFiles.includes(file)
          ? readSizeBytes(findDownloadPath(engineFolder, file))
          : file.sizeBytes,
      )
      .reduce((sum, bytes) => sum + bytes, 0);
    return {
      isWorking: job !== undefined,
      isComplete:
        recipe.start !== undefined &&
        missingFiles.length === 0 &&
        (recipe.prepare === undefined || record.isPrepared),
      isHandedOver: this.#handedOver.has(engineFolder),
      step: job?.step ?? '',
      canPause: job?.canPause ?? false,
      problem: this.#problems.get(engineFolder) ?? '',
      missingFiles,
      doneBytes,
    };
  }

  install(recipe: InstallRecipe, engineFolder: string): void {
    this.#problems.delete(engineFolder);
    this.#handedOver.delete(engineFolder);
    const job: InstallJob = {
      stopper: new AbortController(),
      step: 'Starting',
      canPause: true,
      ending: Promise.resolve(),
    };
    this.#jobs.set(engineFolder, job);
    job.ending = this.#installAll(recipe, engineFolder, job)
      .catch((error: unknown) => {
        if (job.stopper.signal.aborted) return null;
        console.error(error);
        return `It could not finish: ${error instanceof Error ? error.message : String(error)}`;
      })
      .then((problem) => {
        this.#jobs.delete(engineFolder);
        if (problem !== null) this.#problems.set(engineFolder, problem);
      });
  }

  async pause(engineFolder: string): Promise<void> {
    const job = this.#jobs.get(engineFolder);
    job?.stopper.abort();
    await job?.ending;
  }

  async remove(engineFolder: string): Promise<string | null> {
    this.#problems.delete(engineFolder);
    const problem = await this.#bin.moveIn(engineFolder);
    if (problem !== null) return problem;
    const leftover = await this.#bin.empty();
    if (leftover !== null) this.#problems.set(engineFolder, leftover);
    return null;
  }

  async #installAll(
    recipe: InstallRecipe,
    engineFolder: string,
    job: InstallJob,
  ): Promise<string | null> {
    const { missingFiles } = this.readProgress(recipe, engineFolder);
    await mkdir(join(engineFolder, DOWNLOADS_FOLDER), { recursive: true });
    await saveNotes(recipe, engineFolder);
    const problem =
      (await findSpaceProblem(engineFolder, missingFiles)) ??
      (await installFiles(missingFiles, engineFolder, job)) ??
      (await prepare(recipe, engineFolder, job));
    return problem ?? this.#runInstaller(recipe, engineFolder, job);
  }

  async #runInstaller(
    { files: [installer], silentInstall }: InstallRecipe,
    engineFolder: string,
    job: InstallJob,
  ): Promise<string | null> {
    if (!installer || !silentInstall) return null;
    job.stopper.signal.throwIfAborted();
    job.step = `Running ${installer.what}, without a window`;
    job.canPause = false;
    const child = spawn(findFilePath(engineFolder, installer), silentInstall.arguments, {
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
  { notes = [] }: InstallRecipe,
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
  job: InstallJob,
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
    const targetPath = findFilePath(engineFolder, file);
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
  recipe: InstallRecipe,
  engineFolder: string,
  job: InstallJob,
): Promise<string | null> {
  const record = readInstallRecord(engineFolder);
  if (!recipe.prepare || record.isPrepared) return null;
  job.step = `Getting ${recipe.prepare.what}`;
  const { exitCode, errorOutput } = await runToEnd(
    describeCommand(recipe.prepare, engineFolder),
    job.stopper.signal,
  );
  if (exitCode !== 0) {
    return `It could not get ${recipe.prepare.what}. ${cleanErrorDetail(errorOutput.trim())}`;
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

function findFilePath(engineFolder: string, file: RecipeFile): string {
  return join(engineFolder, file.place ?? join(file.id, readFileName(file)));
}
