const SHORTEST_KEY_LENGTH = 12;
const SECRET_NAME = /(KEY|TOKEN|SECRET|PASSWORD|PASSWD|CREDENTIALS?|_PAT)$/i;
const receivedSecrets = new Set<string>();

export function readApiKey(variableName: string): string | null {
  return process.env[variableName]?.trim() || null;
}

export function isSecretName(name: string): boolean {
  return SECRET_NAME.test(name);
}

export function hideSecret(secret: string): void {
  if (isLongEnough(secret)) receivedSecrets.add(secret);
}

export function redactSecrets(text: string): string {
  const withoutKeys = Object.entries(process.env)
    .filter(([name, value]) => isSecretName(name) && isLongEnough(value))
    .reduce((safeText, [name, value]) => safeText.replaceAll(String(value).trim(), `[${name}]`), text);
  return [...receivedSecrets].reduce(
    (safeText, secret) => safeText.replaceAll(secret, '[hidden token]'),
    withoutKeys,
  );
}

function isLongEnough(value: string | undefined): boolean {
  return (value?.trim().length ?? 0) >= SHORTEST_KEY_LENGTH;
}
