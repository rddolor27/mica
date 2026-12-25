import { tint } from '../colour/tint.ts';

export type Brush = CanvasRenderingContext2D;

export type Sprite = readonly string[];

export type SpriteColours = Readonly<Record<string, string>>;

export function createBrush(canvas: HTMLCanvasElement): Brush {
  const brush = canvas.getContext('2d');
  if (!brush) throw new Error('This browser cannot draw the office');
  return brush;
}

export function sizeForScreen(
  brush: Brush,
  artWidth: number,
  artHeight: number,
  pixelSizePx: number,
): void {
  const { canvas } = brush;
  const screenPixels = Math.max(1, Math.ceil(pixelSizePx * devicePixelRatio - 0.01));
  canvas.width = artWidth * screenPixels;
  canvas.height = artHeight * screenPixels;
  canvas.style.width = `${artWidth * pixelSizePx}px`;
  canvas.style.height = `${artHeight * pixelSizePx}px`;
  brush.imageSmoothingEnabled = false;
  brush.setTransform(screenPixels, 0, 0, screenPixels, 0, 0);
}

export function sizeForArt({ canvas }: Brush, artWidth: number, artHeight: number): void {
  canvas.width = artWidth;
  canvas.height = artHeight;
  setArtSize(canvas, artWidth, artHeight);
}

export function setArtSize({ style }: HTMLElement, artWidth: number, artHeight: number): void {
  style.setProperty('--art-width', String(artWidth));
  style.setProperty('--art-height', String(artHeight));
}

export function fill(
  brush: Brush,
  colour: string,
  left: number,
  top: number,
  width = 1,
  height = 1,
): void {
  brush.fillStyle = tint(colour);
  brush.fillRect(left, top, width, height);
}

export function drawFramedBox(
  brush: Brush,
  frameColour: string,
  innerColour: string,
  left: number,
  top: number,
  width: number,
  height: number,
): void {
  fill(brush, frameColour, left, top, width, height);
  fill(brush, innerColour, left + 1, top + 1, width - 2, height - 2);
}

export function drawSprite(
  brush: Brush,
  sprite: Sprite,
  colours: SpriteColours,
  left: number,
  top: number,
  isMirrored = false,
): void {
  sprite.forEach((row, rowIndex) => {
    for (let column = 0; column < row.length; column++) {
      const colour = colours[row.charAt(isMirrored ? row.length - 1 - column : column)];
      if (colour) fill(brush, colour, left + column, top + rowIndex);
    }
  });
}
