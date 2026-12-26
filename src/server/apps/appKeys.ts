import type { AppAddress, AppSetup, NamedValue } from '../../shared/apps.ts';
import { refuse, type Refusal } from '../folderWork/workFolder.ts';
import { isSecretName } from '../secrets.ts';

const REFERENCE = /\$\{([A-Za-z_]\w*)(?::-([^}]*))?\}/g;
const OTHER_WAYS_TO_REFER = [/\$\{env:([A-Za-z_]\w*)\}/g, /\$\{input:([\w-]+)\}/g];
const SECRET_HEADER = /^(authorization|cookie|proxy-authorization)$/i;
const SECRET_OPTION = /^--?[\w-]*(key|token|secret|password)$/i;
const SCHEME = /^(Bearer|Basic|Token|Bot)\s+/i;
const WORK_FOLDER_NAME = 'CLAUDE_PROJECT_DIR';

type ChangeText = (text: string) => string;

export function nameClientSecret(appName: string): string {
  return `${startKeyName(appName)}_CLIENT_SECRET`;
}

export function fillInKeys(
  setup: AppSetup,
  workFolder: string,
  closedNames: string[],
): { ok: true; setup: AppSetup } | Refusal {
  const missing = new Set<string>();
  const closed = new Set<string>();
  const filled = changeTexts(setup, (text) =>
    text.replace(REFERENCE, (_, name: string, otherwise?: string) => {
      if (name === WORK_FOLDER_NAME) return workFolder;
      if (closedNames.includes(name)) closed.add(name);
      const value = process.env[name]?.trim() || otherwise;
      if (value === undefined) missing.add(name);
      return value ?? '';
    }),
  );
  if (closed.size > 0) {
    return refuse(
      `${[...closed].join(', ')} belongs to a model provider, so an app never gets it. Give the app its own key under another name.`,
    );
  }
  if (missing.size > 0) {
    return refuse(
      `Put ${[...missing].join(' and ')} in the .env file. Then close Mica and open it again.`,
    );
  }
  return { ok: true, setup: filled };
}

export function hasOwnKey({ headers }: AppAddress): boolean {
  return headers.some(({ name }) => name.toLowerCase() === 'authorization');
}

export function hideKeys(setup: AppSetup): { setup: AppSetup; hiddenNames: string[] } {
  const hiddenNames: string[] = [];
  const hide = (value: string, wantedName?: string): string => {
    if (value === '' || refersToKey(value)) return value;
    const name = wantedName ?? nameNextKey(`${startKeyName(setup.name)}_KEY`, hiddenNames);
    hiddenNames.push(name);
    return `\${${name}}`;
  };
  const { program, address } = setup;
  const safeSetup: AppSetup = {
    ...setup,
    ...(program && {
      program: {
        ...program,
        arguments: hideInArguments(program.arguments, hide),
        variables: program.variables.map(({ name, value }) => ({
          name,
          value: isSecretName(name) ? hide(value, name) : value,
        })),
      },
    }),
    ...(address && {
      address: {
        ...address,
        url: hideInAddress(address.url, hide),
        headers: address.headers.map(({ name, value }) => ({
          name,
          value: isSecretHeader(name) ? hideAfterScheme(value, hide) : value,
        })),
      },
    }),
  };
  return { setup: safeSetup, hiddenNames };
}

export function useOneWayToRefer(setup: AppSetup): AppSetup {
  return changeTexts(setup, (text) =>
    OTHER_WAYS_TO_REFER.reduce(
      (changed, pattern) =>
        changed.replace(
          pattern,
          (_, name: string) => `\${${name.replaceAll('-', '_').toUpperCase()}}`,
        ),
      text,
    ),
  );
}

function changeTexts(setup: AppSetup, change: ChangeText): AppSetup {
  const changeValues = (values: NamedValue[]) =>
    values.map(({ name, value }) => ({ name, value: change(value) }));
  const { program, address } = setup;
  return {
    ...setup,
    ...(program && {
      program: {
        command: change(program.command),
        arguments: program.arguments.map(change),
        variables: changeValues(program.variables),
      },
    }),
    ...(address && {
      address: {
        ...address,
        url: change(address.url),
        headers: changeValues(address.headers),
      },
    }),
  };
}

function startKeyName(appName: string): string {
  return appName.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^(\d)/, '_$1');
}

function refersToKey(value: string): boolean {
  return value.search(REFERENCE) !== -1;
}

function isSecretHeader(name: string): boolean {
  return SECRET_HEADER.test(name) || isSecretName(name);
}

function nameNextKey(name: string, usedNames: string[]): string {
  const isUsed = (candidate: string) => usedNames.includes(candidate);
  let number = 2;
  if (!isUsed(name)) return name;
  while (isUsed(`${name}_${number}`)) number += 1;
  return `${name}_${number}`;
}

function hideAfterScheme(value: string, hide: ChangeText): string {
  const scheme = SCHEME.exec(value)?.[0] ?? '';
  return scheme + hide(value.slice(scheme.length));
}

function hideInArguments(values: string[], hide: ChangeText): string[] {
  return values.map((value, index) => {
    const [, option, joined] = /^(--?[\w-]+)=(.*)$/s.exec(value) ?? [];
    if (option !== undefined && joined !== undefined && SECRET_OPTION.test(option)) {
      return `${option}=${hide(joined)}`;
    }
    const isAfterSecretOption = SECRET_OPTION.test(values[index - 1] ?? '');
    return isAfterSecretOption && !value.startsWith('-') ? hide(value) : value;
  });
}

function hideInAddress(url: string, hide: ChangeText): string {
  return url.replace(/([?&])([\w.-]+)=([^&#]*)/g, (whole, start: string, name: string, value: string) =>
    isSecretName(name) ? `${start}${name}=${hide(value)}` : whole,
  );
}
