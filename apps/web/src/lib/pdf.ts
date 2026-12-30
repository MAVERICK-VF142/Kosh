import { tableFromPdf, type Table, type Word } from '@kosh/core';
// The build for older browsers: a phone's own web view can be years behind.
import { getDocument, GlobalWorkerOptions, PasswordException, PasswordResponses } from 'pdfjs-dist/legacy/build/pdf.mjs';
import PdfWorker from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?worker';

/** The file is locked. `again` when a password was tried and didn't open it. */
export class Locked extends Error {
  override name = 'Locked';
  constructor(readonly again: boolean) {
    super(again ? "That password doesn't open this file." : 'This file has a password.');
  }
}

export async function readPdf(data: Uint8Array, password?: string): Promise<Table> {
  const worker = (GlobalWorkerOptions.workerPort = new PdfWorker());
  const task = getDocument({ data, password });
  try {
    const pdf = await task.promise;
    if (pdf.numPages > 100) throw new Error('That PDF has more than 100 pages. Download a shorter period.');
    const pages: Word[][] = [];
    for (let n = 1; n <= pdf.numPages; n++) {
      const page = await pdf.getPage(n);
      const { height } = page.getViewport({ scale: 1 });
      const { items } = await page.getTextContent();
      pages.push(
        items.flatMap((i) => {
          if (!('str' in i) || !i.str.trim()) return [];
          const [, , c, d, x, y] = i.transform as number[];
          const size = Math.hypot(c!, d!) || i.height;
          // Some banks write a whole row as one text with wide gaps in it.
          const each = i.width / i.str.length;
          return [...i.str.matchAll(/\S+(?:\s\S+)*/g)].map((m) => ({ text: m[0], x: x! + m.index * each, right: x! + (m.index + m[0].length) * each, y: height - y!, height: size }));
        }),
      );
    }
    if (!pages.some((p) => p.length)) throw new Error("That PDF is a picture, with no text to read. Your bank's website may also have Excel or CSV.");
    const table = tableFromPdf(pages);
    if (!table) throw new Error("Kosh couldn't find the list of payments in that PDF. Your bank's website may also have Excel or CSV.");
    return table;
  } catch (err) {
    if (err instanceof PasswordException) throw new Locked(err.code === PasswordResponses.INCORRECT_PASSWORD);
    throw err;
  } finally {
    await task.destroy();
    worker.terminate();
  }
}
