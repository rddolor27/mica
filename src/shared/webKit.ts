export type WebKitState = {
  state: 'ready' | 'installing' | 'missing' | 'notForThisComputer';
  what: string;
  step: string;
  problem: string;
  doneBytes: number;
  totalBytes: number;
};
