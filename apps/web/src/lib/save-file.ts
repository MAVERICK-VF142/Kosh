import { Directory, Encoding, Filesystem } from '@capacitor/filesystem';
import { Share } from '@capacitor/share';
import { isApp } from './api';

/** Downloads on the website; on the phone, opens Android's share sheet. */
export async function saveFile(name: string, type: string, text: string) {
  if (!isApp) {
    const url = URL.createObjectURL(new Blob([text], { type }));
    const link = document.createElement('a');
    link.href = url;
    link.download = name;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    return;
  }
  await clearFiles(); // the app receiving the last one may still have been reading it
  const { uri } = await Filesystem.writeFile({ path: `export/${name}`, directory: Directory.Cache, data: text, encoding: Encoding.UTF8, recursive: true });
  await Share.share({ files: [uri] }).catch((err: Error) => {
    if (!/cancel/i.test(err.message)) throw err;
  });
}
export const clearFiles = async () => {
  if (isApp) await Filesystem.rmdir({ path: 'export', directory: Directory.Cache, recursive: true }).catch(() => undefined);
};
