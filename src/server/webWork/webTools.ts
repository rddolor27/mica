import type { FilledField } from '../../shared/events.ts';
import { readWebsite } from '../../shared/webAddress.ts';
import { refuse, type Refusal } from '../folderWork/workFolder.ts';
import { createAskingTool, type PreparedAction } from '../soloWork/askingTool.ts';
import { tellOwner } from '../soloWork/tellOwner.ts';
import { fail, shortText, succeed, type Tool, type ToolContext, type ToolOutcome } from '../toolParts.ts';
import { fillInFields, prepareFields, type WantedField } from './fillIn.ts';
import type { ElementFacts } from './devTools.ts';
import { describePage } from './pageText.ts';
import type { WebBrowser } from './webBrowser.ts';
import { findAddressKind } from './webGate.ts';
import type { WebSession } from './webSession.ts';

const NOT_OPEN = 'No page is open. Use open_page first.';
const SCREENS_PER_SCROLL = 0.85;

type ToolContextOnWeb = Pick<ToolContext, 'goal' | 'record' | 'signal'>;

export function createWebTools(browser: WebBrowser, ownPort: number): Tool[] {
  const openPage = createAskingTool(
    {
      name: 'open_page',
      description:
        'Open one web page and read it. The first time on each website, the owner sees the address and can say no. After a yes, you can open every page of that website. Returns the title, the address and the text of the page.',
      inputSchema: {
        type: 'object',
        properties: {
          address: {
            type: 'string',
            minLength: 4,
            maxLength: 2000,
            description:
              'The full address, starting with https:// or http://. It leaves this computer, so put no private words of the owner in it.',
          },
          reason: shortText('Why you need this website, in one plain sentence for the owner.'),
        },
        required: ['address', 'reason'],
        additionalProperties: false,
      },
    },
    (input, context) => {
      const { address, reason } = input as { address: string; reason: string };
      return prepareOpening(address, reason, context);
    },
  );

  const readPage: Tool = {
    name: 'read_page',
    description:
      'Read the page that is open again. Use it when the page may have changed, such as after the owner did something in the browser window.',
    inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
    execute: (_input, context) => withSession(context, (session) => readCurrentPage(session, context)),
  };

  const scrollPage: Tool = {
    name: 'scroll_page',
    description:
      'Move the page about one screen down or up, and read it there. You only see the part of a long page that is near the screen.',
    inputSchema: {
      type: 'object',
      properties: { direction: { type: 'string', enum: ['down', 'up'] } },
      required: ['direction'],
      additionalProperties: false,
    },
    execute(input, context) {
      const { direction } = input as { direction: 'down' | 'up' };
      return withSession(context, async (session) => {
        const screens = direction === 'down' ? SCREENS_PER_SCROLL : -SCREENS_PER_SCROLL;
        await session.devTools.scroll(session.tabId, screens);
        return readCurrentPage(session, context);
      });
    },
  };

  const goBack: Tool = {
    name: 'go_back',
    description: 'Go back to the page before this one, and read it.',
    inputSchema: { type: 'object', properties: {}, required: [], additionalProperties: false },
    execute: (_input, context) =>
      withSession(context, async (session) => {
        const reply = await session.pages.goBack();
        return reply.ok ? readCurrentPage(session, context) : fail(`Not done. ${reply.message}`);
      }),
  };

  const press = createAskingTool(
    {
      name: 'press',
      description:
        'Press one element of the open page by its number: a link, a button, a tab or a box to tick. A link on an allowed website opens at once. For everything else, the owner sees what you press and can say no. Returns the page after it.',
      inputSchema: {
        type: 'object',
        properties: {
          element: elementNumber,
          reason: shortText('What happens when you press it, in one plain sentence for the owner.'),
        },
        required: ['element', 'reason'],
        additionalProperties: false,
      },
    },
    async (input, context) => {
      const { element, reason } = input as { element: number; reason: string };
      const found = await findElement(element, context);
      if (!found.ok) return found;
      const { session, facts } = found;
      if (/^https?:/.test(facts.linkAddress)) {
        return prepareOpening(facts.linkAddress, reason, context);
      }
      return {
        ok: true,
        action: {
          kind: 'press',
          page: facts.pageAddress,
          label: facts.label,
          sendsTo: readOtherWebsite(facts),
          reason,
        },
        async carryOut() {
          const reply = await session.pages.press(element);
          return reply.ok ? readCurrentPage(session, context) : fail(`Not done. ${reply.message}`);
        },
      };
    },
  );

  const fillIn = createAskingTool(
    {
      name: 'fill_in',
      description:
        'Fill in fields of the open page by their numbers. Put all fields of one form in one call, because the owner sees every text first and can say no. This does not send the form: use press for its button. Passwords, codes and card numbers are closed for you. The owner types them in the browser window.',
      inputSchema: {
        type: 'object',
        properties: {
          fields: {
            type: 'array',
            minItems: 1,
            maxItems: 40,
            items: {
              type: 'object',
              properties: {
                element: elementNumber,
                text: {
                  type: 'string',
                  maxLength: 5000,
                  description:
                    'The new text. For a list, the exact name of the choice. For a box to tick, "on" or "off".',
                },
              },
              required: ['element', 'text'],
              additionalProperties: false,
            },
          },
          reason: shortText('What the form is for, in one plain sentence for the owner.'),
        },
        required: ['fields', 'reason'],
        additionalProperties: false,
      },
    },
    async (input, context) => {
      const { fields, reason } = input as { fields: WantedField[]; reason: string };
      const session = browser.findSession(context.goal.id);
      if (!session) return refuse(NOT_OPEN);
      const prepared = await prepareFields(session, fields);
      if (!prepared.ok) return prepared;
      const { page, fields: preparedFields } = prepared;
      if (!isAllowed(page, context)) return refuse(describeClosedSite(page));
      const shownFields: FilledField[] = preparedFields.map(({ label, text }) => ({ label, text }));
      return {
        ok: true,
        action: { kind: 'fillIn', page, fields: shownFields, reason },
        async carryOut() {
          const problem = await fillInFields(session, preparedFields);
          return problem === null
            ? readCurrentPage(session, context)
            : fail(`${problem} Read the page to see which fields are filled in.`);
        },
      };
    },
  );

  return [openPage, readPage, scrollPage, goBack, press, fillIn, tellOwner];

  async function prepareOpening(
    typedAddress: string,
    reason: string,
    context: ToolContextOnWeb,
  ): Promise<PreparedAction> {
    const url = URL.parse(typedAddress);
    if (!url || !/^https?:$/.test(url.protocol)) {
      return refuse('Give a full address that starts with https:// or http://.');
    }
    if (url.username || url.password) return refuse('An address with a name or password in it is closed.');
    const kind = await findAddressKind(url);
    if (kind === 'unknown') return refuse(`There is no website at ${url.host}.`);
    if (kind === 'closed' || (kind === 'thisComputer' && Number(url.port) === ownPort)) {
      return refuse(`${url.host} is closed for agents. It is Mica itself, or a device in the home network.`);
    }
    return {
      ok: true,
      isFree: isAllowed(url.href, context),
      action: {
        kind: 'openSite',
        address: url.href,
        isOnThisComputer: kind === 'thisComputer',
        reason,
      },
      async carryOut() {
        const opened = await browser.openSession(context.goal.id, context.signal);
        if (!opened.ok) return fail(`Not opened. ${opened.message}`);
        const { session } = opened;
        if (kind === 'thisComputer') session.gate.openLocalHost(url);
        const reply = await session.pages.openAddress(url.href);
        return reply.ok ? readCurrentPage(session, context) : fail(`Not opened. ${reply.message}`);
      },
    };
  }

  async function withSession(
    { goal }: ToolContextOnWeb,
    act: (session: WebSession) => Promise<ToolOutcome>,
  ): Promise<ToolOutcome> {
    const session = browser.findSession(goal.id);
    return session ? act(session) : fail(NOT_OPEN);
  }

  async function findElement(
    element: number,
    context: ToolContextOnWeb,
  ): Promise<{ ok: true; session: WebSession; facts: ElementFacts } | Refusal> {
    const session = browser.findSession(context.goal.id);
    if (!session) return refuse(NOT_OPEN);
    const facts = await session.devTools.describeElement(session.tabId, element);
    if (!facts) return refuse(`The page has no element ${element} now. Read the page again.`);
    if (!isAllowed(facts.pageAddress, context)) return refuse(describeClosedSite(facts.pageAddress));
    return { ok: true, session, facts };
  }
}

