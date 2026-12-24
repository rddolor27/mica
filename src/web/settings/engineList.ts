import type { ComputerInfo, EngineInfo, EngineState, GraphicsCard } from '../../shared/engines.ts';
import { countOf, createElement, createWebLink } from '../dom.ts';
import { type ConnectionState, createConnectionRow } from './connectionRow.ts';

const STATES: Record<EngineState, ConnectionState> = {
  running: { look: 'ready', label: 'Running' },
  starting: { look: 'waiting', label: 'Starting' },
  asksForKey: { look: 'waiting', label: 'Asks for a key' },
  notRunning: { look: 'off', label: 'Not running' },
  cannotRunHere: { look: 'off', label: "Can't run here" },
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

export function createEngineList(engines: EngineInfo[]): HTMLElement[] {
  const usable = engines.filter(({ state }) => state !== 'cannotRunHere');
  const unusable = engines.filter(({ state }) => state === 'cannotRunHere');
  const list = createRows(usable.toSorted((a, b) => rankEngine(a) - rankEngine(b)));
  if (unusable.length === 0) return [list];
  return [
    list,
    createElement(
      'details',
      { className: 'unusable-engines' },
      createElement('summary', {
        textContent: `${countOf(unusable.length, 'engine')} can't run on this computer`,
      }),
      createRows(unusable),
    ),
  ];
}

function createRows(engines: EngineInfo[]): HTMLElement {
  return createElement('ul', { className: 'connection-list' }, ...engines.map(createEngineRow));
}

function rankEngine({ state, isMadeForThisComputer }: EngineInfo): number {
  if (state !== 'notRunning') return 0;
  return isMadeForThisComputer ? 1 : 2;
}

function createEngineRow(engine: EngineInfo): HTMLElement {
  const { state, stateText, strength, isMadeForThisComputer } = engine;
  return createConnectionRow(
    engine,
    STATES[state],
    createElement(
      'p',
      {},
      isMadeForThisComputer &&
        createElement('span', {
          className: 'engine-match',
          textContent: 'Made for this kind of computer. ',
        }),
      strength,
    ),
    state === 'notRunning'
      ? createStartSteps(engine)
      : createElement('p', { className: 'quiet', textContent: stateText }),
  );
}

function createStartSteps({ label, stateText, websiteUrl }: EngineInfo): HTMLElement {
  return createElement(
    'details',
    { className: 'start-steps' },
    createElement('summary', {
      textContent: 'How to start it',
      ariaLabel: `How to start ${label}`,
    }),
    createElement(
      'p',
      { className: 'quiet' },
      `${stateText} `,
      createWebLink(websiteUrl, `Official page of ${label}`),
    ),
  );
}

function createCardFact({ name, memoryMb, freeMemoryMb }: GraphicsCard): HTMLElement {
  const meter = createElement('dd', { className: 'memory-meter', ariaHidden: 'true' });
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
