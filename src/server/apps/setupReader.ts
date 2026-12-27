import {
  type AppSetup,
  type AppSignInSetup,
  findAppNameProblem,
  type FoundSetup,
  type FoundSetups,
  MAX_APP_NAME_LENGTH,
  type NamedValue,
} from '../../shared/apps.ts';
import { refuse, type Refusal } from '../folderWork/workFolder.ts';
import { isRecord, type JsonRecord, parseJson } from '../providers/shared/answerParts.ts';
import { isLoopbackHost } from '../webWork/publicAddress.ts';
import { hideKeys, nameClientSecret, useOneWayToRefer } from './appKeys.ts';

const PACKAGE_STARTERS = ['npx', 'uvx', 'bunx'];
const FIXED_VERSION = /.@\d|==\d/;
const PARTS_WITHOUT_NAME = ['www', 'mcp', 'api'];
const FOLDER_SCOPES = ['local', 'project'];
const OLD_WEB_WAY =
  'it uses the old web way (SSE), which Mica does not have. Look for an address that ends with /mcp.';

const OPTION_NAMES: Record<string, string> = {
  '-t': '--transport',
  '-s': '--scope',
  '-e': '--env',
  '-H': '--header',
};
const KNOWN_OPTIONS = [
  '--transport',
  '--scope',
  '--env',
  '--header',
  '--client-id',
  '--callback-port',
];
const SECRET_FLAG = '--client-secret';

const HOW_TO_ADD =
  'Write it like this: mcp add <name> <address>, or mcp add <name> -- <program and its words>.';

type ReadSetup = { ok: true; setup: AppSetup; notes?: string[] } | Refusal;

type SortedWords = {
  ok: true;
  plainWords: string[];
  options: { name: string; value: string }[];
};

export function readSetupText(text: string): FoundSetups {
  const trimmed = text.trim();
  if (/^https?:\/\/\S+$/.test(trimmed)) return collect([readAddress(trimmed)]);
  if (/^(?:\$\s*)?\S+\s+mcp\s+add/.test(trimmed)) {
    return readSetupWords(splitWords(trimmed.replace(/^\$\s*/, '')));
  }
  const value = parseJson(trimmed) ?? parseJson(`{${trimmed.replace(/,\s*$/, '')}}`);
  return isRecord(value)
    ? readSetupList(value)
    : describeOnlyProblem(
        'Mica can\'t read this. Paste an address that starts with https://, a setup that starts with {"mcpServers": …}, or a line that starts with "claude mcp add".',
      );
}

export function readSetupWords(words: string[], workFolder?: string): FoundSetups {
  const start = words.findIndex((word) => /^add(-json)?$/.test(word));
  const givenWords = words.slice(start + 1);
  const read = words[start] === 'add-json' ? readJsonWords(givenWords) : readAddWords(givenWords);
  if (!read.ok) return describeOnlyProblem(read.message);
  const { setup, scope } = read;
  const belongsToFolder = workFolder !== undefined && FOLDER_SCOPES.includes(scope);
  return collect([
    { ...read, setup: belongsToFolder ? { ...setup, folder: workFolder } : setup },
  ]);
}

export function readSetupFile(text: string, folder: string): FoundSetups {
  const value = parseJson(text);
  if (!isRecord(value)) return describeOnlyProblem('The file is not valid JSON.');
  const { found, problems } = readSetupList(value);
  return {
    found: found.map(({ setup, notes }) => ({ setup: { ...setup, folder }, notes })),
    problems,
  };
}

export function describeOnlyProblem(message: string): FoundSetups {
  return { found: [], problems: [message] };
}

function readSetupList(value: JsonRecord): FoundSetups {
  const list = [value.mcpServers, value.servers].find(isRecord) ?? value;
  if (typeof list.command === 'string' || typeof list.url === 'string') {
    return describeOnlyProblem('This setup has no name. Write it like this: {"name": { … }}.');
  }
  const entries = Object.entries(list);
  return entries.length === 0
    ? describeOnlyProblem('There is no app in this setup.')
    : collect(entries.map(([name, entry]) => readEntry(name, entry)));
}

function collect(reads: ReadSetup[]): FoundSetups {
  return {
    found: reads.flatMap((read) => (read.ok ? addNotes(read.setup, read.notes) : [])),
    problems: reads.flatMap((read) => (read.ok ? [] : read.message)),
  };
}

