import { assertSafeBuild, parseAppEnv as configParse } from '../app.config';
import { parseAppEnv } from '../src/config/devLoginFlag';

const env = (o: Record<string, string>) => o as unknown as NodeJS.ProcessEnv;

describe('assertSafeBuild', () => {
  let warn: jest.SpyInstance;
  beforeEach(() => { warn = jest.spyOn(console, 'warn').mockImplementation(() => {}); });
  afterEach(() => warn.mockRestore());

  it('throws for production + flag true', () => {
    expect(() => assertSafeBuild(env({ EXPO_PUBLIC_APP_ENV: 'production', EXPO_PUBLIC_ALLOW_DEV_QUICK_LOGIN: 'true' }))).toThrow(/dev quick-login/i);
  });
  it('throws when APP_ENV unset (fail closed) + flag true', () => {
    expect(() => assertSafeBuild(env({ EXPO_PUBLIC_ALLOW_DEV_QUICK_LOGIN: 'true' }))).toThrow(/dev quick-login/i);
  });
  it('does not throw for preview + true (warns)', () => {
    expect(() => assertSafeBuild(env({ EXPO_PUBLIC_APP_ENV: 'preview', EXPO_PUBLIC_ALLOW_DEV_QUICK_LOGIN: 'true' }))).not.toThrow();
    expect(warn).toHaveBeenCalled();
  });
  it('does not throw for development + true', () => {
    expect(() => assertSafeBuild(env({ EXPO_PUBLIC_APP_ENV: 'development', EXPO_PUBLIC_ALLOW_DEV_QUICK_LOGIN: 'true' }))).not.toThrow();
  });
  it('does not throw for production + false or unset', () => {
    expect(() => assertSafeBuild(env({ EXPO_PUBLIC_APP_ENV: 'production', EXPO_PUBLIC_ALLOW_DEV_QUICK_LOGIN: 'false' }))).not.toThrow();
    expect(() => assertSafeBuild(env({}))).not.toThrow();
  });
});

it('app.config parseAppEnv mirror matches the runtime parser', () => {
  for (const v of [undefined, '', 'prod', 'Production ', 'development', 'preview', 'production']) {
    expect(configParse(v)).toBe(parseAppEnv(v));
  }
});
