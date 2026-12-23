import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { TeamInfo } from '../shared/teamInfo.ts';
import { loadEngineCatalogue } from './engines/engineCatalogue.ts';
import { EngineDetector } from './engines/engineDetector.ts';
import { EventLog } from './eventLog.ts';
import { loadModelCatalogue } from './modelCatalogue.ts';
import { ModelChooser } from './modelChooser.ts';
import { createProviders } from './providers/index.ts';
import { RequirementsFlow } from './requirementsFlow.ts';
import { SettingsStore } from './settings.ts';
import { SettingsEditor } from './settingsEditor.ts';
import { loadSearchInstructions, loadTeam } from './team.ts';
import { createWebServer } from './web.ts';

const projectFolder = resolve(import.meta.dirname, '../..');
const dataFolder = resolve(process.env.HARNESS_DATA_DIR ?? join(projectFolder, 'data'));
const port = Number(process.env.PORT ?? 4700);

mkdirSync(dataFolder, { recursive: true });

const settings = new SettingsStore(join(dataFolder, 'settings.json'));
const engineCatalogue = loadEngineCatalogue(join(projectFolder, 'engines', 'engines.json'));
const engineDetector = new EngineDetector(engineCatalogue);
const modelChooser = new ModelChooser(
  loadModelCatalogue(join(projectFolder, 'models')),
  createProviders(process.env.FAKE_MODEL_SCENARIO ?? 'normal', engineCatalogue, engineDetector),
  engineDetector,
  settings,
);
const rolesFolder = join(projectFolder, 'roles');
const team = loadTeam(rolesFolder);
const log = new EventLog(join(dataFolder, 'harness.db'));
const flow = new RequirementsFlow(
  log,
  team,
  modelChooser,
  () => settings.read().limits,
  loadSearchInstructions(rolesFolder),
);
flow.loadSavedGoals();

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
