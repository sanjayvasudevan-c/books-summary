import http from 'http';
import https from 'https';

// jest-expo replaces global fetch with an Expo-native wrapper that cannot run under node. The Firebase
// Auth SDK needs a working fetch to talk to the Auth emulator, so install a minimal node:http one.
export function installNodeFetch(): void {
  (globalThis as any).fetch = (input: any, init: any = {}) =>
    new Promise((resolve, reject) => {
      const url = new URL(typeof input === 'string' ? input : input.url || String(input));
      const lib = url.protocol === 'https:' ? https : http;
      const headers: Record<string, string> = {};
      const h = init.headers;
      if (h) {
        if (typeof h.forEach === 'function' && !Array.isArray(h)) h.forEach((v: string, k: string) => (headers[k] = v));
        else if (Array.isArray(h)) h.forEach(([k, v]: [string, string]) => (headers[k] = v));
        else Object.assign(headers, h);
      }
      const body = init.body === undefined || init.body === null ? undefined : String(init.body);
      if (body !== undefined) headers['content-length'] = String(Buffer.byteLength(body));
      const req = lib.request(
        { protocol: url.protocol, hostname: url.hostname, port: url.port, path: url.pathname + url.search, method: init.method || 'GET', headers },
        (res) => {
          const chunks: Buffer[] = [];
          res.on('data', (c) => chunks.push(c));
          res.on('end', () => {
            const text = Buffer.concat(chunks).toString('utf8');
            const status = res.statusCode || 0;
            const outHeaders = new Map(Object.entries(res.headers).map(([k, v]) => [k.toLowerCase(), String(v)]));
            resolve({
              ok: status >= 200 && status < 300,
              status,
              statusText: res.statusMessage || '',
              headers: { get: (k: string) => outHeaders.get(k.toLowerCase()) ?? null, forEach: (cb: any) => outHeaders.forEach((v, k) => cb(v, k)) },
              text: async () => text,
              json: async () => JSON.parse(text),
              clone() { return this; }
            });
          });
        }
      );
      req.on('error', reject);
      if (body !== undefined) req.write(body);
      req.end();
    });
}
