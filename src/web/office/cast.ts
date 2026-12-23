import type { AgentId } from '../../shared/agents.ts';
import { RESTING, type Activity, type AgentState } from '../../shared/agentStates.ts';
import { readAgentState, type GoalView } from '../../shared/goalView.ts';
import type { AgentPicture, WalkPicture } from './agentArt.ts';
import type { WalkLeg } from './characters.ts';
import type { RoomPlan } from './roomPlan.ts';

export const COURIER_ID: AgentId = 'orchestrator';

const MAX_WAITING_STATES = 3;
const HURRIED_HOLD_MS = 500;
const CELEBRATION_MS = 1100;
const GIVING_MS = 350;
const STEP_MS = 110;
const MAX_WALK_MS = 1000;
const STOPPING_DISTANCE = 25;
const LONG_AGO_MS = 10_000;
const STILL_PICTURE_MS = 2700;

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

const BUSY_FRAME_MS = 80;

const FRAME_MS: Partial<Record<Activity, number>> = {
  reading: BUSY_FRAME_MS,
  searching: BUSY_FRAME_MS,
  thinking: BUSY_FRAME_MS,
  writing: BUSY_FRAME_MS,
  checking: BUSY_FRAME_MS,
  needsOwner: 300,
  problem: 250,
};

type Actor = { shown: AgentState; shownAtMs: number; waiting: AgentState[] };

type Walk = {
  leg: WalkLeg;
  targetId: AgentId;
  fromSeat: number;
  toSeat: number;
  startedAtMs: number;
  durationMs: number;
};

function hasJustStarted(goal: GoalView): boolean {
  return goal.modelCallCount === 0 && goal.conversation.length === 1;
}

export class Cast {
  readonly #seatIds: AgentId[];
  readonly #homeSeat: number;
  readonly #actors: Map<AgentId, Actor>;
  #goalId: string | undefined;
  #walk: Walk | null = null;
  #walkedHandover: AgentState | null = null;

