const SHORTEST_KEY_LENGTH = 12;

export function readApiKey(variableName: string): string | null {
  return process.env[variableName]?.trim() || null;
}

export function redactSecrets(text: string): string {
  return Object.entries(process.env)
    .filter(([name, value]) => name.endsWith('_API_KEY') && isLongEnough(value))
    .reduce((safeText, [name, value]) => safeText.replaceAll(String(value).trim(), `[${name}]`), text);
}

function isLongEnough(value: string | undefined): boolean {
  return (value?.trim().length ?? 0) >= SHORTEST_KEY_LENGTH;
}
