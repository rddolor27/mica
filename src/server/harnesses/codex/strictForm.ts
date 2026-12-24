import { isRecord } from '../../providers/shared/answerParts.ts';
import type { JsonSchema } from '../../schema.ts';

const EMPTY = { type: 'null' };

export function toStrictForm(schema: JsonSchema): object {
  switch (schema.type) {
    case 'object':
      return {
        ...schema,
        properties: Object.fromEntries(
          Object.entries(schema.properties).map(([name, property]) => [
            name,
            schema.required.includes(name)
              ? toStrictForm(property)
              : { anyOf: [toStrictForm(property), EMPTY] },
          ]),
        ),
        required: Object.keys(schema.properties),
      };
    case 'array':
      return { ...schema, items: toStrictForm(schema.items) };
    case 'string': {
      const { type, description, enum: choices } = schema;
      return { type, ...(description && { description }), ...(choices && { enum: choices }) };
    }
    default:
      return schema;
  }
}

export function dropEmptyFields(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(dropEmptyFields);
  if (!isRecord(value)) return value;
  return Object.fromEntries(
    Object.entries(value)
      .filter(([, field]) => field !== null)
      .map(([name, field]) => [name, dropEmptyFields(field)]),
  );
}
