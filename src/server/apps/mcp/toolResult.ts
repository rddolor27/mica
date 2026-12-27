import { isRecord, type JsonRecord } from '../../providers/shared/answerParts.ts';

export type AppToolResult = { hasFailed: boolean; text: string };

export function readToolResult(result: JsonRecord): AppToolResult {
  const parts = Array.isArray(result.content) ? result.content.filter(isRecord) : [];
  const texts = parts.map(describePart).filter((text) => text !== '');
  const hasReadableText = parts.some(({ type }) => type === 'text' || type === 'resource');
  if (!hasReadableText && result.structuredContent !== undefined) {
    texts.push(JSON.stringify(result.structuredContent, null, 2));
  }
  return { hasFailed: result.isError === true, text: texts.join('\n\n') };
}

function describePart(part: JsonRecord): string {
  switch (part.type) {
    case 'text':
      return String(part.text ?? '');
    case 'image':
      return `(A picture, ${String(part.mimeType)}. Mica can't show it to you yet.)`;
    case 'audio':
      return `(A sound, ${String(part.mimeType)}. Mica can't play it to you yet.)`;
    case 'resource_link':
      return `Link: ${String(part.title ?? part.name ?? '')} ${String(part.uri)}`;
    case 'resource':
      return describeResource(part.resource);
    default:
      return `(A part of the kind "${String(part.type)}". Mica can't read it.)`;
  }
}

function describeResource(resource: unknown): string {
  if (!isRecord(resource)) return '';
  const uri = String(resource.uri);
  return typeof resource.text === 'string'
    ? `From ${uri}:\n${resource.text}`
    : `(A file at ${uri} that is not text. Mica can't read it.)`;
}
