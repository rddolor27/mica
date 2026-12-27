import { MAX_OWN_AGENTS, type OwnAgent } from '../../shared/ownAgents.ts';
import type { ReadyTeam } from '../../shared/readyTeams.ts';
import { createElement } from '../dom.ts';

const READY_TEAMS_TEXT =
  'Each team has a lead and agents who know their job. Add one, then change what you like.';

const listFormat = new Intl.ListFormat('en', { type: 'conjunction' });

export type ReadyTeamList = { element: HTMLElement; showRoom(agents: OwnAgent[]): void };

type FreePlace = Pick<OwnAgent, 'project'>;

export function createReadyTeamList(
  readyTeams: ReadyTeam[],
  projectNames: string[],
  addTeam: (readyTeam: ReadyTeam, place: FreePlace) => void,
): ReadyTeamList {
  const rows = readyTeams.map((readyTeam) => createReadyTeamRow(readyTeam, projectNames, addTeam));
  return {
    element: createElement(
      'section',
      { className: 'ready-teams', ariaLabel: 'Ready teams' },
      createElement('h4', { textContent: 'Ready teams' }),
      createElement('p', { className: 'quiet', textContent: READY_TEAMS_TEXT }),
      createElement('ul', { className: 'model-offers' }, ...rows.map(({ element }) => element)),
    ),
    showRoom: (agents) => rows.forEach((row) => row.showRoom(agents)),
  };
}

function createReadyTeamRow(
  readyTeam: ReadyTeam,
  projectNames: string[],
  addTeam: (readyTeam: ReadyTeam, place: FreePlace) => void,
): ReadyTeamList {
  const { name, purpose, lead, members } = readyTeam;
  let freePlace: FreePlace | null = null;
  const button = createElement('button', { type: 'button', className: 'button' });
  button.addEventListener('click', () => {
    if (freePlace) addTeam(readyTeam, freePlace);
  });
  return {
    element: createElement(
      'li',
      {},
      createElement(
        'div',
        { className: 'model-offer-text' },
        createElement(
          'p',
          { className: 'connection-name' },
          createElement('strong', { textContent: name }),
        ),
        createElement('p', { textContent: purpose }),
        createElement('p', {
          className: 'quiet',
          textContent: `${listFormat.format([lead, ...members].map((agent) => agent.name))}.`,
        }),
      ),
      createElement('div', { className: 'connection-buttons' }, button),
    ),
    showRoom(agents) {
      freePlace = findFreePlace(name, agents, projectNames);
      const hasRoom = agents.length + 1 + members.length <= MAX_OWN_AGENTS;
      button.disabled = !freePlace || !hasRoom;
      button.textContent = freePlace ? 'Add' : 'Added';
      button.ariaLabel = `${button.textContent}: ${name} team`;
    },
  };
}

function findFreePlace(
  teamName: string,
  agents: OwnAgent[],
  projectNames: string[],
): FreePlace | null {
  const takenPlaces = agents.filter(({ team }) => team?.name === teamName);
  if (takenPlaces.length === 0) return {};
  if (takenPlaces.some(({ project }) => project === undefined)) return null;
  const project = projectNames.find((name) => takenPlaces.every((agent) => agent.project !== name));
  return project === undefined ? null : { project };
}
