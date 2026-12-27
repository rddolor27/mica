import { setTimeout as wait } from 'node:timers/promises';
import { createOwnAgentId } from '../shared/agents.ts';
import type { RoleId, TaskDoer } from '../shared/events.ts';
import { findOpenApproval, type GoalView } from '../shared/goalView.ts';
import { MAX_OWN_AGENTS, type OwnAgent } from '../shared/ownAgents.ts';
import { createTeamAgents, type ReadyAgent } from '../shared/readyTeams.ts';
import { SAMPLE_AT_WORK_TEXT, type SampleState } from '../shared/sampleCompany.ts';
import { refuse, type Refusal } from './folderWork/workFolder.ts';
import type { ModelChooser } from './modelChooser.ts';
import type { CommandResult, RequirementsFlow } from './requirementsFlow.ts';
import type { SampleFiles, SampleIdea, SampleProject } from './sampleFiles.ts';
import type { SettingsStore } from './settings.ts';
import type { Team } from './team.ts';

const OWNER_PAUSE_MS = 800;

export class SampleCompany {
  readonly #files: SampleFiles;
  readonly #settings: SettingsStore;
  readonly #team: Team;
  readonly #modelChooser: ModelChooser;
  readonly #flow: RequirementsFlow;
  readonly #playedGoalIds = new Set<string>();

  constructor(
    files: SampleFiles,
    settings: SettingsStore,
    team: Team,
    modelChooser: ModelChooser,
    flow: RequirementsFlow,
  ) {
    this.#files = files;
    this.#settings = settings;
    this.#team = team;
    this.#modelChooser = modelChooser;
    this.#flow = flow;
  }

  readState(): SampleState {
    const sampleGoals = this.#flow.listGoals().filter(({ isSample }) => isSample);
    if (sampleGoals.length === 0) return 'none';
    const isAtWork =
      this.#playedGoalIds.size > 0 || sampleGoals.some(({ stage }) => stage === 'working');
    return isAtWork ? 'atWork' : 'loaded';
  }

  load(): { ok: true; goalId: string } | Refusal {
    if (this.readState() !== 'none') return refuse('The sample is already here.');
    const added = this.#addTeams();
    if (!added.ok) return refuse(`The teams of the sample can't be added. ${added.message}`);
    for (const { question } of this.#files.chats.toReversed()) this.#flow.startSampleChat(question);
    const goalIds = this.#files.projects
      .flatMap(({ name, ideas }) => ideas.map((idea) => ({ project: name, idea })))
      .toReversed()
      .map(({ project, idea }) => this.#startIdea(project, idea));
    return { ok: true, goalId: goalIds.at(-1) ?? '' };
  }

  remove(): CommandResult {
    if (this.readState() === 'atWork') return refuse(SAMPLE_AT_WORK_TEXT);
    const removed = this.#flow.removeSampleGoals();
    return removed.ok ? this.#removeUnusedTeams() : removed;
  }

  #addTeams(): CommandResult {
    const newAgents = this.#files.projects
      .filter((project) => !this.#hasTeam(project))
      .flatMap((project) => this.#createAgents(project));
    const ownAgents = [...this.#settings.read().ownAgents, ...newAgents];
    return ownAgents.length > MAX_OWN_AGENTS
      ? refuse(`They have ${newAgents.length} agents, and you can have ${MAX_OWN_AGENTS} in all.`)
      : this.#settings.change({ ownAgents, showsOffice: true });
  }

  #hasTeam({ name, team }: SampleProject): boolean {
    const authorIds: RoleId[] = this.#team.listAuthors(name).map(({ id }) => id);
    return [team.lead, ...team.members].every((agent) =>
      authorIds.includes(createOwnAgentId(agent.name)),
    );
  }

  #createAgents({ name, team }: SampleProject): OwnAgent[] {
    const writer = this.#team.findRole('writer', name);
    if (!writer) throw new Error('The team has no writer');
    const { lead, members } = createTeamAgents(
      team,
      this.#modelChooser.readRoleModelId(writer),
      name,
    );
    return [lead, ...members];
  }

  #removeUnusedTeams(): CommandResult {
    const { ownAgents } = this.#settings.read();
    const usedProjects = this.#flow
      .listGoals()
      .filter(({ isDeleted }) => !isDeleted)
      .map(({ project }) => project);
    const unusedAgents = this.#files.projects
      .filter(({ name }) => !usedProjects.includes(name))
      .flatMap((project) => findUnchangedTeam(project, ownAgents));
    return unusedAgents.length === 0
      ? { ok: true }
      : this.#settings.change({
          ownAgents: ownAgents.filter((agent) => !unusedAgents.includes(agent)),
        });
  }

  #startIdea(project: string, idea: SampleIdea): string {
    const goalId = this.#flow.startSampleIdea(idea.text, project);
    this.#playedGoalIds.add(goalId);
    this.#playOwner(goalId, idea)
      .catch((error: unknown) => console.error('The sample stopped early:', error))
      .finally(() => this.#playedGoalIds.delete(goalId));
    return goalId;
  }

  async #playOwner(goalId: string, idea: SampleIdea): Promise<void> {
    while (true) {
      await wait(OWNER_PAUSE_MS);
      const goal = this.#flow.listGoals().find(({ id }) => id === goalId);
      if (goal?.stage === 'working') continue;
      if (!goal || goal.stage === idea.stopsAt || !this.#takeOwnerStep(goal, idea).ok) return;
    }
  }

  #takeOwnerStep(goal: GoalView, { answers, ownerResults }: SampleIdea): CommandResult {
    const { id: goalId, stage, pendingQuestions, plan, planVersion, waitingTaskId } = goal;
    const approval = findOpenApproval(goal);
    if (approval) {
      const { subject, version, planTaskId } = approval;
      return this.#flow.answerApproval(goalId, subject, version, true, '', planTaskId);
    }
    if (pendingQuestions) {
      return this.#flow.answerQuestions(goalId, pendingQuestions.callId, answers, '');
    }
    if (stage === 'approved') return this.#flow.startPlan(goalId);
    if (stage === 'planned' && plan) {
      const choices = plan.tasks.map(({ id, worker }) => ({
        planTaskId: id,
        doer: worker as TaskDoer,
      }));
      return this.#flow.startWork(goalId, planVersion, choices);
    }
    const result = ownerResults.find(({ taskId }) => taskId === waitingTaskId);
    return result
      ? this.#flow.deliverOwnerTask(goalId, result.taskId, result.text)
      : refuse('The rest is for the owner.');
  }
}

function findUnchangedTeam({ name, team }: SampleProject, ownAgents: OwnAgent[]): OwnAgent[] {
  const readyAgents = [team.lead, ...team.members];
  const placedAgents = ownAgents.filter(
    (agent) => agent.project === name && agent.team?.name === team.name,
  );
  const isUnchanged =
    placedAgents.length === readyAgents.length &&
    placedAgents.every((agent) => readyAgents.some((readyAgent) => hasSameJob(agent, readyAgent)));
  return isUnchanged ? placedAgents : [];
}

function hasSameJob(agent: ReadyAgent, readyAgent: ReadyAgent): boolean {
  return (
    agent.name === readyAgent.name &&
    agent.job === readyAgent.job &&
    agent.instructions === readyAgent.instructions &&
    agent.canSearchWeb === readyAgent.canSearchWeb
  );
}
