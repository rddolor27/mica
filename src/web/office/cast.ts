import type { AgentId } from '../../shared/agents.ts';
import { RESTING, type Activity, type AgentState } from '../../shared/agentStates.ts';
import { readAgentState, type GoalView } from '../../shared/goalView.ts';
import { findStandingPlace, type AgentPicture, type Stance } from './agentArt.ts';
import { STANDING_HEIGHT } from './characters.ts';
import { turnIntoNumber } from './choices.ts';
import type { Spot } from './lounge.ts';
import type { RoomPlan, Seat } from './roomPlan.ts';
import { findPointOnRoute, measureRoute, planRoute, type Point } from './routes.ts';

export const COURIER_ID: AgentId = 'orchestrator';

const MAX_WAITING_STATES = 3;
const HURRIED_HOLD_MS = 500;
const CELEBRATION_MS = 1100;
const GIVING_MS = 350;
const STEP_MS = 120;
const LONG_AGO_MS = 60_000;
const STILL_PICTURE_MS = 2700;

const STROLL_SPEED = 26;
const HURRY_SPEED = 150;
const MAX_HURRY_MS = 1500;
const STOPPING_DISTANCE = 22;

const MIN_STAY_MS = 6000;
const STAY_SPREAD_MS = 14_000;
const VISITS_BETWEEN_DESK_BREAKS = 4;
const NEAR_SPOT_COUNT = 6;

const HOLD_MS: Record<Activity, number> = {
  resting: 0,
  handingOver: 900,
  reading: 900,
  searching: 900,
  thinking: 900,
  writing: 900,
  checking: 900,
  needsOwner: 0,
  problem: 900,
  foundProblems: 900,
  done: 700,
};

const IDLE_AFTER_MS: Partial<Record<Activity, number>> = {
  resting: 0,
  handingOver: 2500,
  done: 2500,
  foundProblems: 6000,
};

const BUSY_FRAME_MS = 80;
const WALKING_FRAME_MS = 50;
const IDLE_FRAME_MS = 450;

const FRAME_MS: Partial<Record<Activity, number>> = {
  reading: BUSY_FRAME_MS,
  searching: BUSY_FRAME_MS,
  thinking: BUSY_FRAME_MS,
  writing: BUSY_FRAME_MS,
  checking: BUSY_FRAME_MS,
  needsOwner: 300,
  problem: 250,
};

type Trip = {
  purpose: 'strolling' | 'hurrying' | 'carrying' | 'giving';
  route: Point[];
  length: number;
  startedAtMs: number;
  durationMs: number;
  targetId: AgentId | null;
};

type Actor = {
  id: AgentId;
  seat: Seat;
  shown: AgentState;
  shownAtMs: number;
  waiting: AgentState[];
  spot: Spot | null;
  arrivedAtMs: number;
  leavesAtMs: number;
  visitCount: number;
  trip: Trip | null;
  placedFor: AgentState | null;
};

export class Cast {
  readonly #plan: RoomPlan;
  readonly #floorKey: string;
  readonly #actors: Map<AgentId, Actor>;
  #goalId: string | null | undefined = null;
  #walkedHandover: AgentState | null = null;

  constructor(plan: RoomPlan, floorKey: string) {
    this.#plan = plan;
    this.#floorKey = floorKey;
    this.#actors = new Map([...plan.seats].map(([id, seat]) => [id, createActor(id, seat)]));
  }

