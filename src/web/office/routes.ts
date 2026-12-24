export type Point = { x: number; y: number };

export type Heading = 'left' | 'right' | 'up' | 'down';

export type Lanes = { aisles: number[]; corridors: number[] };

export type RoutePoint = Point & { heading: Heading };

export function planRoute(from: Point, to: Point, lanes: Lanes): Point[] {
  const startLane = findLane(from, lanes);
  const endLane = findLane(to, lanes);
  const inOwnLane = { x: from.x, y: startLane };
  const inTargetLane = { x: to.x, y: endLane };
  if (startLane === endLane) return removeStops([from, inOwnLane, inTargetLane, to]);
  const routes = lanes.corridors.map((x) =>
    removeStops([from, inOwnLane, { x, y: startLane }, { x, y: endLane }, inTargetLane, to]),
  );
  return routes.reduce((best, route) => (measureRoute(route) < measureRoute(best) ? route : best));
}

export function measureRoute(route: Point[]): number {
  return listLegs(route).reduce((total, [from, to]) => total + measureLeg(from, to), 0);
}

export function findPointOnRoute(route: Point[], distance: number): RoutePoint {
  let distanceLeft = distance;
  let lastHeading: Heading = 'down';
  for (const [from, to] of listLegs(route)) {
    const length = measureLeg(from, to);
    lastHeading = findHeading(from, to);
    if (distanceLeft <= length) {
      const share = distanceLeft / length;
      return {
        x: Math.round(from.x + (to.x - from.x) * share),
        y: Math.round(from.y + (to.y - from.y) * share),
        heading: lastHeading,
      };
    }
    distanceLeft -= length;
  }
  const end = route.at(-1) as Point;
  return { ...end, heading: lastHeading };
}

function findLane({ x, y }: Point, { aisles, corridors }: Lanes): number {
  if (corridors.includes(x)) return y;
  return aisles.reduce((nearest, aisle) =>
    Math.abs(aisle - y) < Math.abs(nearest - y) ? aisle : nearest,
  );
}

function removeStops(route: Point[]): Point[] {
  return route.filter(({ x, y }, index) => {
    const previous = route[index - 1];
    return !previous || previous.x !== x || previous.y !== y;
  });
}

function listLegs(route: Point[]): [Point, Point][] {
  return route.slice(1).map((to, index) => [route[index] as Point, to]);
}

function measureLeg(from: Point, to: Point): number {
  return Math.abs(to.x - from.x) + Math.abs(to.y - from.y);
}

function findHeading(from: Point, to: Point): Heading {
  if (from.x !== to.x) return to.x < from.x ? 'left' : 'right';
  return to.y < from.y ? 'up' : 'down';
}
