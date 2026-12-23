import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { TeamInfo } from '../shared/teamInfo.ts';
import { EngineDetector } from './engines/detection/engineDetector.ts';
import { loadEngineCatalogue } from './engines/engineCatalogue.ts';
import { describeLogProblem, EventLog } from './eventLog.ts';
import { loadModelCatalogue } from './modelCatalogue.ts';
import { ModelChooser } from './modelChooser.ts';
import { createProviders } from './providers/index.ts';
import { RequirementsFlow } from './requirementsFlow.ts';
import { SettingsStore } from './settings.ts';
import { SettingsEditor } from './settingsEditor.ts';
import { describeTeamProblem, loadSearchInstructions, loadTeam } from './team.ts';
import { createWebServer } from './web.ts';

const projectFolder = resolve(import.meta.dirname, '../..');
const dataFolder = resolve(process.env.HARNESS_DATA_DIR ?? join(projectFolder, 'data'));
const databasePath = join(dataFolder, 'harness.db');
const port = Number(process.env.PORT ?? 4700);

startOrExplain(() => mkdirSync(dataFolder, { recursive: true }), describeFolderProblem);

const settings = new SettingsStore(join(dataFolder, 'settings.json'));
const engineCatalogue = loadEngineCatalogue();
const engineDetector = new EngineDetector(engineCatalogue);
const modelChooser = new ModelChooser(
  loadModelCatalogue(),
  createProviders(process.env.FAKE_MODEL_SCENARIO ?? 'normal', engineCatalogue, engineDetector),
  engineDetector,
  settings,
);
const rolesFolder = join(projectFolder, 'roles');
const { team, searchInstructions } = startOrExplain(
  () => ({
    team: loadTeam(rolesFolder),
    searchInstructions: loadSearchInstructions(rolesFolder),
  }),
  (error) => describeTeamProblem(rolesFolder, error),
);
const log = startOrExplain(() => new EventLog(databasePath), describeSavedWorkProblem);
const flow = new RequirementsFlow(
  log,
  team,
  modelChooser,
  () => settings.read().limits,
  searchInstructions,
);
startOrExplain(() => flow.loadSavedGoals(), describeSavedWorkProblem);

function startOrExplain<T>(start: () => T, explain: (error: unknown) => string): T {
  try {
    return start();
  } catch (error) {
    console.error(explain(error));
    process.exit(1);
  }
}

function describeFolderProblem(error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error);
  return `The app cannot use the data folder ${dataFolder}: ${reason}. Check that it is a folder and that you may write in it.`;
}

function describeSavedWorkProblem(error: unknown): string {
  return describeLogProblem(databasePath, error);
}

function readTeamInfo(): TeamInfo {
  const roles = [...team.values()].map((role) => ({
    role,
    chosen: modelChooser.findRoleModel(role),
  }));
  return {
    members: roles.map(({ role, chosen }) => ({
      id: role.id,
      title: role.title,
      modelLabel: chosen?.model.label ?? null,
    })),
    mostAtOnce: flow.readMostAgentsAtOnce(),
    usesFakeModel: roles.some(({ chosen }) => chosen?.provider.isFake),
    limits: settings.read().limits,
  };
}

const server = createWebServer({
  sourceFolder: join(projectFolder, 'src'),
  port,
  log,
  flow,
  modelChooser,
  settingsEditor: new SettingsEditor(settings, modelChooser, engineDetector, team),
  readTeamInfo,
});

server.on('error', (error: NodeJS.ErrnoException) => {
  if (error.code !== 'EADDRINUSE') throw error;
  console.error(`Port ${port} is already in use. The app may already be open.`);
  process.exit(1);
});

server.listen(port, '127.0.0.1', () => {
  console.log(`Agent harness is running. Open http://localhost:${port}`);
});
