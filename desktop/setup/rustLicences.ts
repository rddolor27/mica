import { execFileSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

const LICENCE_FILE = /^(unlicen[cs]e|licen[cs]es?|copying|copyright|notice)([-._].*)?$/i;
const LARGEST_ANSWER_BYTES = 100_000_000;

type Package = {
  id: string;
  name: string;
  version: string;
  license: string | null;
  authors: string[];
  repository: string | null;
  manifest_path: string;
};

type Dependency = { pkg: string; dep_kinds: { kind: string | null }[] };

type Metadata = {
  packages: Package[];
  resolve: { root: string; nodes: { id: string; deps: Dependency[] }[] };
};

export type RustLicences = { text: string; withoutText: string[] };

export function collectRustLicences(desktopFolder: string, features: string): RustLicences {
  const metadata = readMetadata(desktopFolder, features);
  const packages = listLinkedPackages(metadata).toSorted((a, b) => a.name.localeCompare(b.name));
  const found = packages.map((rustPackage) => ({
    name: `${rustPackage.name} ${rustPackage.version}`,
    texts: listLicenceFiles(dirname(rustPackage.manifest_path)).map(readText),
  }));
  const packagesByText = Map.groupBy(
    found.flatMap(({ name, texts }) => texts.map((text) => ({ name, text }))),
    ({ text }) => text,
  );
  const withoutText = found.filter(({ texts }) => texts.length === 0).map(({ name }) => name);
  return {
    withoutText,
    text: [
      `Mica's window and its setup contain these ${packages.length} Rust packages.`,
      packages.map(describePackage).join('\n'),
      `These packages bring no licence text of their own. The text is under another package below, or in this folder: ${withoutText.join(', ')}`,
      ...[...packagesByText].map(
        ([text, users]) =>
          `${'='.repeat(80)}\n${users.map(({ name }) => name).join(', ')}\n\n${text}`,
      ),
    ].join('\n\n'),
  };
}

function readMetadata(desktopFolder: string, features: string): Metadata {
  const answer = execFileSync(
    'cargo',
    [
      'metadata',
      '--locked',
      '--format-version=1',
      '--filter-platform=x86_64-pc-windows-msvc',
      `--features=${features}`,
    ],
    { cwd: desktopFolder, encoding: 'utf8', maxBuffer: LARGEST_ANSWER_BYTES },
  );
  return JSON.parse(answer) as Metadata;
}

function listLinkedPackages({ packages, resolve }: Metadata): Package[] {
  const nodes = new Map(resolve.nodes.map((node) => [node.id, node]));
  const linkedIds = new Set([resolve.root]);
  for (const id of linkedIds) {
    for (const { pkg, dep_kinds: kinds } of nodes.get(id)?.deps ?? []) {
      if (kinds.some(({ kind }) => kind === null)) linkedIds.add(pkg);
    }
  }
  linkedIds.delete(resolve.root);
  return packages.filter(({ id }) => linkedIds.has(id));
}

function listLicenceFiles(folder: string): string[] {
  return readdirSync(folder, { withFileTypes: true })
    .filter(({ name }) => LICENCE_FILE.test(name))
    .flatMap((entry) => {
      const path = join(folder, entry.name);
      return entry.isDirectory() ? readdirSync(path).map((name) => join(path, name)) : path;
    })
    .toSorted();
}

function readText(path: string): string {
  return readFileSync(path, 'utf8').replaceAll('\r\n', '\n').trim();
}

function describePackage({ name, version, license, authors, repository }: Package): string {
  const names = authors.map((author) => author.replace(/\s*<.*>/, ''));
  const makers = names.length > 0 ? `, by ${names.join(', ')}` : '';
  return `- ${name} ${version}: ${license ?? 'see its licence file'}${makers}, ${repository ?? `https://crates.io/crates/${name}`}`;
}
