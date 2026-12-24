import type { ChildProcess } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdir, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { isPortTaken } from '../../engines/install/engineStarter.ts';
import { refuse, type Refusal } from '../../folderWork/workFolder.ts';
import { type ProgramStart, startProgram } from '../../programs.ts';
import { NocaClient } from './nocaClient.ts';
import { createServiceCertificate } from './serviceCertificate.ts';

const PORT = 8001;
const START_LIMIT_MS = 90_000;
const RETRY_DELAY_MS = 250;

export type StartedNoca = { ok: true; client: NocaClient };

export async function startNoca(
  program: ProgramStart,
  browserAddress: string,
  sessionFolder: string,
  keepTrack: (child: ChildProcess) => void,
  signal: AbortSignal,
): Promise<StartedNoca | Refusal> {
  if (await isPortTaken(`https://127.0.0.1:${PORT}`)) {
    return refuse(`Another program already uses port ${PORT}, and NOCA needs it.`);
  }
  const { certificate, privateKey } = createServiceCertificate();
  const token = randomBytes(32).toString('hex');
  const files = {
    certificate: join(sessionFolder, 'service-certificate'),
    privateKey: join(sessionFolder, 'service-key'),
    token: join(sessionFolder, 'service-token'),
  };
  const workFolder = join(sessionFolder, 'noca');
  await Promise.all([
    mkdir(workFolder),
    writeFile(files.certificate, certificate),
    writeFile(files.privateKey, privateKey),
    writeFile(files.token, token),
  ]);
  const child = startProgram({
    ...program,
    folder: workFolder,
    variables: {
      ...program.variables,
      NOCA_SERVICE_TLS_CERT_FILE: files.certificate,
      NOCA_SERVICE_TLS_KEY_FILE: files.privateKey,
      NOCA_SERVICE_AUTH_TOKEN_FILE: files.token,
      BROWSER_CDP_URL: browserAddress,
      NOCA_BROWSER_ROOT: workFolder,
      BROWSER_USER_DATA_DIR: join(workFolder, 'profile'),
      BROWSER_DOWNLOADS_PATH: join(workFolder, 'downloads'),
      BROWSER_USE_CONFIG_DIR: join(workFolder, 'config'),
      TEMP: workFolder,
      TMP: workFolder,
    },
  });
  keepTrack(child);
  let hasEnded = false;
  child.on('error', () => (hasEnded = true));
  child.on('exit', () => (hasEnded = true));
  child.stdin.end();
  child.stdout.resume();
  child.stderr.resume();

  const client = new NocaClient({ port: PORT, certificate, token });
  const lastTryMs = Date.now() + START_LIMIT_MS;
  while (!(await client.isReady())) {
    signal.throwIfAborted();
    if (hasEnded) return refuse('NOCA stopped while it was starting.');
    if (Date.now() > lastTryMs) return refuse('NOCA did not start in time.');
    await wait(RETRY_DELAY_MS, undefined, { signal });
  }
  const session = await client.startSession();
  return session.ok ? { ok: true, client } : session;
}
