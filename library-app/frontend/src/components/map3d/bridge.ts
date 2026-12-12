import { Platform } from 'react-native';
import { ShelfItem } from '../../types';

// showPath / clearPath are typed and reserved only; the scene ignores them.
export type MapInbound =
  | { type: 'SELECT_SHELF'; shelfId: string | null }
  | { type: 'POINT_SHELF_ARROW'; shelfId: string | null }
  | { type: 'showPath'; path: { x: number; z: number }[] }
  | { type: 'clearPath' };

export type MapOutbound =
  | { type: 'SHELF_SELECTED'; item: ShelfItem }
  | { type: 'LIBRARIAN_SELECTED' };

/** Sends a message into the 3D scene (iframe on web, WebView on native). */
export function postToMap(
  target: { iframe?: HTMLIFrameElement | null; webView?: any },
  msg: MapInbound
): void {
  const payload = JSON.stringify(msg);
  if (Platform.OS === 'web') {
    target.iframe?.contentWindow?.postMessage(payload, '*');
  } else if (target.webView?.injectJavaScript) {
    target.webView.injectJavaScript(`window.postMessage(${JSON.stringify(payload)}, '*'); true;`);
  }
}

/** Parses a message coming out of the scene; returns null for anything unrecognised. */
export function parseMapMessage(raw: unknown, onInvalidJson?: (err: unknown) => void): MapOutbound | null {
  let data: any = raw;
  if (typeof raw === 'string') {
    try {
      data = JSON.parse(raw);
    } catch (err) {
      onInvalidJson?.(err);
      return null;
    }
  }
  if (data?.type === 'SHELF_SELECTED' && data.item) return data as MapOutbound;
  if (data?.type === 'LIBRARIAN_SELECTED') return data as MapOutbound;
  return null;
}
