type Field = HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement;

type FieldState = { value: string; checked: boolean };

const drafts = new Map<string, FieldState[]>();
const sentForms = new WeakSet<HTMLFormElement>();

export function keepDraft(key: string, container: HTMLElement): void {
  const form = container.querySelector('form');
  if (!form || sentForms.has(form)) return;
  drafts.set(
    key,
    findFields(form).map((field) => ({
      value: field.value,
      checked: field instanceof HTMLInputElement && field.checked,
    })),
  );
}

export function restoreDraft(key: string, container: HTMLElement): void {
  const draft = drafts.get(key) ?? [];
  const fields = findFields(container);
  for (const [index, { value, checked }] of draft.entries()) {
    const field = fields[index];
    if (!field) continue;
    field.value = value;
    if (field instanceof HTMLInputElement) field.checked = checked;
  }
}

export function forgetSentDraft(key: string, form: HTMLFormElement): void {
  sentForms.add(form);
  drafts.delete(key);
}

function findFields(container: HTMLElement): Field[] {
  return [...container.querySelectorAll<Field>('input, textarea, select')];
}
