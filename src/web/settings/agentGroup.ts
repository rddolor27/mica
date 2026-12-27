import type { OwnAgent } from '../../shared/ownAgents.ts';
import type { ProviderInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { type CardPlace, createOwnAgentCard, type OwnAgentCard } from './ownAgentCard.ts';

export type AgentForm = {
  projectNames: string[];
  readProviders(): ProviderInfo[];
  createId(): string;
  createBlankAgent(): OwnAgent;
  announceChange(notice: string): void;
};

export type AgentGroup = {
  element: HTMLElement;
  listCards(): OwnAgentCard[];
  showRoom(hasRoom: boolean): void;
  focus(): void;
};

export function createAgentGroup(
  agents: OwnAgent[],
  addLabel: string,
  createPlace: (id: string, agent: OwnAgent) => CardPlace,
  form: AgentForm,
): AgentGroup {
  let cards: OwnAgentCard[] = [];
  const list = createElement('ul', { className: 'own-agents' });
  const addButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: addLabel,
  });
  addButton.addEventListener('click', () => {
    const card = addCard(form.createBlankAgent());
    form.announceChange('');
    card.focus();
  });
  for (const agent of agents) addCard(agent);

  return {
    element: createElement('div', {}, list, addButton),
    listCards: () => cards,
    showRoom(hasRoom) {
      addButton.disabled = !hasRoom;
    },
    focus: () => addButton.focus(),
  };

  function addCard(agent: OwnAgent): OwnAgentCard {
    const id = form.createId();
    const card = createOwnAgentCard(id, agent, createPlace(id, agent), form.readProviders(), () =>
      removeCard(card),
    );
    cards.push(card);
    list.append(card.element);
    return card;
  }

  function removeCard(card: OwnAgentCard): void {
    const { name } = card.readAgent();
    cards = cards.filter((other) => other !== card);
    card.element.remove();
    form.announceChange(`${name || 'The new agent'} is gone when you press Save.`);
    addButton.focus();
  }
}
