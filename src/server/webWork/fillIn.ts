import { refuse, type Refusal } from '../folderWork/workFolder.ts';
import type { ElementFacts } from './devTools.ts';
import type { ListOption, NocaReply } from './noca/nocaClient.ts';
import type { WebSession } from './webSession.ts';

const TICK_TYPES = ['checkbox', 'radio'];
const TEXT_TYPES = [
  'text',
  'textarea',
  'email',
  'search',
  'tel',
  'url',
  'number',
  'date',
  'time',
  'datetime-local',
  'month',
  'week',
];

export type WantedField = { element: number; text: string };

export type PreparedField = {
  label: string;
  text: string;
  carryOut(session: WebSession): Promise<NocaReply<unknown>>;
};

export async function prepareFields(
  session: WebSession,
  wantedFields: WantedField[],
): Promise<{ ok: true; page: string; fields: PreparedField[] } | Refusal> {
  const fields: PreparedField[] = [];
  let page = '';
  for (const { element, text } of wantedFields) {
    const facts = await session.devTools.describeElement(session.tabId, element);
    if (!facts) return refuse(`The page has no element ${element} now. Read the page again.`);
    page = facts.pageAddress;
    const field = await prepareField(session, element, text, facts);
    if (!field.ok) return field;
    fields.push(field);
  }
  return { ok: true, page, fields };
}

export async function fillInFields(
  session: WebSession,
  fields: PreparedField[],
): Promise<string | null> {
  for (const field of fields) {
    const reply = await field.carryOut(session);
    if (!reply.ok) return `"${field.label}" could not be filled in. ${reply.message}`;
  }
  return null;
}

async function prepareField(
  { pages }: WebSession,
  element: number,
  text: string,
  { label, type, tag, isOn, isSecret }: ElementFacts,
): Promise<({ ok: true } & PreparedField) | Refusal> {
  if (isSecret) {
    return refuse(
      `"${label}" looks like a field for a password, a code or a card. Only the owner fills that in, in the browser window. Ask them with tell_owner.`,
    );
  }
  if (tag === 'select') return prepareChoice(pages.listOptions(element), element, text, label);
  if (TICK_TYPES.includes(type)) {
    if (text !== 'on' && text !== 'off') return refuse(`For "${label}", the text must be "on" or "off".`);
    return {
      ok: true,
      label,
      text,
      carryOut: async (session) =>
        isOn === (text === 'on') ? { ok: true, value: null } : session.pages.press(element),
    };
  }
  if (!TEXT_TYPES.includes(type)) return refuse(`Element ${element} is not a field for text.`);
  return { ok: true, label, text, carryOut: (session) => session.pages.fillIn(element, text) };
}

async function prepareChoice(
  listing: Promise<NocaReply<ListOption[]>>,
  element: number,
  text: string,
  label: string,
): Promise<({ ok: true } & PreparedField) | Refusal> {
  const options = await listing;
  if (!options.ok) return options;
  const option = options.value.find((candidate) => candidate.text.trim() === text.trim());
  if (!option) {
    const names = options.value.map((candidate) => `"${candidate.text.trim()}"`).join(', ');
    return refuse(`"${label}" has no choice "${text}". It has: ${names}.`);
  }
  return {
    ok: true,
    label,
    text: option.text.trim(),
    carryOut: (session) => session.pages.choose(element, option),
  };
}
