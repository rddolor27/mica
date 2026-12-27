import { resolve } from 'node:path';
import { setTimeout as wait } from 'node:timers/promises';
import { startServer } from '../src/server/startServer.ts';
import type { SampleState } from '../src/shared/sampleCompany.ts';

const REFRESH_DELAY_MS = 500;

process.env.MICA_DATA_DIR = resolve(import.meta.dirname, '../sample-data');
process.env.MICA_NO_DOWNLOADS = 'yes';
process.env.FAKE_MODEL_SCENARIO = 'normal';
process.env.PORT ??= '4701';
process.once('SIGINT', () => process.exit());

const { url } = await startServer();
const sampleAddress = `${url}/api/sample`;
console.log(`The sample company is running. Open ${url}`);
if ((await readSampleState()) === 'none') await loadSample();
console.log('Press Ctrl+C to stop it.');

async function loadSample(): Promise<void> {
  const response = await fetch(sampleAddress, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', Origin: url },
    body: JSON.stringify({ action: 'load' }),
  });
  if (!response.ok) {
    const { message } = (await response.json()) as { message: string };
    return console.error(message);
  }
  console.log('Its agents start now. You can already watch them.');
  while ((await readSampleState()) === 'atWork') await wait(REFRESH_DELAY_MS);
  console.log('The sample is ready.');
}

async function readSampleState(): Promise<SampleState> {
  const response = await fetch(sampleAddress);
  const { state } = (await response.json()) as { state: SampleState };
  return state;
}
