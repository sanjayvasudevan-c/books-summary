export interface PickedFile {
  name: string;
  text: string;
}

/** Let the person choose a CSV or JSON file and return its text. Web uses a file input; native uses expo-document-picker. */
export async function pickTextFile(accept = '.csv,.json,text/csv,application/json'): Promise<PickedFile | null> {
  if (typeof document !== 'undefined' && typeof (globalThis as { FileReader?: unknown }).FileReader !== 'undefined') {
    return new Promise((resolve) => {
      const input = document.createElement('input');
      input.type = 'file';
      input.accept = accept;
      input.onchange = () => {
        const file = input.files?.[0];
        if (!file) return resolve(null);
        const reader = new FileReader();
        reader.onload = () => resolve({ name: file.name, text: String(reader.result ?? '') });
        reader.onerror = () => resolve(null);
        reader.readAsText(file);
      };
      input.click();
    });
  }
  const DocumentPicker = require('expo-document-picker') as typeof import('expo-document-picker');
  const res = await DocumentPicker.getDocumentAsync({ type: ['text/csv', 'text/comma-separated-values', 'application/json', 'text/plain', '*/*'], copyToCacheDirectory: true });
  if (res.canceled || !res.assets?.[0]) return null;
  const asset = res.assets[0];
  const { File } = require('expo-file-system') as typeof import('expo-file-system');
  return { name: asset.name, text: await new File(asset.uri).text() };
}