function addNotes(readSetup: AppSetup, firstNotes: string[] = []): FoundSetup {
  const { setup, hiddenNames } = hideKeys(useOneWayToRefer(readSetup));
  const unsetNames = hiddenNames.filter((name) => !process.env[name]?.trim());
  const packageName = findLoosePackage(setup);
  return {
    setup,
    notes: [
      ...firstNotes,
      ...(unsetNames.length > 0
        ? [
            `Mica doesn't keep keys in a setup. Put ${unsetNames.join(' and ')} in the .env file, then close Mica and open it again.`,
          ]
        : []),
      ...(packageName !== null
        ? [
            `This gets the newest version of ${packageName} at each start, so it can change without you. To stop that, add a version, such as ${packageName}@1.2.3.`,
          ]
        : []),
    ],
  };
}

function readEntry(typedName: string, entry: unknown): ReadSetup {
  const name = createAppName(typedName);
  if (!isRecord(entry)) return refuse(`${typedName}: this is not a setup.`);
  const nameProblem = findAppNameProblem(name);
  if (nameProblem) return refuse(`${typedName}: ${nameProblem}`);
  const { type, command, url } = entry;
  if (type === 'sse') return refuse(`${name}: ${OLD_WEB_WAY}`);
  if (type === 'ws') return refuse(`${name}: it uses WebSocket, which Mica does not have.`);
  if (typeof url === 'string') {
    const headers = readNamedValues(entry.headers);
    if (!headers) return refuse(`${name}: its headers are not usable.`);
    return addSignIn(checkAddress(name, url, headers), entry.oauth);
  }
  if (typeof command !== 'string' || command.trim() === '') {
    return refuse(`${name}: it has no "command" and no "url".`);
  }
  const { args = [] } = entry;
  const variables = readNamedValues(entry.env);
  if (!Array.isArray(args) || !variables) {
    return refuse(`${name}: its "args" or its "env" are not usable.`);
  }
  return {
    ok: true,
    setup: { name, program: { command: command.trim(), arguments: args.map(String), variables } },
  };
}

function readNamedValues(value: unknown): NamedValue[] | null {
  if (value === undefined || value === null) return [];
  if (!isRecord(value)) return null;
  return Object.entries(value).map(([name, item]) => ({ name, value: String(item) }));
}

function addSignIn(read: ReadSetup, oauth: unknown): ReadSetup {
  if (!read.ok || !read.setup.address || !isRecord(oauth)) return read;
  const { clientId, clientSecret, scopes, callbackPort, authServerMetadataUrl } = oauth;
  const signIn: AppSignInSetup = {
    ...(typeof clientId === 'string' && clientId.trim() !== '' && { clientId: clientId.trim() }),
    ...(typeof scopes === 'string' && { scopes }),
  };
  const secretName = nameClientSecret(read.setup.name);
  const mustSetSecret = clientSecret !== undefined && !process.env[secretName]?.trim();
  return {
    ok: true,
    setup: {
      ...read.setup,
      address: {
        ...read.setup.address,
        ...(Object.keys(signIn).length > 0 && { signIn }),
      },
    },
    notes: [
      ...(mustSetSecret
        ? [
            `Put the client secret in the .env file as ${secretName}, then close Mica and open it again.`,
          ]
        : []),
      ...(callbackPort !== undefined
        ? [
            'Mica has its own return address for the sign-in. You see it here after you press Connect. Add it where you made the client ID.',
          ]
        : []),
      ...(authServerMetadataUrl !== undefined
        ? ['Mica finds the sign-in page itself, so it leaves out authServerMetadataUrl.']
        : []),
    ],
  };
}

function readAddress(url: string): ReadSetup {
  const parts = URL.parse(url)?.hostname.split('.') ?? [];
  const names = (parts.length > 1 ? parts.slice(0, -1) : parts).filter(
    (part) => !PARTS_WITHOUT_NAME.includes(part),
  );
  return checkAddress(createAppName(names.at(-1) ?? 'app'), url, []);
}

function checkAddress(name: string, url: string, headers: NamedValue[]): ReadSetup {
  const address = URL.parse(url.replaceAll(/\$\{[^}]*\}/g, 'x'));
  if (!address || !/^https?:$/.test(address.protocol)) {
    return refuse(`${name}: its address must start with https://.`);
  }
  if (address.username !== '' || address.password !== '') {
    return refuse(`${name}: an address with a name or a password in it is closed.`);
  }
  if (address.protocol === 'http:' && !isLoopbackHost(address.hostname)) {
    return refuse(`${name}: http:// works only for an app on this computer. Use https://.`);
  }
  return { ok: true, setup: { name, address: { url, headers } } };
}

function readJsonWords([name, json]: string[]): (ReadSetup & { ok: true; scope: string }) | Refusal {
  if (name === undefined || json === undefined) {
    return refuse('Write it like this: mcp add-json <name> <setup in JSON>.');
  }
  const read = readEntry(name, parseJson(json));
  return read.ok ? { ...read, scope: '' } : read;
}

