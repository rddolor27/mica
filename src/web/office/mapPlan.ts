const PLACE_GAP_PX = 16;
const NARROWEST_PLACE_PX = 160;
const LABEL_PX = 74;
const PIN_PX = 38;
const EDGE_PX = 28;
const SIDE_PX = 12;
const MOST_SHIFT_SHARE = 0.05;
const LARGEST_PIXEL_SIZE_PX = 2;
const SMALLEST_PIXEL_SIZE_PX = 1;

export type Spot = { x: number; y: number };

export type MapPlan = { heightPx: number; pixelSizePx: number; spots: Spot[] };

export type Land = { widthPx: number; heightPx: number };

export type Art = { width: number; heights: number[] };

export function planMap(land: Land, art: Art): MapPlan {
  const placeWidthPx = Math.max(NARROWEST_PLACE_PX, art.width * LARGEST_PIXEL_SIZE_PX) + PLACE_GAP_PX;
  const mostColumns = Math.max(1, Math.floor((land.widthPx - SIDE_PX * 2) / placeWidthPx));
  const evenColumns = Math.round(Math.sqrt((art.heights.length * land.widthPx) / land.heightPx));
  const fewestColumns = Math.min(mostColumns, Math.max(1, evenColumns));
  const plans = [LARGEST_PIXEL_SIZE_PX, SMALLEST_PIXEL_SIZE_PX].flatMap((pixelSizePx) =>
    Array.from({ length: mostColumns - fewestColumns + 1 }, (_, index) =>
      arrangePlaces(land, art, { pixelSizePx, placeWidthPx, columns: fewestColumns + index }),
    ),
  );
  const fittingPlan = plans.find(({ heightPx }) => heightPx <= land.heightPx);
  return fittingPlan ?? (plans.at(-1) as MapPlan);
}

type Grid = { pixelSizePx: number; placeWidthPx: number; columns: number };

function arrangePlaces(
  { widthPx, heightPx }: Land,
  art: Art,
  { pixelSizePx, placeWidthPx, columns }: Grid,
): MapPlan {
  const rows = Array.from({ length: Math.ceil(art.heights.length / columns) }, (_, row) =>
    art.heights.slice(row * columns, (row + 1) * columns),
  );
  const rowHeightsPx = rows.map((heights) => Math.max(...heights) * pixelSizePx + LABEL_PX + PIN_PX);
  const usedHeightPx = rowHeightsPx.reduce((sum, height) => sum + height, EDGE_PX * 2);
  const landHeightPx = Math.max(heightPx, usedHeightPx);
  const spareRowPx = (landHeightPx - usedHeightPx) / (rows.length + 1);
  let bottom = EDGE_PX;
  const spots = rows.flatMap((heights, row) => {
    bottom += spareRowPx + (rowHeightsPx[row] ?? 0);
    const y = bottom - LABEL_PX;
    const stepPx = widthPx / heights.length;
    const mostShiftPx = Math.max(0, (stepPx - placeWidthPx) / 2);
    const shiftPx = Math.min(mostShiftPx, widthPx * MOST_SHIFT_SHARE) * (row % 2 === 0 ? -1 : 1);
    return heights.map((_, column) => ({
      x: Math.round(stepPx * (column + 0.5) + (rows.length > 1 ? shiftPx : 0)),
      y: Math.round(y),
    }));
  });
  return { heightPx: landHeightPx, pixelSizePx, spots };
}
