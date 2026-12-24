export type HarnessState =
  | 'ready'
  | 'notSignedIn'
  | 'paidPerUse'
  | 'notInstalled'
  | 'signInUnknown';

export type HarnessInfo = {
  id: string;
  label: string;
  logoAddress: string | null;
  strength: string;
  websiteUrl: string;
  state: HarnessState;
  stateText: string;
};