  follow(goal: GoalView | undefined, nowMs: number): void {
    if (goal?.id !== this.#goalId) this.#openGoal(goal, nowMs);
    if (!goal) return;
    for (const actor of this.#actors.values()) queueState(actor, readAgentState(goal, actor.id));
  }

  advance(nowMs: number, canMove: boolean): void {
    const courier = this.#readActor(COURIER_ID);
    for (const actor of this.#actors.values()) this.#finishTrip(actor, nowMs);
    this.#showNextState(courier, nowMs);
    if (canMove) this.#startWaitingHandover(courier, nowMs);
    for (const actor of this.#actors.values()) this.#showNextState(actor, nowMs);
    for (const actor of this.#actors.values()) {
      if (canMove) this.#moveOn(actor, nowMs);
      else this.#placeAtOnce(actor, nowMs);
    }
  }

  settle(nowMs: number): void {
    for (const actor of this.#actors.values()) {
      actor.shown = actor.waiting.at(-1) ?? actor.shown;
      actor.shownAtMs = nowMs - LONG_AGO_MS;
      actor.waiting = [];
      actor.trip = null;
    }
    this.#walkedHandover = this.#readActor(COURIER_ID).shown;
    for (const actor of this.#actors.values()) this.#placeAtOnce(actor, nowMs);
  }

  readShownState(id: AgentId): AgentState {
    return this.#readActor(id).shown;
  }

  findNextFrameDelayMs(nowMs: number, canMove: boolean): number | null {
    const delays = [...this.#actors.values()].flatMap((actor) => {
      if (canMove && actor.trip) return [WALKING_FRAME_MS];
      if (actor.waiting.length > 0) return [BUSY_FRAME_MS];
      if (!canMove) return [];
      if (isCelebrating(actor, nowMs)) return [BUSY_FRAME_MS];
      return [FRAME_MS[actor.shown.activity] ?? IDLE_FRAME_MS];
    });
    return delays.length > 0 ? Math.min(...delays) : null;
  }

  createPictures(nowMs: number, canMove: boolean): AgentPicture[] {
    return [...this.#actors.values()].map((actor) => {
      const { id, seat, shown } = actor;
      return {
        agentId: id,
        seat,
        activity: shown.activity,
        stance: this.#findStance(actor, nowMs),
        beat: createBeat(canMove ? nowMs - actor.shownAtMs : STILL_PICTURE_MS),
        idleBeat: createBeat(canMove ? nowMs - actor.arrivedAtMs : 0),
        isIdle: isIdle(actor, nowMs),
        isCelebrating: canMove && isCelebrating(actor, nowMs),
        handoverDirection: this.#findHandoverDirection(actor),
        holdsPaper: !canMove && shown.activity === 'handingOver',
      };
    });
  }

  findAgentAt({ x, y }: Point, nowMs: number): AgentId | null {
    const found = [...this.#actors.values()].find((actor) => {
      const place = findStandingPlace(this.#findStance(actor, nowMs));
      return place && Math.abs(place.x - x) <= 9 && y <= place.y && y >= place.y - STANDING_HEIGHT;
    });
    return found?.id ?? null;
  }

  #openGoal(goal: GoalView | undefined, nowMs: number): void {
    this.#goalId = goal?.id;
    for (const actor of this.#actors.values()) {
      actor.waiting = [];
      actor.shown = goal && !hasJustStarted(goal) ? readAgentState(goal, actor.id) : RESTING;
    }
    this.settle(nowMs);
  }

  #showNextState(actor: Actor, nowMs: number): void {
    const next = actor.waiting[0];
    if (!next || !this.#canChange(actor, nowMs)) return;
    actor.waiting.shift();
    actor.shown = next;
    actor.shownAtMs = nowMs;
    actor.leavesAtMs = nowMs + (IDLE_AFTER_MS[next.activity] ?? 0) + (this.#choose(actor) % 3000);
  }

  #canChange(actor: Actor, nowMs: number): boolean {
    const { trip, shown, waiting } = actor;
    if (waiting[0] && isUrgent(waiting[0])) return true;
    if (trip?.purpose === 'carrying' || trip?.purpose === 'giving') return false;
    const courierTrip = this.#readActor(COURIER_ID).trip;
    const isWaitingForPaper =
      courierTrip?.purpose === 'carrying' && courierTrip.targetId === actor.id;
    if (isWaitingForPaper && !(shown.activity in FRAME_MS)) return false;
    const holdMs = HOLD_MS[shown.activity];
    const shortestHoldMs = waiting.length > 1 ? Math.min(holdMs, HURRIED_HOLD_MS) : holdMs;
    return nowMs - actor.shownAtMs >= shortestHoldMs;
  }

  #startWaitingHandover(courier: Actor, nowMs: number): void {
    const target = courier.shown.handsTo && this.#actors.get(courier.shown.handsTo);
    if (!target || courier.shown === this.#walkedHandover) return;
    this.#walkedHandover = courier.shown;
    const to = { x: target.seat.centre + STOPPING_DISTANCE, y: target.seat.aisle };
    this.#startTrip(courier, 'carrying', to, nowMs, target.id);
  }

  #moveOn(actor: Actor, nowMs: number): void {
    const { trip, spot } = actor;
    if (!isIdle(actor, nowMs)) {
      const isStrolling = spot !== null || trip?.purpose === 'strolling';
      const isStillDelivering = trip?.purpose === 'carrying' || trip?.purpose === 'giving';
      if (isStrolling || (isStillDelivering && isUrgent(actor.shown))) {
        this.#goToSeat(actor, nowMs);
      }
      return;
    }
    if (trip || nowMs < actor.leavesAtMs) return;
    const nextSpot = this.#chooseSpot(actor, nowMs);
    if (nextSpot === actor.spot) return this.#stay(actor, nowMs);
    const to = nextSpot ?? findStandingPoint(actor.seat);
    this.#startTrip(actor, 'strolling', to, nowMs);
    actor.spot = nextSpot;
  }

  #placeAtOnce(actor: Actor, nowMs: number): void {
    actor.trip = null;
    const isResting = isIdle(actor, nowMs);
    if (!isResting) actor.spot = null;
    if (!isResting || actor.placedFor === actor.shown) return;
    actor.placedFor = actor.shown;
    actor.spot = this.#chooseSpot(actor, nowMs);
    this.#stay(actor, nowMs);
  }

