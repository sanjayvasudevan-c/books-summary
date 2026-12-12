import { Platform } from 'react-native';

/**
 * Web: opens the sheet in a new window and prints it. Native: saves the HTML in the app's documents
 * and returns its path (open it from a desktop browser to print).
 */
export async function printLabelSheet(html: string, name: string): Promise<{ where: 'window' | 'file'; path?: string }> {
  if (Platform.OS === 'web') {
    const w = typeof window !== 'undefined' ? window.open('', '_blank') : null;
    if (!w) throw new Error('The browser blocked the print window. Allow pop-ups and try again.');
    w.document.open();
    w.document.write(html);
    w.document.close();
    w.focus();
    setTimeout(() => w.print(), 300);
    return { where: 'window' };
  }
  const { File, Paths } = require('expo-file-system') as typeof import('expo-file-system');
  const f = new File(Paths.document, `${name}.html`);
  if (!f.exists) f.create();
  f.write(html);
  return { where: 'file', path: f.uri };
}
