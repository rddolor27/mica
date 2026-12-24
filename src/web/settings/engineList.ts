import type {
  ComputerInfo,
  EngineAction,
  EngineInfo,
  EngineState,
  GraphicsCard,
  InstallationState,
} from '../../shared/engines.ts';
import { countOf, createElement } from '../dom.ts';
import { type ConnectionState, createConnectionRow, createSteps } from './connectionRow.ts';
import { createInstallControls, type RunAction } from './installControls.ts';
import { fetchEngines, requestEngineAction } from './settingsRequests.ts';

const REFRESH_DELAY_MS = 1000;

const STATES: Record<EngineState, ConnectionState> = {
  running: { look: 'ready', label: 'Running' },
  ready: { look: 'ready', label: 'Ready' },
  starting: { look: 'waiting', label: 'Starting' },
  asksForKey: { look: 'waiting', label: 'Asks for a key' },
  notRunning: { look: 'off', label: 'Not running' },
  cannotRunHere: { look: 'off', label: "Can't run here" },
};

const INSTALLATION_STATES: Partial<Record<InstallationState, ConnectionState>> = {
  installing: { look: 'waiting', label: 'Installing' },
  paused: { look: 'off', label: 'Not finished' },
  installed: { look: 'off', label: 'Installed' },
};

const gigabyteFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export function createComputerFacts(computer: ComputerInfo): HTMLElement {
  const { systemName, processor, memoryGb, graphicsCards, cardProblem } = computer;
  const cards =
    graphicsCards.length > 0
      ? graphicsCards.map(createCardFact)
      : [createFact('Graphics card', cardProblem ?? 'No NVIDIA card was found')];
  return createElement(
    'dl',
    { className: 'computer-facts', ariaLabel: 'This computer' },
    createFact('System', systemName),
    createFact('Processor', processor),
    createFact('Memory', `${memoryGb} GB`),
    ...cards,
  );
}

export function createEngineList(
  firstEngines: EngineInfo[],
  showNewModels: () => Promise<void>,
): HTMLElement {
  let engines = firstEngines;
  let isWatching = false;
  const usable = engines.filter(({ state }) => state !== 'cannotRunHere');
  const unusable = engines.filter(({ state }) => state === 'cannotRunHere');
  const rows = new Map(
    usable
      .toSorted((a, b) => rankEngine(a) - rankEngine(b))
      .map((engine) => [engine.id, createEngineRow(engine, (action) => act(engine.id, action))]),
  );
  const element = createElement(
    'div',
    {},
    createElement('ul', { className: 'connection-list' }, ...[...rows.values()].map((row) => row.element)),
    unusable.length > 0 && createElement(
      'details',
      { className: 'unusable-engines' },
      createElement('summary', {
        textContent: `${countOf(unusable.length, 'engine')} can't run on this computer`,
      }),
      createElement('ul', { className: 'connection-list' }, ...unusable.map(createUnusableRow)),
    ),
  );
  void watchChanges();
  return element;

  async function act(engineId: string, action: EngineAction): Promise<string | null> {
    const reply = await requestEngineAction(engineId, action);
    await refresh();
    void watchChanges();
    return reply.ok ? null : reply.message;
  }

  async function watchChanges(): Promise<void> {
    if (isWatching) return;
    isWatching = true;
    while (engines.some(isChanging)) {
      await new Promise((resolve) => setTimeout(resolve, REFRESH_DELAY_MS));
      if (!element.closest('dialog')?.open) break;
      await refresh();
    }
    isWatching = false;
  }

  async function refresh(): Promise<void> {
    const reply = await fetchEngines();
    if (!reply.ok) return;
    const modelsBefore = describeModels(engines);
    engines = reply.value;
    for (const engine of engines) rows.get(engine.id)?.show(engine);
    if (describeModels(engines) !== modelsBefore) await showNewModels();
  }
}

function isChanging({ state, installation }: EngineInfo): boolean {
  return (
    state === 'starting' ||
    state === 'ready' ||
    installation?.state === 'installing' ||
    installation?.state === 'started'
  );
}

