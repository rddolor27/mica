import { once } from 'node:events';
import { mkdirSync } from 'node:fs';
import { join, resolve } from 'node:path';
import type { TeamInfo, TeamMember } from '../shared/teamInfo.ts';
import { EngineDetector } from './engines/detection/engineDetector.ts';
import { loadEngineCatalogue } from './engines/engineCatalogue.ts';
import { EngineKeeper } from './engines/install/engineKeeper.ts';
import { describeLogProblem, EventLog } from './eventLog.ts';
import { FileInbox } from './fileInbox.ts';
import { FolderPicker } from './folderWork/folderPicker.ts';
import { loadHarnesses } from './harnesses/harnessCatalogue.ts';
import { HarnessDetector } from './harnesses/harnessDetector.ts';
import { PlanLimitBook } from './harnesses/planLimitBook.ts';
import { LiveAnswers } from './liveAnswers.ts';
import { LogoShelf } from './logoShelf.ts';
import { loadModelCatalogue } from './modelCatalogue.ts';
import { ModelChooser } from './modelChooser.ts';
import { createProviders } from './providers/index.ts';
import { RequirementsFlow } from './requirementsFlow.ts';
import { SampleCompany } from './sampleCompany.ts';
import { describeSampleProblem, loadSampleFiles } from './sampleFiles.ts';
import { SettingsStore } from './settings.ts';
import { SettingsEditor } from './settingsEditor.ts';
import {
  describeTeamProblem,
  loadSearchInstructions,
  loadTeamFiles,
  type LoadedRole,
  Team,
} from './team.ts';
import { createWebServer } from './web.ts';
import { NocaKit } from './webWork/noca/nocaKit.ts';
import { WebBrowser } from './webWork/webBrowser.ts';
import { createWebTools } from './webWork/webTools.ts';

const projectFolder = resolve(import.meta.dirname, '../..');

export type RunningServer = {
  url: string;
  followTeam(showChange: (isWorking: boolean) => void): void;
};

