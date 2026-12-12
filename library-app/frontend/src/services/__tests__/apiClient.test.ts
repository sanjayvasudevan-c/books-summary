jest.mock('../../config/env', () => ({ APP_CONFIG: { BACKEND_URL: 'http://api.test' } }));
jest.mock('../../config/firebase', () => ({ auth: { currentUser: null } }));

import { apiFetch, ApiError } from '../apiClient';
import { auth } from '../../config/firebase';

const mockAuth = auth as unknown as { currentUser: null | { getIdToken: jest.Mock } };

const okJson = (body: unknown, status = 200) => ({
  ok: status >= 200 && status < 300,
  status,
  json: async () => body
});

beforeEach(() => {
  mockAuth.currentUser = null;
  (global as any).fetch = jest.fn();
});

describe('apiFetch', () => {
  it('adds a bearer token when signed in', async () => {
    mockAuth.currentUser = { getIdToken: jest.fn().mockResolvedValue('TOK') };
    (global.fetch as jest.Mock).mockResolvedValue(okJson({ a: 1 }));
    await apiFetch('/v1/me');
    const [url, init] = (global.fetch as jest.Mock).mock.calls[0];
    expect(url).toBe('http://api.test/v1/me');
    expect(init.headers.Authorization).toBe('Bearer TOK');
  });

  it('omits Authorization when signed out or auth:false', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(okJson({}));
    await apiFetch('/api/layout');
    expect((global.fetch as jest.Mock).mock.calls[0][1].headers.Authorization).toBeUndefined();
    mockAuth.currentUser = { getIdToken: jest.fn().mockResolvedValue('TOK') };
    await apiFetch('/api/layout', { auth: false });
    expect((global.fetch as jest.Mock).mock.calls[1][1].headers.Authorization).toBeUndefined();
  });

  it('returns parsed JSON', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(okJson({ hello: 'world' }));
    await expect(apiFetch('/x')).resolves.toEqual({ hello: 'world' });
  });

  it('throws ApiError with status and detail on non-2xx', async () => {
    (global.fetch as jest.Mock).mockResolvedValue(okJson({ detail: 'email_not_verified' }, 403));
    await expect(apiFetch('/v1/me')).rejects.toMatchObject({ status: 403, code: 'email_not_verified' });
    (global.fetch as jest.Mock).mockResolvedValue(okJson({}, 500));
    const e: any = await apiFetch('/v1/me').catch((x) => x);
    expect(e).toBeInstanceOf(ApiError);
    expect(e.code).toBe('http_error');
  });

  it('maps an unparseable error body to http_error', async () => {
    (global.fetch as jest.Mock).mockResolvedValue({ ok: false, status: 502, json: async () => { throw new Error('x'); } });
    await expect(apiFetch('/x')).rejects.toMatchObject({ status: 502, code: 'http_error' });
  });

  it('aborts after timeoutMs with ApiError(0, timeout)', async () => {
    (global.fetch as jest.Mock).mockImplementation(
      (_u: string, init: { signal: AbortSignal }) =>
        new Promise((_res, rej) => {
          init.signal.addEventListener('abort', () => rej(Object.assign(new Error('aborted'), { name: 'AbortError' })));
        })
    );
    await expect(apiFetch('/slow', { timeoutMs: 20 })).rejects.toMatchObject({ status: 0, code: 'timeout' });
  });

  it('maps network errors to ApiError(0, network)', async () => {
    (global.fetch as jest.Mock).mockRejectedValue(new TypeError('Network request failed'));
    await expect(apiFetch('/x')).rejects.toMatchObject({ status: 0, code: 'network' });
  });
});
