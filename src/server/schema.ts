type Described = { description?: string };

export type JsonSchema =
  | (Described & { type: 'string'; enum?: string[]; minLength?: number; maxLength?: number })
  | (Described & { type: 'boolean' })
  | (Described & { type: 'integer'; minimum?: number })
  | (Described & { type: 'number' })
  | (Described & { type: 'array'; items: JsonSchema; minItems?: number; maxItems?: number })
  | ObjectSchema;

export type ObjectSchema = Described & {
  type: 'object';
  properties: Record<string, JsonSchema>;
  required: string[];
  additionalProperties: false;
};

export function findSchemaProblem(value: unknown, schema: JsonSchema, place: string): string | null {
  switch (schema.type) {
    case 'string':
      return findStringProblem(value, schema, place);
    case 'boolean':
      return typeof value === 'boolean' ? null : `${place} must be true or false`;
    case 'integer':
      return findIntegerProblem(value, schema, place);
    case 'number':
      return Number.isFinite(value) ? null : `${place} must be a number`;
    case 'array':
      return findArrayProblem(value, schema, place);
    case 'object':
      return findObjectProblem(value, schema, place);
  }
}

function findStringProblem(
  value: unknown,
  schema: Extract<JsonSchema, { type: 'string' }>,
  place: string,
): string | null {
  if (typeof value !== 'string') return `${place} must be text`;
  if (schema.enum && !schema.enum.includes(value)) {
    return `${place} must be one of: ${schema.enum.join(', ')}`;
  }
  if (schema.minLength && value.trim().length < schema.minLength) return `${place} is empty`;
  if (schema.maxLength && value.length > schema.maxLength) {
    return `${place} is longer than ${schema.maxLength} characters`;
  }
  return null;
}

function findIntegerProblem(
  value: unknown,
  { minimum = -Infinity }: Extract<JsonSchema, { type: 'integer' }>,
  place: string,
): string | null {
  if (!Number.isInteger(value)) return `${place} must be a whole number`;
  return Number(value) < minimum ? `${place} must be at least ${minimum}` : null;
}

function findArrayProblem(
  value: unknown,
  schema: Extract<JsonSchema, { type: 'array' }>,
  place: string,
): string | null {
  if (!Array.isArray(value)) return `${place} must be a list`;
  if (schema.minItems && value.length < schema.minItems) {
    return `${place} needs at least ${schema.minItems}`;
  }
  if (schema.maxItems !== undefined && value.length > schema.maxItems) {
    return `${place} can have at most ${schema.maxItems}`;
  }
  for (const [index, item] of value.entries()) {
    const problem = findSchemaProblem(item, schema.items, `${place}[${index}]`);
    if (problem) return problem;
  }
  return null;
}

function findObjectProblem(value: unknown, schema: ObjectSchema, place: string): string | null {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return `${place} must be an object`;
  }
  const missing = schema.required.find((name) => !Object.hasOwn(value, name));
  if (missing) return `${place}.${missing} is missing`;
  for (const [name, item] of Object.entries(value)) {
    const property = Object.hasOwn(schema.properties, name) ? schema.properties[name] : undefined;
    if (!property) return `${place}.${name} is not a known field`;
    const problem = findSchemaProblem(item, property, `${place}.${name}`);
    if (problem) return problem;
  }
  return null;
}