export async function startServer(): Promise<RunningServer> {
  const dataFolder = resolve(process.env.MICA_DATA_DIR ?? join(projectFolder, 'data'));
  const databasePath = join(dataFolder, 'harness.db');
  const port = Number(process.env.PORT ?? 4700);
  const explainSavedWork = (error: unknown) => describeLogProblem(databasePath, error);
  startOrExplain(
    () => mkdirSync(dataFolder, { recursive: true }),
    (error) => describeFolderProblem(dataFolder, error),
  );

  const rolesFolder = join(projectFolder, 'roles');
  const { teamFiles, searchInstructions } = startOrExplain(
    () => ({
      teamFiles: loadTeamFiles(rolesFolder),
      searchInstructions: loadSearchInstructions(rolesFolder),
    }),
    (error) => describeTeamProblem(rolesFolder, error),
  );
  const samplesFolder = join(projectFolder, 'samples');
  const sampleFiles = startOrExplain(
    () => loadSampleFiles(samplesFolder, teamFiles.readyTeams),
    (error) => describeSampleProblem(samplesFolder, error),
  );
  const settings = new SettingsStore(join(dataFolder, 'settings.json'));
  const logoShelf = new LogoShelf([
    join(projectFolder, 'src/web/logos'),
    join(dataFolder, 'logos'),
  ]);
  const engineCatalogue = loadEngineCatalogue();
  const engineKeeper = new EngineKeeper(join(dataFolder, 'engines'));
  const engineDetector = new EngineDetector(engineCatalogue, engineKeeper, logoShelf);
  const harnesses = loadHarnesses();
  const harnessDetector = new HarnessDetector(harnesses, logoShelf);
  const planLimitBook = new PlanLimitBook(harnesses, harnessDetector);
  const modelChooser = new ModelChooser(
    loadModelCatalogue(),
    createProviders(
      process.env.FAKE_MODEL_SCENARIO ?? 'normal',
      { ideas: sampleFiles.projects.flatMap(({ ideas }) => ideas), chats: sampleFiles.chats },
      engineCatalogue,
      engineDetector,
      harnesses,
      harnessDetector,
      planLimitBook,
    ),
    [engineDetector, harnessDetector],
    settings,
  );
  const team = new Team(teamFiles, () => settings.read().ownAgents);
  const log = startOrExplain(() => new EventLog(databasePath), explainSavedWork);
  const webKit = new NocaKit(join(dataFolder, 'tools'));
  const webBrowser = new WebBrowser(webKit, join(dataFolder, 'web-sessions'));
  const liveAnswers = new LiveAnswers();
  const fileInbox = new FileInbox();
  const flow = new RequirementsFlow(
    log,
    fileInbox,
    team,
    modelChooser,
    () => settings.read().limits,
    searchInstructions,
    { browser: webBrowser, tools: createWebTools(webBrowser, port) },
    liveAnswers,
  );
  log.subscribe((event) => webBrowser.followWork(event));
  log.subscribe((event) => liveAnswers.followWork(event));
  startOrExplain(() => flow.loadSavedGoals(), explainSavedWork);
  const sampleCompany = new SampleCompany(sampleFiles, settings, team, modelChooser, flow);

  const server = createWebServer({
    sourceFolder: join(projectFolder, 'src'),
    port,
    log,
    liveAnswers,
    fileInbox,
    flow,
    modelChooser,
    engineDetector,
    planLimitBook,
    logoShelf,
    settingsEditor: new SettingsEditor(
      settings,
      modelChooser,
      engineDetector,
      harnessDetector,
      team,
      logoShelf,
      webKit,
      sampleCompany,
    ),
    folderPicker: new FolderPicker(),
    webKit,
    sampleCompany,
    readTeamInfo,
    readMainColourId: () => settings.read().mainColour,
  });
  server.listen(port, '127.0.0.1');
  await once(server, 'listening').catch((error: NodeJS.ErrnoException) => {
    if (error.code !== 'EADDRINUSE') throw error;
    stopWithProblem(`Port ${port} is already in use. The app may already be open.`);
  });
  if (process.env.MICA_NO_DOWNLOADS === undefined) webKit.installIfMissing();
  return { url: `http://localhost:${port}`, followTeam };

  function followTeam(showChange: (isWorking: boolean) => void): void {
    let wasWorking = false;
    log.subscribe(() => {
      const isWorking = flow.isTeamWorking();
      if (isWorking !== wasWorking) showChange(isWorking);
      wasWorking = isWorking;
    });
  }

  function readTeamInfo(): TeamInfo {
    const standardRoles = team.listStandardRoles();
    const ownRoles = team.listOwnRoles();
    const allRoles = [...standardRoles, ...ownRoles.map(({ role }) => role)];
    return {
      members: [
        ...standardRoles.map(describeMember),
        ...ownRoles.map(({ role, project }) => ({ ...describeMember(role), project })),
      ],
      usesFakeModel: allRoles.some((role) => modelChooser.findRoleModel(role)?.provider.isFake),
      fakeModelLabel: modelChooser.findFakeModel().model.label,
      limits: settings.read().limits,
      mainColour: settings.read().mainColour,
      showsOffice: settings.read().showsOffice,
      modelLabels: modelChooser.listModelLabels(),
    };
  }

  function describeMember(role: LoadedRole): TeamMember {
    return {
      id: role.id,
      modelLabel: modelChooser.findRoleModel(role)?.model.label ?? null,
      mostAtOnce: modelChooser.countMostAtOnce(role),
      reportsTo: role.reportsTo,
      teamName: role.teamName,
    };
  }
}

function startOrExplain<T>(start: () => T, explain: (error: unknown) => string): T {
  try {
    return start();
  } catch (error) {
    return stopWithProblem(explain(error));
  }
}

function stopWithProblem(message: string): never {
  console.error(message);
  process.exit(1);
}

function describeFolderProblem(dataFolder: string, error: unknown): string {
  const reason = error instanceof Error ? error.message : String(error);
  return `The app cannot use the data folder ${dataFolder}: ${reason}. Check that it is a folder and that you may write in it.`;
}
