import type { TeamAgents } from '../../shared/readyTeams.ts';
import { createElement } from '../dom.ts';
import { type AgentForm, type AgentGroup, createAgentGroup } from './agentGroup.ts';
import { type CardPlace, createOwnAgentCard } from './ownAgentCard.ts';
import { createPlaceChoice } from './placeChoice.ts';

export function createOwnTeam(
  name: string,
  { lead, members }: TeamAgents,
  form: AgentForm,
  remove: () => void,
): AgentGroup {
  const id = form.createId();
  const place = createPlaceChoice(
    `${id}-place`,
    'Where does the team work?',
    lead.project,
    form.projectNames,
  );
  const leadCard = createOwnAgentCard(id, lead, createTeamPlace(true), form.readProviders(), null);
  const memberGroup = createAgentGroup(
    members,
    'New agent in this team',
    () => createTeamPlace(false),
    form,
  );
  memberGroup.element.className = 'own-team-members';
  leadCard.element.append(memberGroup.element);
  const removeButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Remove this team',
  });
  removeButton.addEventListener('click', remove);

  return {
    element: createElement(
      'section',
      { className: 'own-team', ariaLabel: `${name} team` },
      createElement(
        'div',
        { className: 'own-team-head' },
        createElement('h4', { textContent: `${name} team` }),
        removeButton,
      ),
      place.element,
      createElement('ul', { className: 'own-agents' }, leadCard.element),
    ),
    listCards: () => [leadCard, ...memberGroup.listCards()],
    showRoom: memberGroup.showRoom,
    focus: place.focus,
  };

  function createTeamPlace(isLead: boolean): CardPlace {
    return {
      field: null,
      describe: () => (isLead ? 'Leads the team' : 'Reports to the lead'),
      read: () => ({ project: place.readProject(), team: { name, isLead } }),
    };
  }
}