  #goToSeat(actor: Actor, nowMs: number): void {
    this.#startTrip(actor, 'hurrying', findStandingPoint(actor.seat), nowMs);
    actor.spot = null;
  }

  #startTrip(
    actor: Actor,
    purpose: Trip['purpose'],
    to: Point,
    nowMs: number,
    targetId: AgentId | null = null,
  ): void {
    const route = planRoute(this.#findPoint(actor, nowMs), to, this.#plan.lanes);
    const length = measureRoute(route);
    const durationMs =
      purpose === 'strolling'
        ? (length / STROLL_SPEED) * 1000
        : Math.min(MAX_HURRY_MS, 200 + (length / HURRY_SPEED) * 1000);
    actor.trip = { purpose, route, length, startedAtMs: nowMs, durationMs, targetId };
    actor.spot = null;
  }

  #finishTrip(actor: Actor, nowMs: number): void {
    const { trip } = actor;
    if (!trip || nowMs - trip.startedAtMs < trip.durationMs) return;
    if (trip.purpose === 'carrying') {
      actor.trip = { ...trip, purpose: 'giving', startedAtMs: nowMs, durationMs: GIVING_MS };
    } else if (trip.purpose === 'giving') {
      this.#goToSeat(actor, nowMs);
    } else {
      actor.trip = null;
      this.#stay(actor, nowMs);
    }
  }

  #stay(actor: Actor, nowMs: number): void {
    actor.arrivedAtMs = nowMs;
    actor.visitCount++;
    actor.leavesAtMs = nowMs + MIN_STAY_MS + (this.#choose(actor) % STAY_SPREAD_MS);
  }

  #chooseSpot(actor: Actor, nowMs: number): Spot | null {
    const choice = this.#choose(actor);
    if (choice % VISITS_BETWEEN_DESK_BREAKS === 0) return null;
    const taken = [...this.#actors.values()].map(({ spot }) => spot);
    const here = this.#findPoint(actor, nowMs);
    const nearSpots = this.#plan.spots
      .filter((spot) => !taken.includes(spot))
      .map((spot) => ({ spot, distance: measureRoute([here, spot]) }))
      .sort((one, other) => one.distance - other.distance)
      .slice(0, NEAR_SPOT_COUNT);
    return nearSpots[choice % nearSpots.length]?.spot ?? null;
  }

  #choose({ id, visitCount }: Actor): number {
    return turnIntoNumber(`${this.#floorKey} ${visitCount} ${id}`);
  }

  #findPoint(actor: Actor, nowMs: number): Point {
    const { trip, spot, seat } = actor;
    if (!trip) return spot ?? findStandingPoint(seat);
    const { x, y } = findPointOnRoute(trip.route, trip.length * findProgress(trip, nowMs));
    return { x, y };
  }

  #findStance(actor: Actor, nowMs: number): Stance {
    const { trip, spot } = actor;
    if (trip?.purpose === 'giving') return { kind: 'giving', at: trip.route.at(-1) as Point };
    if (trip) {
      const { heading, ...at } = findPointOnRoute(
        trip.route,
        trip.length * findProgress(trip, nowMs),
      );
      return {
        kind: 'walking',
        at,
        heading,
        stepIndex: Math.floor((nowMs - trip.startedAtMs) / STEP_MS),
        holdsPaper: trip.purpose === 'carrying',
      };
    }
    if (spot) return { kind: 'atSpot', at: spot, spot, hasPartner: this.#hasPartner(spot) };
    return { kind: isIdle(actor, nowMs) ? 'atDesk' : 'seated' };
  }

  #hasPartner({ partnerX, y }: Spot): boolean {
    return [...this.#actors.values()].some(
      ({ spot, trip }) => !trip && spot?.x === partnerX && spot.y === y,
    );
  }

  #findHandoverDirection({ seat, shown }: Actor): number {
    const target = shown.handsTo && this.#actors.get(shown.handsTo);
    return target ? Math.sign(target.seat.centre - seat.centre) : 0;
  }

  #readActor(id: AgentId): Actor {
    const actor = this.#actors.get(id);
    if (!actor) throw new Error(`The office has no desk for ${id}`);
    return actor;
  }
}

