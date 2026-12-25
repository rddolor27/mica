import { formatUsd } from '../../shared/goalView.ts';
import { formatShare, formatTokens } from '../../shared/tokenUsage.ts';
import { readMainColour } from '../colour/mainColour.ts';
import { createElement } from '../dom.ts';
import { drawHall, type LightPattern, measureHall } from './dataCenterArt.ts';
import type { DataCenterStock, ModelStock } from './dataCenterStock.ts';
import { createBrush, sizeForScreen } from './pixels.ts';

const BLINK_MS = 450;
const PIXEL_SIZE_PX = 2;
const WIDE_PIXEL_SIZE_PX = 3;
const WIDE_FROM_PX = 900;

export type DataCenter = {
  element: HTMLElement;
  show(stock: DataCenterStock): void;
  fit(): void;
  setMotion(canMove: boolean): void;
  settle(): void;
};

export function createDataCenter(): DataCenter {
  const total = createElement('p', { className: 'data-center-total' });
  const list = createElement('ol', { className: 'server-rows' });
  const view = createElement(
    'div',
    { className: 'data-center-scroll', role: 'region', ariaLabel: 'Servers', tabIndex: 0 },
    total,
    list,
  );
  const serverSize = createElement('li', { className: 'server-size' });
  const element = createElement(
    'section',
    { className: 'data-center', ariaLabel: 'Data center', hidden: true },
    view,
    createLegend(serverSize),
  );
  const rows = new Map<string, ServerRow>();
  let stock: DataCenterStock | null = null;
  let shownHall = '';
  let canMove = false;
  let blinkTimer: ReturnType<typeof setTimeout> | undefined;

  return {
    element,
    show(newStock) {
      stock = newStock;
      showHall();
    },
    fit: showHall,
    setMotion(newCanMove) {
      canMove = newCanMove;
      blink();
    },
    settle: blink,
  };

  function showHall(): void {
    if (!stock || view.clientWidth === 0) return;
    const hall = JSON.stringify([
      stock,
      view.clientWidth,
      devicePixelRatio,
      readMainColour().id,
    ]);
    if (hall !== shownHall) {
      shownHall = hall;
      total.textContent = describeTotal(stock);
      serverSize.textContent = `1 server = ${formatTokens(stock.tokensPerServer)} tokens`;
      arrangeRows(stock.models);
    }
    blink();
  }

  function arrangeRows(models: ModelStock[]): void {
    const wantedRows = models.map((model) => {
      const row = rows.get(model.modelId) ?? createServerRow();
      rows.set(model.modelId, row);
      return row;
    });
    const isInOrder = wantedRows.every((row, index) => row.element === list.children[index]);
    if (!isInOrder) list.replaceChildren(...wantedRows.map((row) => row.element));
    for (const [index, model] of models.entries()) {
      wantedRows[index]?.show(model, view.clientWidth);
    }
  }

  function blink(): void {
    clearTimeout(blinkTimer);
    const busyRows = (stock?.models ?? []).flatMap(({ modelId, isBusy }) =>
      isBusy ? (rows.get(modelId) ?? []) : [],
    );
    if (busyRows.length === 0 || document.hidden || !element.checkVisibility()) return;
    const lights = canMove ? Math.floor(performance.now() / BLINK_MS) : 'steady';
    for (const row of busyRows) row.light(lights);
    if (canMove) blinkTimer = setTimeout(blink, BLINK_MS);
  }
}

type ServerRow = {
  element: HTMLElement;
  show(stock: ModelStock, widthPx: number): void;
  light(lights: LightPattern): void;
};

function createServerRow(): ServerRow {
  const name = createElement('h3', {});
  const state = createElement('span', { className: 'server-row-state' });
  const facts = createElement('dl', { className: 'server-row-facts' });
  const canvas = createElement('canvas', { ariaHidden: 'true' });
  const brush = createBrush(canvas);
  const element = createElement(
    'li',
    { className: 'server-row' },
    createElement('div', { className: 'server-row-plate' }, name, state, facts),
    canvas,
  );
  let draw = (_lights: LightPattern): void => {};

  return {
    element,
    light: (lights) => draw(lights),
    show(stock, widthPx) {
      const pixelSizePx = widthPx >= WIDE_FROM_PX ? WIDE_PIXEL_SIZE_PX : PIXEL_SIZE_PX;
      const hall = measureHall(Math.floor(widthPx / pixelSizePx), stock.serverCount);
      name.textContent = stock.name;
      state.textContent = stock.isBusy ? 'Answering now' : '';
      facts.replaceChildren(...describeModel(stock).map(createFact));
      sizeForScreen(brush, hall.width, hall.height, pixelSizePx);
      draw = (lights) => drawHall(brush, hall, stock, lights);
      draw('steady');
    },
  };
}

function describeTotal({ todayTokens, allTokens }: DataCenterStock): string {
  if (allTokens === 0) return 'No tokens are stored here yet.';
  return `Your agents used ${formatTokens(allTokens)} tokens, ${formatTokens(todayTokens)} of them today.`;
}

function describeModel(stock: ModelStock): [string, string][] {
  const { todayTokens, allTokens, share, costUsd } = stock;
  const facts: [string, string][] = [
    ['Today', formatTokens(todayTokens)],
    ['In all', formatTokens(allTokens)],
    ['Share', formatShare(share)],
  ];
  return costUsd > 0 ? [...facts, ['Cost', formatUsd(costUsd)]] : facts;
}

function createFact([term, description]: [string, string]): HTMLElement {
  return createElement(
    'div',
    {},
    createElement('dt', { textContent: term }),
    createElement('dd', { textContent: description }),
  );
}

function createLegend(serverSize: HTMLElement): HTMLElement {
  return createElement(
    'ul',
    { className: 'data-center-legend', ariaLabel: 'What the servers mean' },
    serverSize,
    createServerMark('today', 'Bright: used today'),
    createServerMark('older', 'Dim: used before today'),
    createElement('li', { textContent: 'White lights: the model is answering' }),
  );
}

function createServerMark(age: 'today' | 'older', text: string): HTMLElement {
  return createElement('li', { className: 'server-mark', data: { age }, textContent: text });
}
