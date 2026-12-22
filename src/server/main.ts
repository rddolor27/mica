import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { TeamInfo } from '../shared/teamInfo.ts';
import { EventLog } from './eventLog.ts';
import type { ModelProvider } from './model.ts';
import { createFakeProvider } from './providers/fake.ts';
import { RequirementsFlow } from './requirementsFlow.ts';
import { loadTeam } from './team.ts';
import { createWebServer } from './web.ts';

const projectFolder = resolve(import.meta.dirname, '../..');
const dataFolder = resolve(process.env.HARNESS_DATA_DIR ?? join(projectFolder, 'data'));
const port = Number(process.env.PORT ?? 4700);

mkdirSync(dataFolder, { recursive: true });

const providers = new Map<string, ModelProvider>([
  ['fake', createFakeProvider(process.env.FAKE_MODEL_SCENARIO ?? 'normal')],
]);
const team = loadTeam(join(projectFolder, 'roles'));
const log = new EventLog(join(dataFolder, 'harness.db'));
const flow = new RequirementsFlow(log, team, providers);
flow.loadSavedGoals();

const teamInfo: TeamInfo = {
  members: [
    { id: 'orchestrator', title: 'Orchestrator' },
    ...[...team.values()].map(({ id, title }) => ({ id, title })),
  ],
  usesFakeModel: [...team.values()].some((role) => providers.get(role.provider)?.isFake),
};

const server = createWebServer({
  sourceFolder: join(projectFolder, 'src'),
  port,
  log,
  flow,
  teamInfo,
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`Port ${port} is already in use. The app may already be open.`);
  process.exit(1);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Agent harness is running. Open http://localhost:${port}`);
});
