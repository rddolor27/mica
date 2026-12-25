type TextField = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

type Draft = { choices: { name: string; value: string }[]; texts: string[] };

const drafts = new Map<string, Draft>();
const sentForms = new WeakSet<HTMLFormElement>();

export function keepDraft(key: string, container: HTMLElement): void {
  const form = container.querySelector('form');
  if (!form || sentForms.has(form)) return;
  drafts.set(key, {
    choices: findChoices(form)
      .filter(({ checked }) => checked)
      .map(({ name, value }) => ({ name, value })),
    texts: findTextFields(form).map(({ value }) => value),
  });
}

export function restoreDraft(key: string, container: HTMLElement): void {
  const draft = drafts.get(key);
  if (!draft) return;
  for (const field of findChoices(container)) {
    if (draft.choices.some(({ name, value }) => name === field.name && value === field.value)) {
      field.click();
    }
  }
  for (const [index, field] of findTextFields(container).entries()) {
    const text = draft.texts[index];
    if (text !== undefined && canHold(field, text)) field.value = text;
  }
}

export function forgetSentDraft(key: string, form: HTMLFormElement): void {
  sentForms.add(form);
  drafts.delete(key);
}

function canHold(field: TextField, text: string): boolean {
  return (
    !(field instanceof HTMLSelectElement) ||
    [...field.options].some(({ value, disabled }) => value === text && !disabled)
  );
}

function findChoices(container: HTMLElement): HTMLInputElement[] {
  return [...container.querySelectorAll<HTMLInputElement>('input[type="radio"]')];
}

function findTextFields(container: HTMLElement): TextField[] {
  return [
    ...container.querySelectorAll<TextField>(
      'input:not([type="radio"]), textarea, select:not(.model-field > select)',
    ),
  ];
}
