import type { ModelFailure } from '../../model.ts';
import type { HarnessFacts } from '../harness.ts';

export function failAsNotSetUp(message: string): ModelFailure {
  return { ok: false, kind: 'notSetUp', message };
}

export function failAsNotSignedIn({ label, howToSignIn }: HarnessFacts): ModelFailure {
  return failAsNotSetUp(`Nobody is signed in to ${label}. ${howToSignIn}`);
}
