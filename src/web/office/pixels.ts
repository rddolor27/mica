export type Brush = CanvasRenderingContext2D;

export type Sprite = readonly string[];

export type SpriteColours = Readonly<Record<string, string>>;

export function fill(
  brush: Brush,
  colour: string,
  left: number,
  top: number,
  width = 1,
  height = 1,
): void {
  brush.fillStyle = colour;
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
