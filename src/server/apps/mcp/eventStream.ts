import { createLineReader } from '../../liveLines.ts';

export function createEventReader(readData: (data: string) => void): (text: string) => void {
  let dataLines: string[] = [];
  return createLineReader((rawLine) => {
    const line = rawLine.replace(/\r$/, '');
    if (line === '') {
      if (dataLines.length > 0) readData(dataLines.join('\n'));
      dataLines = [];
      return;
    }
    const [, data] = /^data: ?(.*)$/.exec(line) ?? [];
    if (data !== undefined) dataLines.push(data);
  });
}