function createActor(id: AgentId, seat: Seat): Actor {
  return {
    id,
    seat,
    shown: RESTING,
    shownAtMs: 0,
    waiting: [],
    spot: null,
    arrivedAtMs: 0,
    leavesAtMs: 0,
    visitCount: 0,
    trip: null,
    placedFor: null,
  };
}

function hasJustStarted(goal: GoalView): boolean {
  return goal.modelCallCount === 0 && goal.conversation.length === 1;
}

function findStandingPoint({ centre, aisle }: Seat): Point {
  return { x: centre, y: aisle };
}

function findProgress({ startedAtMs, durationMs }: Trip, nowMs: number): number {
  return durationMs === 0 ? 1 : Math.min(1, (nowMs - startedAtMs) / durationMs);
}

function createBeat(elapsedMs: number): AgentPicture['beat'] {
  return (beatMs, beatCount) => Math.floor(elapsedMs / beatMs) % beatCount;
}

function queueState(actor: Actor, state: AgentState): void {
  const latest = actor.waiting.at(-1) ?? actor.shown;
  if (latest === state) return;
  if (isUrgent(state)) {
    actor.waiting = [state];
    return;
  }
  const isSamePose = latest.activity === state.activity && state.activity !== 'handingOver';
  if (!isSamePose) {
    actor.waiting = [...actor.waiting, state].slice(-MAX_WAITING_STATES);
  } else if (actor.waiting.length > 0) {
    actor.waiting[actor.waiting.length - 1] = state;
  } else {
    actor.shown = state;
  }
}

function isUrgent({ activity }: AgentState): boolean {
  return activity === 'needsOwner' || activity === 'problem';
}

function isCelebrating(actor: Actor, nowMs: number): boolean {
  return actor.shown.activity === 'done' && nowMs - actor.shownAtMs < CELEBRATION_MS;
}

function isIdle({ shown, shownAtMs, waiting, trip }: Actor, nowMs: number): boolean {
  if (trip?.purpose === 'carrying' || trip?.purpose === 'giving') return false;
  const idleAfterMs = IDLE_AFTER_MS[shown.activity];
  return idleAfterMs !== undefined && waiting.length === 0 && nowMs - shownAtMs >= idleAfterMs;
}
