import {
  createSkillName,
  findSkillNameProblem,
  MAX_SKILL_DESCRIPTION_LENGTH,
  MAX_SKILL_INSTRUCTIONS_LENGTH,
  MAX_SKILL_NAME_LENGTH,
  type OwnSkill,
  type SkillDraft,
} from '../../shared/skills.ts';
import { createElement } from '../dom.ts';
import { createTextField } from './textField.ts';

const MAX_SHOWN_FILES = 10;

export type SkillCard = {
  element: HTMLElement;
  readDraft(): SkillDraft;
  hasChanged(): boolean;
  markSaved(): void;
  check(allNames: string[]): boolean;
  hasProblem(): boolean;
  focus(): void;
};

export function createSkillCard(id: string, skill: OwnSkill | null, remove: () => void): SkillCard {
  let savedName = skill?.name;
  const name = createTextField(
    `${id}-name`,
    'Name',
    '',
    createElement('input', {
      type: 'text',
      maxLength: MAX_SKILL_NAME_LENGTH,
      placeholder: 'Customer letters',
      value: skill?.name ?? '',
    }),
  );
  const description = createTextField(
    `${id}-description`,
    'When should it be used?',
    'Agents read this to choose the skill by themselves.',
    createElement('textarea', {
      rows: 2,
      maxLength: MAX_SKILL_DESCRIPTION_LENGTH,
      placeholder: 'For every letter or email to a customer.',
      value: skill?.description ?? '',
    }),
  );
  const instructions = createTextField(
    `${id}-instructions`,
    'How is the work done?',
    'Explain it as you would to a new colleague.',
    createElement('textarea', {
      rows: 8,
      maxLength: MAX_SKILL_INSTRUCTIONS_LENGTH,
      placeholder:
        'Start with "Dear" and the full name. Use short sentences. Say what happens next, and when.',
      value: skill?.instructions ?? '',
    }),
  );
  const title = createElement('span', { className: 'own-agent-name' });
  const summaryText = createElement('span', { className: 'own-agent-job' });
  const removeButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: 'Remove this skill',
  });
  removeButton.addEventListener('click', remove);
  const card = createElement(
    'details',
    { className: 'own-agent', open: skill === null },
    createElement(
      'summary',
      {},
      createElement('span', { className: 'own-agent-text' }, title, summaryText),
    ),
    createElement(
      'div',
      { className: 'own-agent-fields' },
      name.element,
      description.element,
      instructions.element,
      ...(skill ? describeReadyMadeParts(skill) : []),
      removeButton,
    ),
  );
  const fields = [name, description, instructions];
  card.addEventListener('input', showSummary);
  showSummary();
  let savedText = JSON.stringify(readDraft());

  return {
    element: createElement('li', {}, card),
    readDraft,
    hasChanged,
    markSaved() {
      savedName = readDraft().name;
      savedText = JSON.stringify(readDraft());
    },
    check(allNames) {
      if (!hasChanged()) return true;
      const draft = readDraft();
      name.showProblem(findSkillNameProblem(draft.name, allNames));
      description.showProblem(draft.description === '' ? 'Say when it should be used.' : null);
      instructions.showProblem(draft.instructions === '' ? 'Say how the work is done.' : null);
      return !hasProblem();
    },
    hasProblem,
    focus() {
      card.open = true;
      (fields.find((field) => !field.check()) ?? name).focus();
      card.scrollIntoView({ block: 'nearest' });
    },
  };

  function readDraft(): SkillDraft {
    return {
      oldName: savedName,
      name: createSkillName(name.readText()),
      description: description.readText(),
      instructions: instructions.readText(),
    };
  }

  function hasChanged(): boolean {
    return savedName === undefined || JSON.stringify(readDraft()) !== savedText;
  }

  function hasProblem(): boolean {
    return fields.some((field) => !field.check());
  }

  function showSummary(): void {
    const { name: newName } = readDraft();
    title.textContent = newName || 'New skill';
    summaryText.textContent = newName && `You start it with /${newName}`;
  }
}

function describeReadyMadeParts({ otherFiles, startsOnlyByOwner }: OwnSkill): HTMLElement[] {
  const shownFiles = otherFiles.slice(0, MAX_SHOWN_FILES).join(', ');
  const moreCount = otherFiles.length - MAX_SHOWN_FILES;
  return [
    ...(startsOnlyByOwner
      ? ["Only you can start this skill. Agents don't choose it by themselves."]
      : []),
    ...(otherFiles.length > 0
      ? [`It also has these files: ${shownFiles}${moreCount > 0 ? `, and ${moreCount} more` : ''}.`]
      : []),
  ].map((textContent) => createElement('p', { className: 'quiet', textContent }));
}
