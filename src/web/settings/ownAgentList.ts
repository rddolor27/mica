import { listTeamMembers, MAX_OWN_AGENTS, type OwnAgent } from '../../shared/ownAgents.ts';
import { FIRST_PROJECT } from '../../shared/projects.ts';
import { createTeamAgents, type TeamAgents } from '../../shared/readyTeams.ts';
import type { ProviderInfo, SettingsInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { type AgentForm, type AgentGroup, createAgentGroup } from './agentGroup.ts';
import type { CardPlace, OwnAgentCard } from './ownAgentCard.ts';
import { createOwnTeam } from './ownTeam.ts';
import { createPlaceChoice } from './placeChoice.ts';
import { createReadyTeamList } from './readyTeamList.ts';

export type OwnAgentList = {
  element: HTMLElement;
  readAgents(): OwnAgent[];
  showProviders(providers: ProviderInfo[]): void;
  check(): boolean;
  focus(): void;
};

export function createOwnAgentList(
  info: SettingsInfo,
  knownProjects: string[],
  showNotice: (text: string) => void,
): OwnAgentList {
  const projectNames = knownProjects.length > 0 ? knownProjects : [FIRST_PROJECT];
  const writerModelId = info.roles.find(({ id }) => id === 'writer')?.modelId ?? '';
  let { providers } = info;
  let createdCount = 0;
  let teams: AgentGroup[] = [];
  const form: AgentForm = {
    projectNames,
    readProviders: () => providers,
    createId() {
      createdCount += 1;
      return `own-agent-${createdCount}`;
    },
    createBlankAgent: () => ({
      name: '',
      job: '',
      instructions: '',
      modelId: writerModelId,
      canSearchWeb: false,
    }),
    announceChange(notice) {
      showRoom();
      showNotice(notice);
    },
  };
  const singleAgents = createAgentGroup(
    info.ownAgents.filter(({ team }) => !team),
    'New agent',
    (id, { project }) => createSinglePlace(id, project, projectNames),
    form,
  );
  singleAgents.element.className = 'single-agents';
  const teamList = createElement('div', {});
  const readyTeams = createReadyTeamList(info.readyTeams, projectNames, (readyTeam, { project }) => {
    const team = addTeam(readyTeam.name, createTeamAgents(readyTeam, writerModelId, project));
    form.announceChange(
      `The ${readyTeam.name} team joins when you press Save. Choose where it works.`,
    );
    team.element.scrollIntoView({ block: 'nearest' });
    team.focus();
  });
  const emptyText = createElement('p', {
    className: 'quiet own-agents-empty',
    textContent:
      'You have no agents of your own yet. Add a ready team below, or make one agent with a role that you write.',
  });
  for (const agent of info.ownAgents) {
    if (!agent.team?.isLead) continue;
    addTeam(agent.team.name, { lead: agent, members: listTeamMembers(agent, info.ownAgents) });
  }
  const element = createElement(
    'div',
    {},
    emptyText,
    singleAgents.element,
    teamList,
    readyTeams.element,
  );
  element.addEventListener('input', showRoom);
  showRoom();

  return {
    element,
    readAgents,
    showProviders(newProviders) {
      providers = newProviders;
      for (const card of listCards()) card.showProviders(providers);
    },
    check() {
      const cards = listCards();
      const agents = readAgents();
      return cards
        .map((card, index) => card.check(agents[index] as OwnAgent, agents))
        .every((isUsable) => isUsable);
    },
    focus: () => listCards().find((card) => card.hasProblem())?.focus(),
  };

  function listCards(): OwnAgentCard[] {
    return [singleAgents, ...teams].flatMap((group) => group.listCards());
  }

  function readAgents(): OwnAgent[] {
    return listCards().map((card) => card.readAgent());
  }

  function addTeam(name: string, agents: TeamAgents): AgentGroup {
    const team = createOwnTeam(name, agents, form, () => {
      teams = teams.filter((other) => other !== team);
      team.element.remove();
      form.announceChange(`The ${name} team is gone when you press Save.`);
      singleAgents.focus();
    });
    teams.push(team);
    teamList.append(team.element);
    return team;
  }

  function showRoom(): void {
    const agents = readAgents();
    emptyText.hidden = agents.length > 0;
    for (const group of [singleAgents, ...teams]) group.showRoom(agents.length < MAX_OWN_AGENTS);
    readyTeams.showRoom(agents);
  }
}

function createSinglePlace(
  id: string,
  project: string | undefined,
  projectNames: string[],
): CardPlace {
  const place = createPlaceChoice(`${id}-place`, 'Where does it work?', project, projectNames);
  return {
    field: place.element,
    describe: place.describe,
    read: () => ({ project: place.readProject() }),
  };
}
