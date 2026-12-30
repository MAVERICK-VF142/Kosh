import { parseCsv, type Table } from '@kosh/core';

const MOST = 5 * 1024 * 1024;

/** Goes by what's inside: banks often name a web page or a text file ".xls". */
export async function readStatementFile(file: File): Promise<Table> {
  if (file.size > MOST) throw new Error('That file is larger than 5 MB. Download a shorter period.');
  const bytes = new Uint8Array(await file.arrayBuffer());
  const starts = (...b: number[]) => b.every((x, i) => bytes[i] === x);
  if (starts(0x50, 0x4b)) {
    const { readSheet } = await import('read-excel-file/universal-single-thread');
    const rows = await readSheet(file).catch(() => {
      throw new Error("Kosh couldn't open that Excel file. If it has a password, save a copy without one.");
    });
    return rows.map((r) => r.map((c) => (c instanceof Date ? c.toISOString().slice(0, 10) : c === null ? '' : String(c))));
  }
  if (starts(0xd0, 0xcf, 0x11, 0xe0)) throw new Error("That's an old Excel file, or one with a password. Open it and save it as .xlsx or CSV first.");
  if (starts(0x25, 0x50, 0x44, 0x46)) throw new Error("Kosh can't read PDF statements yet. Your bank's website also has Excel or CSV.");
  const text = new TextDecoder(starts(0xff, 0xfe) ? 'utf-16le' : 'utf-8').decode(bytes);
  if (/^\s*(<!doctype|<html|<table|<\?xml)/i.test(text)) {
    const page = new DOMParser().parseFromString(text, 'text/html'); // scripts in it never run
    return [...page.querySelectorAll('tr')].map((r) => [...r.querySelectorAll('td, th')].map((c) => (c.textContent ?? '').trim()));
  }
  return parseCsv(text);
}
