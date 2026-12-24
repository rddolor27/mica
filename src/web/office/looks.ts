import {
  type AgentId,
  findAgentNumber,
  findRoleId,
  isOwnAgent,
} from '../../shared/agents.ts';
import type { StandardRoleId } from '../../shared/events.ts';
import { pick, turnIntoNumber } from './choices.ts';
import {
  BEANIE,
  BUN,
  CURLS,
  LONG_BOB,
  SHAVED,
  SHORT_HAIR,
  SPIKY_HAIR,
  type Head,
} from './heads.ts';

type BodyPart = 'o' | 'h' | 'H' | 's' | 'S' | 'c' | 'C' | 'a' | 't' | 'p';

export type Extra = 'glasses' | 'headphones' | 'beard' | null;

export type Look = {
  head: Head;
  colours: Record<BodyPart, string>;
  extra: Extra;
};

const ORCHESTRATOR_LOOK: Look = {
  head: SHORT_HAIR,
  colours: {
    o: '#0f1513',
    h: '#c3cad6',
    H: '#eef1f6',
    s: '#9a6440',
    S: '#7f4f31',
    c: '#4a5a54',
    C: '#37453f',
    a: '#eef3f0',
    t: '#3ddc91',
    p: '#262f2c',
  },
  extra: null,
};

const ANALYST_LOOK: Look = {
  head: LONG_BOB,
  colours: {
    o: '#1c1412',
    h: '#a8502f',
    H: '#cc7647',
    s: '#f7cda8',
    S: '#e2ab84',
    c: '#2f9a70',
    C: '#207352',
    a: '#f8f1dd',
    t: '#45b688',
    p: '#33403c',
  },
  extra: null,
};

const WRITER_LOOK: Look = {
  head: LONG_BOB,
  colours: {
    o: '#10110f',
    h: '#2b2724',
    H: '#4d443e',
    s: '#c98d5e',
    S: '#ab7248',
    c: '#a9bdb4',
    C: '#85998f',
    a: '#f3f7f5',
    t: '#207352',
    p: '#38433f',
  },
  extra: 'glasses',
};

const SECOND_WRITER_LOOK: Look = {
  head: CURLS,
  colours: { ...WRITER_LOOK.colours, h: '#7a4a24', H: '#a56b38', s: '#f3c9a2', S: '#dba67c' },
  extra: null,
};

const THIRD_WRITER_LOOK: Look = {
  head: BUN,
  colours: { ...WRITER_LOOK.colours, h: '#d8b04a', H: '#f3d684', s: '#8a5636', S: '#6f4329' },
  extra: null,
};

const QA_LOOK: Look = {
  head: SPIKY_HAIR,
  colours: {
    o: '#0f1513',
    h: '#33403c',
    H: '#5a6a64',
    s: '#eab98c',
    S: '#cf9868',
    c: '#f0f4f2',
    C: '#c2cdc8',
    a: '#2f9a70',
    t: '#2f9a70',
    p: '#4a5753',
  },
  extra: 'glasses',
};

const SECOND_QA_LOOK: Look = {
  head: BEANIE,
  colours: { ...QA_LOOK.colours, h: '#4a3226', H: '#70503d', s: '#b57a4e', S: '#96613b' },
  extra: 'beard',
};

const LOOKS: Record<StandardRoleId, [Look, ...Look[]]> = {
  orchestrator: [ORCHESTRATOR_LOOK],
  'business-analyst': [ANALYST_LOOK],
  writer: [WRITER_LOOK, SECOND_WRITER_LOOK, THIRD_WRITER_LOOK],
  qa: [QA_LOOK, SECOND_QA_LOOK],
};

const OWN_HEADS = [SHORT_HAIR, LONG_BOB, SPIKY_HAIR, CURLS, BUN, BEANIE, SHAVED];

const OWN_EXTRAS: Extra[] = [null, 'headphones', 'glasses', null, 'beard'];

const OWN_HAIR = [
  { h: '#2b2724', H: '#4d443e' },
  { h: '#6b3f26', H: '#8c5838' },
  { h: '#a8502f', H: '#cc7647' },
  { h: '#d2a857', H: '#eccd86' },
  { h: '#8f9893', H: '#b9c7c1' },
];

const OWN_SKIN = [
  { s: '#f7cda8', S: '#e2ab84' },
  { s: '#e3ad80', S: '#c68f63' },
  { s: '#c98d5e', S: '#ab7248' },
  { s: '#9a6440', S: '#7f4f31' },
  { s: '#6f4530', S: '#583523' },
];

const OWN_CLOTHES = [
  { c: '#3ddc91', C: '#239c63', a: '#e4ebe8', t: '#0f1513', p: '#262f2c' },
  { c: '#e4ebe8', C: '#a9b5b0', a: '#3ddc91', t: '#207352', p: '#33403c' },
  { c: '#1f6145', C: '#174a35', a: '#e4ebe8', t: '#93cdb8', p: '#414c48' },
  { c: '#6d7a76', C: '#55625d', a: '#f3f7f5', t: '#3ddc91', p: '#1f2825' },
  { c: '#93cdb8', C: '#6fa995', a: '#1f2825', t: '#1f6145', p: '#38433f' },
  { c: '#262f2c', C: '#1b2321', a: '#93cdb8', t: '#3ddc91', p: '#55625d' },
  { c: '#4f8a76', C: '#3a6b5b', a: '#eef3f0', t: '#e4ebe8', p: '#262f2c' },
];

const ownLooks = new Map<AgentId, Look>();

export function findLook(agentId: AgentId): Look {
  const roleId = findRoleId(agentId);
  if (isOwnAgent(roleId)) return findOwnLook(agentId);
  const looks = LOOKS[roleId];
  return looks[(findAgentNumber(agentId) - 1) % looks.length] ?? looks[0];
}

function findOwnLook(agentId: AgentId): Look {
  const look = ownLooks.get(agentId) ?? createOwnLook(agentId);
  ownLooks.set(agentId, look);
  return look;
}

function createOwnLook(agentId: AgentId): Look {
  const choose = <T>(kind: string, items: readonly T[]) =>
    pick(items, turnIntoNumber(`${kind} ${agentId}`));
  return {
    head: choose('head', OWN_HEADS),
    colours: {
      o: '#0f1513',
      ...choose('hair', OWN_HAIR),
      ...choose('skin', OWN_SKIN),
      ...choose('clothes', OWN_CLOTHES),
    },
    extra: choose('extra', OWN_EXTRAS),
  };
}
