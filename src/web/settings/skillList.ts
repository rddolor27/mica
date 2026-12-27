import type { SettingsInfo } from '../../shared/settings.ts';
import { MAX_OWN_SKILLS, type OwnSkill } from '../../shared/skills.ts';
import { chooseFolder } from '../commands.ts';
import { createElement } from '../dom.ts';
import type { Reply } from '../requests.ts';
import { addSkillFolder, saveSkills } from './settingsRequests.ts';
import { createSkillCard, type SkillCard } from './skillCard.ts';

export type SkillList = {
  element: HTMLElement;
  hasChanged(): boolean;
  save(): Promise<Reply<unknown>>;
  check(): boolean;
  focus(): void;
};

export function createSkillList(
  info: SettingsInfo,
  updatePage: () => Promise<Reply<SettingsInfo>>,
  showNotice: (text: string) => void,
): SkillList {
  let cards: SkillCard[] = [];
  let removedNames: string[] = [];
  let createdCount = 0;
  const list = createElement('ul', { className: 'own-agents' });
  const emptyText = createElement('p', {
    className: 'quiet own-agents-empty',
    textContent:
      'You have no skills yet. Some ideas: Customer letters, Meeting notes, Weekly report.',
  });
  const problems = createElement('ul', { className: 'skill-problems', role: 'status' });
  const newButton = createButton('New skill');
  newButton.addEventListener('click', () => {
    const card = addCard(null);
    showCardCount();
    card.focus();
  });
  const addButton = createButton('Add a ready-made skill');
  addButton.title = 'Choose a folder with a SKILL.md, or a folder with several of them';
  addButton.addEventListener('click', async () => {
    addButton.disabled = true;
    await addReadyMadeSkills();
    showCardCount();
  });
  for (const skill of info.skills.skills) addCard(skill);
  showProblems(info.skills.problems);
  showCardCount();

  return {
    element: createElement(
      'div',
      {},
      emptyText,
      list,
      createElement('div', { className: 'skill-buttons' }, newButton, addButton),
      problems,
    ),
    hasChanged: () => removedNames.length > 0 || cards.some((card) => card.hasChanged()),
    async save() {
      const changedCards = cards.filter((card) => card.hasChanged());
      if (changedCards.length === 0 && removedNames.length === 0) return { ok: true, value: null };
      const drafts = changedCards.map((card) => card.readDraft());
      const reply = await saveSkills({ drafts, removedNames });
      if (!reply.ok) return reply;
      removedNames = [];
      for (const card of changedCards) card.markSaved();
      return reply;
    },
    check() {
      const names = cards.map((card) => card.readDraft().name);
      return cards.map((card) => card.check(names)).every((isUsable) => isUsable);
    },
    focus: () => cards.find((card) => card.hasProblem())?.focus(),
  };

  function addCard(skill: OwnSkill | null): SkillCard {
    createdCount += 1;
    const card = createSkillCard(`skill-${createdCount}`, skill, () => removeCard(card));
    cards.push(card);
    list.append(card.element);
    return card;
  }

  function removeCard(card: SkillCard): void {
    const { oldName, name } = card.readDraft();
    if (oldName !== undefined) removedNames.push(oldName);
    cards = cards.filter((other) => other !== card);
    card.element.remove();
    showCardCount();
    newButton.focus();
    showNotice(
      oldName === undefined
        ? `${name || 'The new skill'} is gone.`
        : `${oldName} and its files are gone for good when you press Save.`,
    );
  }

  async function addReadyMadeSkills(): Promise<void> {
    showNotice('');
    const chosen = await chooseFolder('');
    if (!chosen.ok) return showProblems([chosen.message]);
    if (chosen.value.folder === null) return;
    const added = await addSkillFolder(chosen.value.folder);
    if (!added.ok) return showProblems([added.message]);
    const { addedNames, problems: newProblems } = added.value;
    showProblems(newProblems);
    const reply = await updatePage();
    if (!reply.ok) return showProblems([reply.message]);
    for (const skill of reply.value.skills.skills) {
      if (addedNames.includes(skill.name)) addCard(skill);
    }
    if (addedNames.length === 0) return;
    showNotice(
      `Added ${addedNames.join(', ')}. Read them before you use them: an agent follows what a skill says.`,
    );
  }

  function showProblems(texts: string[]): void {
    problems.replaceChildren(
      ...texts.map((textContent) => createElement('li', { textContent })),
    );
  }

  function showCardCount(): void {
    emptyText.hidden = cards.length > 0;
    for (const button of [newButton, addButton]) button.disabled = cards.length >= MAX_OWN_SKILLS;
  }
}

function createButton(textContent: string): HTMLButtonElement {
  return createElement('button', { type: 'button', className: 'button', textContent });
}
