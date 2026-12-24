const CLOSED_FOLDERS = ['.git', '.ssh', '.aws', '.azure', '.gnupg', '.kube', '.docker', '.codex'];

const OPEN_NAMES = ['.env.example', '.env.sample', '.env.template'];

const CLOSED_NAMES = [
  '.env',
  '.env.*',
  '*.env',
  '*.pem',
  '*.key',
  '*.pfx',
  '*.p12',
  '*.ppk',
  '*.jks',
  '*.keystore',
  '*.kdbx',
  '*.mobileprovision',
  'id_rsa*',
  'id_dsa*',
  'id_ecdsa*',
  'id_ed25519*',
  '.npmrc',
  '.pypirc',
  '.netrc',
  '_netrc',
  '.pgpass',
  '.git-credentials',
  '.credentials.json',
  'credentials',
  'credentials.json',
  'export_credentials.cfg',
  'secrets.json',
].map(createNamePattern);

export function isClosed(path: string): boolean {
  const parts = path.toLowerCase().split('/');
  const name = parts.at(-1) ?? '';
  if (parts.some((part) => CLOSED_FOLDERS.includes(part))) return true;
  return !OPEN_NAMES.includes(name) && CLOSED_NAMES.some((pattern) => pattern.test(name));
}

function createNamePattern(name: string): RegExp {
  return new RegExp(`^${name.replaceAll('.', '\\.').replaceAll('*', '.*')}$`);
}