function readAddWords(words: string[]): (ReadSetup & { ok: true; scope: string }) | Refusal {
  const sorted = sortWords(words);
  if (!sorted.ok) return sorted;
  const [name, target, ...otherWords] = sorted.plainWords;
  if (name === undefined || target === undefined) return refuse(HOW_TO_ADD);
  const listValues = (optionName: string) =>
    sorted.options.filter((option) => option.name === optionName).map(({ value }) => value);
  const type = listValues('--transport').at(-1) ?? (isWebAddress(target) ? 'http' : 'stdio');
  const oauth = {
    clientId: listValues('--client-id').at(-1),
    clientSecret: listValues(SECRET_FLAG).at(-1),
    callbackPort: listValues('--callback-port').at(-1),
  };
  if (type !== 'stdio' && otherWords.length > 0) return refuse(HOW_TO_ADD);
  const read = readEntry(name, {
    type,
    ...(type === 'stdio'
      ? { command: target, args: otherWords, env: splitPairs(listValues('--env'), '=') }
      : { url: target, headers: splitPairs(listValues('--header'), ':'), oauth }),
  });
  return read.ok ? { ...read, scope: listValues('--scope').at(-1) ?? '' } : read;
}

function sortWords(words: string[]): SortedWords | Refusal {
  const sorted: SortedWords = { ok: true, plainWords: [], options: [] };
  const { plainWords, options } = sorted;
  let index = 0;
  while (index < words.length) {
    const word = words[index] ?? '';
    index += 1;
    const isForProgram = plainWords.length > 1 && !isWebAddress(plainWords[1] ?? '');
    if (word === '--' || isForProgram) {
      plainWords.push(...words.slice(word === '--' ? index : index - 1));
      return sorted;
    }
    if (!word.startsWith('-')) {
      const isMoreForOption = options.at(-1)?.name === '--env' && /^[A-Za-z_]\w*=/.test(word);
      if (isMoreForOption) options.push({ name: '--env', value: word });
      else plainWords.push(word);
      continue;
    }
    if (word === SECRET_FLAG) {
      options.push({ name: SECRET_FLAG, value: '' });
      continue;
    }
    const [, typedName = word, joined] = /^(--[\w-]+)=(.*)$/s.exec(word) ?? [];
    const name = OPTION_NAMES[typedName] ?? typedName;
    if (!KNOWN_OPTIONS.includes(name)) return refuse(`Mica doesn't know the option ${typedName}.`);
    const value = joined ?? words[index];
    if (value === undefined) return refuse(`The option ${typedName} has no value.`);
    if (joined === undefined) index += 1;
    options.push({ name, value });
  }
  return sorted;
}

function isWebAddress(word: string): boolean {
  return /^https?:/.test(word);
}

function splitPairs(texts: string[], mark: string): Record<string, string> {
  return Object.fromEntries(
    texts.map((text) => {
      const place = text.indexOf(mark);
      return place === -1
        ? [text.trim(), '']
        : [text.slice(0, place).trim(), text.slice(place + 1).trim()];
    }),
  );
}

function splitWords(line: string): string[] {
  const joinedLine = line.replace(/[\\`^]\r?\n/g, ' ');
  const words = joinedLine.match(/(?:"(?:\\.|[^"\\])*"|'[^']*'|[^\s"'])+/g) ?? [];
  return words.map((word) =>
    word.replace(
      /"((?:\\.|[^"\\])*)"|'([^']*)'|\$([A-Z_][A-Z0-9_]*)/g,
      (_, inDouble?: string, inSingle?: string, name?: string) => {
        if (name !== undefined) return `\${${name}}`;
        return inDouble === undefined
          ? (inSingle ?? '')
          : inDouble.replace(/\\(["\\])/g, '$1').replace(/\$([A-Z_][A-Z0-9_]*)/g, '${$1}');
      },
    ),
  );
}

function findLoosePackage({ program }: AppSetup): string | null {
  if (!program) return null;
  const words = [program.command, ...program.arguments];
  const start = words.findIndex((word) =>
    PACKAGE_STARTERS.includes(word.toLowerCase().replace(/^.*[\\/]|\.(cmd|exe)$/g, '')),
  );
  const packageName = start === -1 ? null : words.slice(start + 1).find((word) => !word.startsWith('-'));
  return packageName && !FIXED_VERSION.test(packageName) ? packageName.replace(/@latest$/, '') : null;
}

function createAppName(typedName: string): string {
  return typedName
    .trim()
    .replace(/[^a-z0-9_-]+/gi, '-')
    .replace(/_{2,}/g, '_')
    .slice(0, MAX_APP_NAME_LENGTH)
    .replace(/^[-_]+|-+$/g, '');
}
