import { formatTokens } from '../../shared/tokenUsage.ts';
import { readMainColour } from '../colour/mainColour.ts';
import { createElement } from '../dom.ts';
import type { DataCenterStock } from './dataCenterStock.ts';
import type { Spot } from './mapPlan.ts';
import { createBrush, sizeForScreen } from './pixels.ts';
import { WAREHOUSE_HEIGHT, WAREHOUSE_WIDTH, drawWarehouse } from './warehouseArt.ts';

export type DataCenterPlace = {
  element: HTMLElement;
  show(stock: DataCenterStock, spot: Spot | undefined, pixelSizePx: number): void;
  focus(): void;
};

export function createDataCenterPlace(enter: () => void): DataCenterPlace {
  const canvas = createElement('canvas', { ariaHidden: 'true' });
  const brush = createBrush(canvas);
  const facts = createElement('span', { className: 'map-facts' });
  const button = createElement(
    'button',
    { type: 'button', className: 'map-place', title: 'Go into the data center' },
    canvas,
    createElement('strong', { className: 'map-name', textContent: 'Data center' }),
    facts,
  );
  button.addEventListener('click', enter);
  const element = createElement('li', { hidden: true }, button);
  let shownPicture = '';

  return {
    element,
    focus: () => button.focus(),
    show({ todayTokens, allTokens, models }, spot, pixelSizePx) {
      element.hidden = !spot;
      if (!spot) return;
      element.style.left = `${spot.x}px`;
      element.style.top = `${spot.y}px`;
      facts.textContent = `${formatTokens(todayTokens)} today, ${formatTokens(allTokens)} in all`;
      const isBusy = models.some((model) => model.isBusy);
      const picture = [isBusy, pixelSizePx, devicePixelRatio, readMainColour().id].join();
      if (picture === shownPicture) return;
      shownPicture = picture;
      sizeForScreen(brush, WAREHOUSE_WIDTH, WAREHOUSE_HEIGHT, pixelSizePx);
      drawWarehouse(brush, isBusy);
    },
  };
}
