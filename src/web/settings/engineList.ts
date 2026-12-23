import type { ComputerInfo, EngineInfo, GraphicsCard } from '../../shared/engines.ts';
import { createElement, createWebLink } from '../dom.ts';
import { createConnectionRow } from './connectionRow.ts';

const gigabyteFormat = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });

export function createComputerFacts(computer: ComputerInfo): HTMLElement {
  const { systemName, processor, memoryGb } = computer;
  return createElement(
    'p',
    { className: 'computer-facts' },
    createElement('strong', { textContent: 'This computer: ' }),
    `${systemName}, ${processor}, ${memoryGb} GB of memory. ${describeCards(computer)}`,
  );
}

export function createEngineList(engines: EngineInfo[]): HTMLElement {
  return createElement(
    'ul',
    { className: 'provider-list' },
    ...engines.toSorted((a, b) => rankEngine(a) - rankEngine(b)).map(createEngineRow),
  );
}

function rankEngine({ state, isMadeForThisComputer }: EngineInfo): number {
  if (state === 'running' || state === 'starting') return 0;
  if (state === 'cannotRunHere') return 3;
  return isMadeForThisComputer ? 1 : 2;
}

function createEngineRow(engine: EngineInfo): HTMLElement {
  const { state, stateText, strength, websiteUrl, isMadeForThisComputer } = engine;
  const details = [
    createElement('p', { className: 'engine-state', textContent: stateText }),
    createElement('p', { className: 'provider-state', textContent: strength }),
  ];
  if (isMadeForThisComputer) {
    details.unshift(
      createElement('p', { className: 'engine-match', textContent: 'Made for this kind of computer' }),
    );
  }
  if (state === 'notRunning') {
    details.push(
      createElement(
        'p',
        { className: 'provider-state' },
        createWebLink(websiteUrl, `Official page of ${engine.label}`),
      ),
    );
  }
  const row = createConnectionRow(engine, ...details);
  row.dataset.engineState = state;
  row.ariaDisabled = String(state === 'cannotRunHere');
  return row;
}

function describeCards({ graphicsCards, cardProblem }: ComputerInfo): string {
  if (cardProblem) return cardProblem;
  if (graphicsCards.length === 0) return 'No NVIDIA graphics card was found.';
  return `Graphics card: ${graphicsCards.map(describeCard).join('; ')}.`;
}

function describeCard({ name, memoryMb, freeMemoryMb }: GraphicsCard): string {
  return `${name} with ${formatGigabytes(memoryMb)}, ${formatGigabytes(freeMemoryMb)} free now`;
}

function formatGigabytes(megabytes: number): string {
  return `${gigabyteFormat.format(megabytes / 1024)} GB`;
}
