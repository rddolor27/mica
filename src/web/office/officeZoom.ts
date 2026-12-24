import { createElement } from '../dom.ts';

const FULL_SIZE_PX = 2;
const SMALLEST_FITTED_PX = 1.75;
const LARGEST_FITTED_PX = 3;
const LARGEST_PX = 6;
const NAMES_ONLY_BELOW_PX = 1.75;
const TASKS_FROM_PX = 3;
const WHEEL_STEP = 50;
const DRAG_STARTS_AFTER_PX = 4;

type ScreenPoint = { x: number; y: number };

export type OfficeZoom = {
  controls: HTMLElement;
  fit(artWidth: number): void;
};

export function createOfficeZoom(office: HTMLElement, street: HTMLElement): OfficeZoom {
  const farther = createZoomButton('−', 'Zoom out', () => zoomBy(-1));
  const percent = createZoomButton('', 'Fit the building to the window', () => zoomTo(null));
  const closer = createZoomButton('+', 'Zoom in', () => zoomBy(1));
  percent.classList.add('zoom-percent');
  const controls = createElement(
    'div',
    { className: 'office-zoom', role: 'group', ariaLabel: 'Zoom' },
    farther,
    percent,
    closer,
  );

  let artWidth = 1;
  let chosenSize: number | null = null;
  let wheelDistance = 0;

  street.addEventListener('wheel', zoomWithWheel, { passive: false });
  street.addEventListener('pointerdown', startDragging);
  office.addEventListener('keydown', zoomWithKey);

  return {
    controls,
    fit(newArtWidth) {
      artWidth = newArtWidth;
      showSize();
    },
  };

  function findFittedSize(): number {
    const widest = Math.floor((street.clientWidth / artWidth) * devicePixelRatio);
    const smallest = Math.ceil(SMALLEST_FITTED_PX * devicePixelRatio);
    const largest = Math.floor(LARGEST_FITTED_PX * devicePixelRatio);
    return Math.max(smallest, Math.min(largest, widest));
  }

  function findLargestSize(): number {
    return Math.floor(LARGEST_PX * devicePixelRatio);
  }

  function zoomBy(steps: number, around = findMiddle()): void {
    const size = chosenSize ?? findFittedSize();
    zoomTo(Math.max(1, Math.min(findLargestSize(), size + steps)), around);
  }

  function zoomTo(size: number | null, around = findMiddle()): void {
    chosenSize = size;
    keepInPlace(around, showSize);
  }

  function showSize(): void {
    const size = chosenSize ?? findFittedSize();
    const pixelSizePx = size / devicePixelRatio;
    street.style.setProperty('--pixel', `${pixelSizePx}px`);
    street.dataset.zoom = nameZoom(pixelSizePx);
    percent.textContent = `${Math.round((pixelSizePx / FULL_SIZE_PX) * 100)}%`;
    farther.disabled = size <= 1;
    closer.disabled = size >= findLargestSize();
  }

  function keepInPlace(around: ScreenPoint, change: () => void): void {
    const room = findNearestRoom(around.y);
    if (!room) return change();
    const before = room.getBoundingClientRect();
    const across = (around.x - before.left) / before.width;
    const down = (around.y - before.top) / before.height;
    change();
    const after = room.getBoundingClientRect();
    street.scrollLeft += after.left + across * after.width - around.x;
    street.scrollTop += after.top + down * after.height - around.y;
  }

  function findNearestRoom(y: number): Element | undefined {
    const distances = [...street.querySelectorAll('.floor-room')].map((room) => {
      const { top, bottom } = room.getBoundingClientRect();
      return { room, distance: Math.max(top - y, y - bottom, 0) };
    });
    return distances.sort((one, other) => one.distance - other.distance)[0]?.room;
  }

  function findMiddle(): ScreenPoint {
    const { left, top, width, height } = street.getBoundingClientRect();
    return { x: left + width / 2, y: top + height / 2 };
  }

  function zoomWithKey({ key, ctrlKey, altKey, metaKey }: KeyboardEvent): void {
    if (street.hidden || ctrlKey || altKey || metaKey) return;
    if (key === '+' || key === '=') zoomBy(1);
    if (key === '-') zoomBy(-1);
    if (key === '0') zoomTo(null);
  }

  function zoomWithWheel(event: WheelEvent): void {
    if (!event.ctrlKey) return;
    event.preventDefault();
    wheelDistance += event.deltaY;
    if (Math.abs(wheelDistance) < WHEEL_STEP) return;
    zoomBy(-Math.sign(wheelDistance), { x: event.clientX, y: event.clientY });
    wheelDistance = 0;
  }

  function isOnBuilding({ target, clientX, clientY }: PointerEvent): boolean {
    const { left, top } = street.getBoundingClientRect();
    const isOnScrollBar =
      clientX >= left + street.clientWidth || clientY >= top + street.clientHeight;
    const isOnCard = target instanceof Element && target.closest('[popover]') !== null;
    return !isOnScrollBar && !isOnCard;
  }

  function startDragging(down: PointerEvent): void {
    if (down.button !== 0 || down.pointerType !== 'mouse' || !isOnBuilding(down)) return;
    const { scrollLeft, scrollTop } = street;
    const dragging = new AbortController();
    const { signal } = dragging;
    const stop = () => {
      dragging.abort();
      street.classList.remove('office-dragging');
    };
    const drag = ({ clientX, clientY, buttons }: PointerEvent) => {
      if (buttons === 0) return stop();
      const right = clientX - down.clientX;
      const below = clientY - down.clientY;
      if (!street.hasPointerCapture(down.pointerId)) {
        if (Math.hypot(right, below) <= DRAG_STARTS_AFTER_PX) return;
        street.setPointerCapture(down.pointerId);
        street.classList.add('office-dragging');
      }
      street.scrollTo({ left: scrollLeft - right, top: scrollTop - below, behavior: 'instant' });
    };
    street.addEventListener('pointermove', drag, { signal });
    street.addEventListener('pointerup', stop, { signal });
    street.addEventListener('pointercancel', stop, { signal });
  }
}

function nameZoom(pixelSizePx: number): 'far' | 'normal' | 'near' {
  if (pixelSizePx < NAMES_ONLY_BELOW_PX) return 'far';
  return pixelSizePx < TASKS_FROM_PX ? 'normal' : 'near';
}

function createZoomButton(sign: string, label: string, zoom: () => void): HTMLButtonElement {
  const button = createElement('button', {
    type: 'button',
    className: 'zoom-button',
    textContent: sign,
    title: label,
  });
  button.addEventListener('click', zoom);
  return button;
}
