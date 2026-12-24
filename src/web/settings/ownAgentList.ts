import { MAX_OWN_AGENTS, type OwnAgent } from '../../shared/ownAgents.ts';
import type { ProviderInfo, SettingsInfo } from '../../shared/settings.ts';
import { createElement } from '../dom.ts';
import { createOwnAgentCard, type OwnAgentCard } from './ownAgentCard.ts';

export type OwnAgentList = {
  element: HTMLElement;
  readAgents(): OwnAgent[];
  showProviders(providers: ProviderInfo[]): void;
  check(): boolean;
  focus(): void;
};

export function createOwnAgentList(
  info: SettingsInfo,
  projectNames: string[],
  showNotice: (text: string) => void,
): OwnAgentList {
  let { providers } = info;
  let cards: OwnAgentCard[] = [];
  let createdCount = 0;
  const list = createElement('ul', { className: 'own-agents' });
  const emptyText = createElement('p', {
    className: 'quiet own-agents-empty',
    textContent:
      'You have no agents of your own yet. Some ideas: Market researcher, Marketing planner, Legal reader.',
  });
  const addButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'New agent',
  });
  addButton.addEventListener('click', () => {
    const card = addCard(createBlankAgent(info));
    showCardCount();
    card.focus();
  });
  for (const agent of info.ownAgents) addCard(agent);
  showCardCount();

  return {
    element: createElement('div', {}, emptyText, list, addButton),
    readAgents,
    showProviders(newProviders) {
      providers = newProviders;
      for (const card of cards) card.showProviders(providers);
    },
    check() {
      const agents = readAgents();
      return cards
        .map((card, index) => card.check(agents[index] as OwnAgent, agents))
        .every((isUsable) => isUsable);
    },
    focus: () => cards.find((card) => card.hasProblem())?.focus(),
  };

  function readAgents(): OwnAgent[] {
    return cards.map((card) => card.readAgent());
  }

  function addCard(agent: OwnAgent): OwnAgentCard {
    createdCount += 1;
    const card = createOwnAgentCard(
      `own-agent-${createdCount}`,
      agent,
      projectNames,
      providers,
      () => removeCard(card),
    );
    cards.push(card);
    list.append(card.element);
    return card;
  }

  function removeCard(card: OwnAgentCard): void {
    const { name } = card.readAgent();
    cards = cards.filter((other) => other !== card);
    card.element.remove();
    showCardCount();
    addButton.focus();
    showNotice(`${name || 'The new agent'} is gone when you press Save.`);
  }

  function showCardCount(): void {
    emptyText.hidden = cards.length > 0;
    addButton.disabled = cards.length >= MAX_OWN_AGENTS;
  }
}

function createBlankAgent({ roles }: SettingsInfo): OwnAgent {
  return {
    name: '',
    job: '',
    instructions: '',
    modelId: roles.find(({ id }) => id === 'writer')?.modelId ?? '',
    canSearchWeb: false,
  };
}
