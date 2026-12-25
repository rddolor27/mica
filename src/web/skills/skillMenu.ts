import type { SkillChoice } from '../../shared/skills.ts';
import { createElement } from '../dom.ts';
import { request } from '../requests.ts';

const TYPED_NAME = /^\/([a-z0-9-]*)$/i;
const CHOSEN_NAME = /^\/[a-z0-9-]*(?:\s+|$)/i;

const NO_SKILLS_TEXT = 'You have no skills yet. A skill says once how you want a kind of work done.';

export type SkillMenu = { list: HTMLElement; button: HTMLButtonElement };

export function createSkillMenu(
  input: HTMLTextAreaElement,
  readFolder: () => string = () => '',
): SkillMenu {
  let isOpen = false;
  let choices: SkillChoice[] | null = null;
  let problem = '';
  let rows: HTMLElement[] = [];
  let activeIndex = 0;

  const note = createElement('p', { className: 'quiet' });
  const options = createElement('ul', {
    id: `${input.id}-skills`,
    role: 'listbox',
    ariaLabel: 'Skills',
  });
  const list = createElement('div', { className: 'skill-menu', hidden: true }, note, options);
  const button = createElement('button', {
    type: 'button',
    className: 'button skills-button',
    title: 'Choose a skill. You can also type / in the box.',
    textContent: 'Skills',
  });
  input.setAttribute('aria-controls', options.id);

  for (const element of [list, button]) {
    element.addEventListener('mousedown', (event) => event.preventDefault());
  }
  button.addEventListener('click', () => {
    if (isOpen) return close();
    input.focus();
    void open();
  });
  input.addEventListener('blur', close);
  input.addEventListener('input', () => {
    if (!TYPED_NAME.test(input.value)) return close();
    if (isOpen) showRows();
    else void open();
  });
  input.addEventListener(
    'keydown',
    (event) => {
      if (!isOpen || event.shiftKey || event.isComposing || !pressKey(event.key)) return;
      event.preventDefault();
      event.stopImmediatePropagation();
    },
    { capture: true },
  );

  return { list, button };

  async function open(): Promise<void> {
    isOpen = true;
    choices = null;
    const reply = await request<SkillChoice[]>('/api/skill-choices', { folder: readFolder() });
    if (!isOpen) return;
    choices = reply.ok ? reply.value : [];
    problem = reply.ok ? '' : reply.message;
    showRows();
    list.hidden = false;
  }

  function close(): void {
    isOpen = false;
    list.hidden = true;
    input.removeAttribute('aria-activedescendant');
  }

  function showRows(): void {
    if (!choices) return;
    const typedName = TYPED_NAME.exec(input.value)?.[1]?.toLowerCase() ?? '';
    const found = findChoices(choices, typedName);
    note.textContent = problem || describeMissingChoices(choices, found);
    note.hidden = note.textContent === '';
    rows = [...found.map(createChoiceRow), createNewSkillRow()];
    for (const [index, row] of rows.entries()) row.id = `${options.id}-${index}`;
    options.replaceChildren(...rows);
    markRow(found.length > 0 ? 0 : -1);
  }

  function markRow(index: number): void {
    activeIndex = index;
    for (const [rowIndex, row] of rows.entries()) row.ariaSelected = String(rowIndex === index);
    const active = rows[index];
    if (!active) return input.removeAttribute('aria-activedescendant');
    input.setAttribute('aria-activedescendant', active.id);
    active.scrollIntoView({ block: 'nearest' });
  }

  function pressKey(key: string): boolean {
    switch (key) {
      case 'ArrowDown':
        markRow(activeIndex + 1 < rows.length ? activeIndex + 1 : 0);
        return true;
      case 'ArrowUp':
        markRow(activeIndex > 0 ? activeIndex - 1 : rows.length - 1);
        return true;
      case 'Enter':
      case 'Tab':
        if (!choices) return true;
        rows[activeIndex]?.click();
        return activeIndex >= 0;
      case 'Escape':
        close();
        return true;
      default:
        return false;
    }
  }

  function createChoiceRow({ name, description, isFromFolder }: SkillChoice): HTMLElement {
    const row = createRow(
      `/${name}`,
      isFromFolder ? `From this folder. ${description}` : description,
    );
    row.addEventListener('click', () => {
      input.value = `/${name} ${input.value.replace(CHOSEN_NAME, '')}`;
      input.setSelectionRange(input.value.length, input.value.length);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    });
    return row;
  }

  function createNewSkillRow(): HTMLElement {
    const row = createRow('New skill', 'Write one, or add a ready-made one.');
    row.dataset.opensSettings = 'skills';
    row.addEventListener('click', () => {
      if (TYPED_NAME.test(input.value)) input.value = '';
      close();
    });
    return row;
  }
}

function createRow(name: string, description: string): HTMLElement {
  return createElement(
    'li',
    { role: 'option', title: description },
    createElement('strong', { textContent: name }),
    createElement('span', { textContent: description }),
  );
}

function findChoices(choices: SkillChoice[], typedName: string): SkillChoice[] {
  const startsLikeIt = ({ name }: SkillChoice) => Number(name.startsWith(typedName));
  return choices
    .filter(({ name }) => name.includes(typedName))
    .toSorted((a, b) => startsLikeIt(b) - startsLikeIt(a));
}

function describeMissingChoices(choices: SkillChoice[], found: SkillChoice[]): string {
  if (choices.length === 0) return NO_SKILLS_TEXT;
  return found.length === 0 ? 'No skill has these letters in its name.' : '';
}