  constructor(seatIds: AgentId[]) {
    this.#seatIds = seatIds;
    this.#homeSeat = seatIds.indexOf(COURIER_ID);
    this.#actors = new Map(
      seatIds.map((id) => [id, { shown: RESTING, shownAtMs: 0, waiting: [] }]),
    );
  }

  follow(goal: GoalView | undefined, nowMs: number): void {
    if (goal?.id !== this.#goalId) this.#openGoal(goal, nowMs);
    if (!goal) return;
    for (const [id, actor] of this.#actors) queueState(actor, readAgentState(goal, id));
  }

  advance(nowMs: number, bayWidth: number, canMove: boolean): void {
    this.#advanceWalk(nowMs, bayWidth);
    this.#showNextState(COURIER_ID, nowMs);
    if (canMove) this.#startWaitingHandover(nowMs, bayWidth);
    for (const id of this.#seatIds) this.#showNextState(id, nowMs);
  }

  settle(nowMs: number): void {
    for (const actor of this.#actors.values()) {
      actor.shown = actor.waiting.at(-1) ?? actor.shown;
      actor.shownAtMs = nowMs - LONG_AGO_MS;
      actor.waiting = [];
    }
    this.#walk = null;
    this.#walkedHandover = this.#readActor(COURIER_ID).shown;
  }

  readShownState(id: AgentId): AgentState {
    return this.#readActor(id).shown;
  }

  isWalking(): boolean {
    return this.#walk !== null;
  }

  findNextFrameDelayMs(nowMs: number, canMove: boolean): number | null {
    const delays = [...this.#actors.values()].flatMap((actor) => {
      if (actor.waiting.length > 0) return [BUSY_FRAME_MS];
      if (!canMove) return [];
      return isCelebrating(actor, nowMs) ? [BUSY_FRAME_MS] : (FRAME_MS[actor.shown.activity] ?? []);
    });
    return delays.length > 0 ? Math.min(...delays) : null;
  }

  createPictures(nowMs: number, plan: RoomPlan, canMove: boolean): AgentPicture[] {
    return [...this.#actors].map(([agentId, actor]) => {
      const elapsedMs = canMove ? nowMs - actor.shownAtMs : STILL_PICTURE_MS;
      return {
        agentId,
        centre: plan.seatCentres.get(agentId) ?? 0,
        activity: actor.shown.activity,
        beat: (beatMs, beatCount) => Math.floor(elapsedMs / beatMs) % beatCount,
        isCelebrating: canMove && isCelebrating(actor, nowMs),
        holdsPaper: !canMove && actor.shown.activity === 'handingOver',
        handoverDirection: this.#findHandoverDirection(actor.shown),
        walk: agentId === COURIER_ID ? this.#createWalkPicture(nowMs, plan) : null,
      };
    });
  }

  #openGoal(goal: GoalView | undefined, nowMs: number): void {
    this.#goalId = goal?.id;
    for (const [id, actor] of this.#actors) {
      actor.waiting = [];
      actor.shown = goal && !hasJustStarted(goal) ? readAgentState(goal, id) : RESTING;
    }
    this.settle(nowMs);
  }

  #showNextState(id: AgentId, nowMs: number): void {
    const actor = this.#readActor(id);
    const next = actor.waiting[0];
    if (!next || !this.#canChange(id, actor, nowMs)) return;
    actor.waiting.shift();
    actor.shown = next;
    actor.shownAtMs = nowMs;
  }

  #canChange(id: AgentId, actor: Actor, nowMs: number): boolean {
    if (this.#walk && this.#walk.leg !== 'returning' && id === COURIER_ID) return false;
    const isWaitingForPaper = this.#walk?.leg === 'carrying' && this.#walk.targetId === id;
    if (isWaitingForPaper && !(actor.shown.activity in FRAME_MS)) return false;
    const holdMs = HOLD_MS[actor.shown.activity];
    const shortestHoldMs = actor.waiting.length > 1 ? Math.min(holdMs, HURRIED_HOLD_MS) : holdMs;
    return nowMs - actor.shownAtMs >= shortestHoldMs;
  }

  #startWaitingHandover(nowMs: number, bayWidth: number): void {
    const { shown } = this.#readActor(COURIER_ID);
    const targetId = shown.handsTo;
    if (!targetId || shown === this.#walkedHandover) return;
    const targetSeat = this.#seatIds.indexOf(targetId);
    const homeSide = Math.sign(this.#homeSeat - targetSeat);
    this.#walkedHandover = shown;
    this.#walk = this.#createWalk(
      'carrying',
      targetId,
      targetSeat + (homeSide * STOPPING_DISTANCE) / bayWidth,
      nowMs,
      bayWidth,
    );
  }

  #advanceWalk(nowMs: number, bayWidth: number): void {
    const walk = this.#walk;
    if (!walk || nowMs - walk.startedAtMs < walk.durationMs) return;
    if (walk.leg === 'carrying') {
      this.#walk = {
        ...walk,
        leg: 'giving',
        fromSeat: walk.toSeat,
        startedAtMs: nowMs,
        durationMs: GIVING_MS,
      };
    } else if (walk.leg === 'giving') {
      this.#walk = this.#createWalk('returning', walk.targetId, this.#homeSeat, nowMs, bayWidth);
    } else {
      this.#walk = null;
    }
  }

  #createWalk(
    leg: WalkLeg,
    targetId: AgentId,
    toSeat: number,
    nowMs: number,
    bayWidth: number,
  ): Walk {
    const fromSeat = this.#findCourierSeat(nowMs);
    const distance = Math.abs(toSeat - fromSeat) * bayWidth;
    const durationMs = Math.min(MAX_WALK_MS, 300 + distance * 5);
    return { leg, targetId, fromSeat, toSeat, startedAtMs: nowMs, durationMs };
  }

  #findCourierSeat(nowMs: number): number {
    if (!this.#walk) return this.#homeSeat;
    const { fromSeat, toSeat, startedAtMs, durationMs } = this.#walk;
    const progress = Math.min(1, (nowMs - startedAtMs) / durationMs);
    return fromSeat + (toSeat - fromSeat) * progress;
  }

  #findHandoverDirection({ handsTo }: AgentState): number {
    return handsTo ? Math.sign(this.#seatIds.indexOf(handsTo) - this.#homeSeat) : 0;
  }

  #createWalkPicture(nowMs: number, plan: RoomPlan): WalkPicture | null {
    if (!this.#walk) return null;
    const { leg, targetId, fromSeat, toSeat, startedAtMs } = this.#walk;
    const seatsFromHome = this.#findCourierSeat(nowMs) - this.#homeSeat;
    const homeCentre = plan.seatCentres.get(COURIER_ID) ?? 0;
    const heading =
      leg === 'giving' ? this.#seatIds.indexOf(targetId) - this.#homeSeat : toSeat - fromSeat;
    return {
      centre: Math.round(homeCentre + seatsFromHome * plan.bayWidth),
      facesLeft: heading < 0,
      stepIndex: leg === 'giving' ? 0 : Math.floor((nowMs - startedAtMs) / STEP_MS),
      leg,
    };
  }

  #readActor(id: AgentId): Actor {
    const actor = this.#actors.get(id);
    if (!actor) throw new Error(`The office has no desk for ${id}`);
    return actor;
  }
}

function queueState(actor: Actor, state: AgentState): void {
  const latest = actor.waiting.at(-1) ?? actor.shown;
  if (latest === state) return;
  const isSamePose = latest.activity === state.activity && state.activity !== 'handingOver';
  if (!isSamePose) {
    actor.waiting = [...actor.waiting, state].slice(-MAX_WAITING_STATES);
  } else if (actor.waiting.length > 0) {
    actor.waiting[actor.waiting.length - 1] = state;
  } else {
    actor.shown = state;
  }
}

function isCelebrating(actor: Actor, nowMs: number): boolean {
  return actor.shown.activity === 'done' && nowMs - actor.shownAtMs < CELEBRATION_MS;
}