function describeModels(engines: EngineInfo[]): string {
  return engines
    .filter(({ state }) => state === 'running' || state === 'ready')
    .map(({ stateText }) => stateText)
    .join('\n');
}

function rankEngine({ state, isMadeForThisComputer, startsByItself }: EngineInfo): number {
  if (startsByItself) return 0;
  if (state !== 'notRunning') return 1;
  return isMadeForThisComputer ? 2 : 3;
}

type EngineRow = { element: HTMLElement; show(engine: EngineInfo): void };

function createEngineRow(firstEngine: EngineInfo, runAction: RunAction): EngineRow {
  let shownText = leaveOutProgress(firstEngine);
  let content = createRowContent(firstEngine, runAction);
  return {
    element: content.element,
    show(engine) {
      const newText = leaveOutProgress(engine);
      if (engine.installation && newText === shownText) {
        content.controls?.showProgress(engine.installation);
      }
      if (newText === shownText) return;
      const hadFocus = content.element.contains(document.activeElement);
      const newContent = createRowContent(engine, runAction);
      content.element.replaceWith(newContent.element);
      content = newContent;
      shownText = newText;
      if (hadFocus) content.element.querySelector('button')?.focus();
    },
  };
}

function leaveOutProgress(engine: EngineInfo): string {
  return JSON.stringify(engine, (name, value) => (name === 'doneBytes' ? undefined : value));
}

function createRowContent(engine: EngineInfo, runAction: RunAction) {
  const { label, state, stateText, websiteUrl, installation } = engine;
  const controls = installation && createInstallControls(engine, installation, runAction);
  const installationLook = installation && INSTALLATION_STATES[installation.state];
  const element = createConnectionRow(
    { ...engine, buttons: controls?.buttons },
    state === 'notRunning' && installationLook ? installationLook : STATES[state],
    createStrength(engine),
    ...describeState(),
    ...(controls?.details ?? []),
  );
  return { element, controls };

  function describeState(): HTMLElement[] {
    if (state !== 'notRunning') return [createQuietText(stateText)];
    switch (installation?.state) {
      case 'installing':
      case 'paused':
        return [];
      case 'installed':
        return [createQuietText('Press Start to use it. It stops when you close Mica.')];
      case 'handedOver':
        return [createQuietText(`Installed. Open ${label} from the Start menu.`)];
      default:
        return engine.startsByItself
          ? []
          : [createSteps('How to start it', { label, steps: stateText, websiteUrl })];
    }
  }
}

function createUnusableRow(engine: EngineInfo): HTMLElement {
  return createConnectionRow(
    engine,
    STATES[engine.state],
    createStrength(engine),
    createQuietText(engine.stateText),
  );
}

function createStrength({ isMadeForThisComputer, strength }: EngineInfo): HTMLElement {
  return createElement(
    'p',
    {},
    isMadeForThisComputer &&
      createElement('span', {
        className: 'engine-match',
        textContent: 'Made for this kind of computer. ',
      }),
    strength,
  );
}

function createQuietText(textContent: string): HTMLElement {
  return createElement('p', { className: 'quiet', textContent });
}

function createCardFact({ name, memoryMb, freeMemoryMb }: GraphicsCard): HTMLElement {
  const meter = createElement('dd', { className: 'hexagon-meter', ariaHidden: 'true' });
  meter.style.setProperty('--used-share', `${100 - (freeMemoryMb / memoryMb) * 100}%`);
  const fact = createFact(
    'Graphics card',
    name,
    `${formatGigabytes(freeMemoryMb)} of ${formatGigabytes(memoryMb)} free`,
  );
  fact.append(meter);
  return fact;
}

function createFact(term: string, description: string, note = ''): HTMLElement {
  return createElement(
    'div',
    {},
    createElement('dt', { textContent: term }),
    createElement('dd', { textContent: description }),
    note !== '' && createElement('dd', { className: 'quiet', textContent: note }),
  );
}

function formatGigabytes(megabytes: number): string {
  return `${gigabyteFormat.format(megabytes / 1024)} GB`;
}
