import type { AskedAction } from './events.ts';

export function describeAction(action: AskedAction): string {
  switch (action.kind) {
    case 'changeFile':
      return `${action.isNew ? 'make' : 'change'} ${action.path}`;
    case 'runCommand':
      return `run ${action.command}`;
    case 'openSite':
      return `open ${action.address}`;
    case 'press':
      return `press "${action.label}" on ${action.page}`;
    case 'fillIn':
      return `fill in ${action.fields.map(({ label }) => `"${label}"`).join(', ')} on ${action.page}`;
    case 'useApp':
      return `use "${action.title}" of ${action.appName}`;
  }
}