const elementNumber = {
  type: 'integer',
  minimum: 0,
  description: 'The number in square brackets in front of the element.',
} as const;

async function readCurrentPage(
  session: WebSession,
  context: ToolContextOnWeb,
): Promise<ToolOutcome> {
  const reply = await session.pages.readPage();
  if (!reply.ok) return fail(`The page could not be read. ${reply.message}`);
  const page = reply.value;
  session.tabId = page.tabId;
  if (!isAllowed(page.address, context)) {
    await session.pages.openAddress('about:blank');
    return fail(describeClosedSite(page.address));
  }
  context.record({ type: 'webPage.read', data: { address: page.address, title: page.title } });
  return succeed(describePage(page));
}

function isAllowed(address: string, { goal }: ToolContextOnWeb): boolean {
  return goal.soloWork?.allowedWebsites.includes(readWebsite(address)) ?? false;
}

function describeClosedSite(address: string): string {
  return readWebsite(address) === ''
    ? 'The browser shows no website now. Use open_page.'
    : `The browser went on to ${address}. The owner has not allowed that website, so Mica closed the page. To ask for it, use open_page with that address.`;
}

function readOtherWebsite({ formAddress, pageAddress }: ElementFacts): string {
  const website = readWebsite(formAddress);
  return website === readWebsite(pageAddress) ? '' : website;
}
