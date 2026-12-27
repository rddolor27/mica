import { isRecord, type JsonRecord } from '../providers/shared/answerParts.ts';

const TYPE_CHECKS: Record<string, (value: unknown) => boolean> = {
  string: (value) => typeof value === 'string',
  number: (value) => typeof value === 'number',
  integer: (value) => Number.isInteger(value),
  boolean: (value) => typeof value === 'boolean',
  array: (value) => Array.isArray(value),
  object: isRecord,
  null: (value) => value === null,
};

export function findFormProblem(form: JsonRecord, input: JsonRecord): string | null {
  const properties = isRecord(form.properties) ? form.properties : {};
  const required = Array.isArray(form.required) ? form.required.map(String) : [];
  const missing = required.filter((name) => !Object.hasOwn(input, name));
  if (missing.length > 0) return `The input has no ${missing.join(', ')}.`;
  const unknown = Object.keys(input).filter((name) => !Object.hasOwn(properties, name));
  if (form.additionalProperties === false && unknown.length > 0) {
    return `The tool doesn't know ${unknown.join(', ')}.`;
  }
  for (const [name, value] of Object.entries(input)) {
    const property = Object.hasOwn(properties, name) ? properties[name] : undefined;
    const problem = isRecord(property) ? findValueProblem(property, value) : null;
    if (problem) return `"${name}" ${problem}.`;
  }
  return null;
}

function findValueProblem({ type, enum: choices }: JsonRecord, value: unknown): string | null {
  const types = [type].flat().filter((name) => typeof name === 'string');
  const isRightType =
    types.length === 0 || types.some((name) => TYPE_CHECKS[name]?.(value) ?? true);
  if (!isRightType) return `must be: ${types.join(' or ')}`;
  return Array.isArray(choices) && !choices.includes(value)
    ? `must be one of: ${choices.join(', ')}`
    : null;
}
