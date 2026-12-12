import { parseMapMessage, postToMap } from '../bridge';

describe('parseMapMessage', () => {
  it('parses a shelf selection', () => {
    expect(parseMapMessage('{"type":"SHELF_SELECTED","item":{"id":"x"}}')).toEqual({
      type: 'SHELF_SELECTED',
      item: { id: 'x' }
    });
  });
  it('returns null for non-JSON', () => {
    expect(parseMapMessage('not json')).toBeNull();
  });
  it('returns null for SHELF_SELECTED without item', () => {
    expect(parseMapMessage({ type: 'SHELF_SELECTED' })).toBeNull();
  });
  it('parses LIBRARIAN_SELECTED', () => {
    expect(parseMapMessage('{"type":"LIBRARIAN_SELECTED"}')).toEqual({ type: 'LIBRARIAN_SELECTED' });
  });
  it('accepts already-parsed objects (web postMessage)', () => {
    expect(parseMapMessage({ type: 'LIBRARIAN_SELECTED' })).toEqual({ type: 'LIBRARIAN_SELECTED' });
  });
  it('reports invalid JSON to the callback', () => {
    const cb = jest.fn();
    parseMapMessage('{bad', cb);
    expect(cb).toHaveBeenCalledTimes(1);
  });
});

describe('postToMap (native)', () => {
  it('injects window.postMessage with the same payload string as before', () => {
    const webView = { injectJavaScript: jest.fn() };
    postToMap({ webView }, { type: 'SELECT_SHELF', shelfId: 'SH-CS-1' });
    const payload = JSON.stringify({ type: 'SELECT_SHELF', shelfId: 'SH-CS-1' });
    expect(webView.injectJavaScript).toHaveBeenCalledWith(
      `window.postMessage(${JSON.stringify(payload)}, '*'); true;`
    );
  });
  it('does nothing without a target', () => {
    expect(() => postToMap({}, { type: 'clearPath' })).not.toThrow();
  });
});
