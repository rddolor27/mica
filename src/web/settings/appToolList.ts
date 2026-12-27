import {
  type AppInfo,
  type AppTool,
  type AppToolUse,
  canBeFree,
} from '../../shared/apps.ts';
import { countOf, createElement } from '../dom.ts';
import type { LiveContent } from './liveElement.ts';

const USE_LABELS: Record<AppToolUse, string> = { ask: 'Ask', free: "Don't ask", off: 'Off' };

type ToolUse = { name: string; use: AppToolUse };

type ToolRow = { element: HTMLElement; show(tool: AppTool): void };

export function createAppToolList(
  { tools }: AppInfo,
  changeUses: (uses: ToolUse[]) => Promise<void>,
): LiveContent<AppInfo> {
  const rows = new Map(tools.map((tool) => [tool.name, createToolRow(tool, changeUses)]));
  const summary = createElement('summary', {});
  const freeReadingButton = createElement('button', {
    type: 'button',
    className: 'button',
    textContent: "Don't ask for tools that only read",
  });
  let readingToolNames: string[] = [];
  freeReadingButton.addEventListener('click', () =>
    changeUses(readingToolNames.map((name) => ({ name, use: 'free' }))),
  );
  const element = createElement(
    'details',
    { className: 'start-steps app-tools', hidden: tools.length === 0, open: tools.some(isToLookAt) },
    summary,
    createElement('p', {
      className: 'quiet',
      textContent:
        'These words come from the app, and agents read them. "Only reads" is what the app says about itself.',
    }),
    freeReadingButton,
    createElement('ul', {}, ...[...rows.values()].map((row) => row.element)),
  );
  showTools(tools);
  return { element, showProgress: (app) => showTools(app.tools) };

  function showTools(shownTools: AppTool[]): void {
    for (const tool of shownTools) rows.get(tool.name)?.show(tool);
    const newCount = shownTools.filter(isToLookAt).length;
    summary.textContent = [
      countOf(shownTools.length, 'tool'),
      ...(newCount > 0 ? [`${newCount} to look at`] : []),
    ].join(', ');
    readingToolNames = shownTools
      .filter((tool) => tool.onlyReads && tool.use === 'ask' && canBeFree(tool))
      .map(({ name }) => name);
    freeReadingButton.hidden = readingToolNames.length === 0;
  }
}

function isToLookAt({ isNew }: AppTool): boolean {
  return isNew;
}

function createToolRow(
  tool: AppTool,
  changeUses: (uses: ToolUse[]) => Promise<void>,
): ToolRow {
  const { name, title, description, onlyReads, destroys } = tool;
  const uses = Object.entries(USE_LABELS).filter(([use]) => use !== 'free' || canBeFree(tool));
  const select = createElement(
    'select',
    { ariaLabel: `What an agent does before it uses ${title}` },
    ...uses.map(([value, textContent]) => createElement('option', { value, textContent })),
  );
  select.addEventListener('change', () =>
    changeUses([{ name, use: select.value as AppToolUse }]),
  );
  const newMark = createElement('p', {
    className: 'engine-match',
    textContent: 'New or changed, so it is off. Read it before you turn it on.',
  });
  return {
    element: createElement(
      'li',
      {},
      createElement(
        'div',
        {},
        createElement(
          'p',
          { className: 'connection-name' },
          createElement('strong', { textContent: title }),
          onlyReads && createMark('Only reads'),
          destroys && createMark('Can delete or overwrite'),
        ),
        newMark,
        createElement('p', { className: 'quiet app-tool-text', textContent: description }),
      ),
      select,
    ),
    show({ use, isNew }) {
      select.value = use;
      newMark.hidden = !isNew;
    },
  };
}

function createMark(textContent: string): HTMLElement {
  return createElement('span', { className: 'app-tool-mark', textContent });
}
