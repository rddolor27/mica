import { type AttachedFile, describeFileLength } from '../../shared/attachedFiles.ts';
import { createElement } from '../dom.ts';
import { request } from '../requests.ts';

export function createSentFiles(files: AttachedFile[]): HTMLElement[] {
  return files.map(createSentFile);
}

function createSentFile(file: AttachedFile): HTMLElement {
  const text = createElement('pre', { className: 'file-text', tabIndex: 0 });
  const details = createElement(
    'details',
    { className: 'sent-file' },
    createElement(
      'summary',
      { title: 'See the text that the model reads' },
      createElement('span', { className: 'file-name', textContent: file.name }),
      createElement('span', { className: 'quiet', textContent: describeFileLength(file) }),
    ),
    text,
  );
  details.addEventListener('toggle', async () => {
    if (!details.open || text.textContent !== '') return;
    const reply = await request<{ text: string }>(`/api/files/${file.id}`);
    text.textContent = reply.ok ? reply.value.text : reply.message;
  });
  return details;
}
