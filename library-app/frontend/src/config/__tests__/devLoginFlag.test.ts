import { parseAppEnv, resolveDevQuickLogin } from '../devLoginFlag';

describe('parseAppEnv', () => {
  it.each([undefined, '', 'prod', 'Production ', 'garbage'])('%p -> production', (v) => {
    expect(parseAppEnv(v as string | undefined)).toBe('production');
  });
  it('passes through development and preview', () => {
    expect(parseAppEnv('development')).toBe('development');
    expect(parseAppEnv('preview')).toBe('preview');
    expect(parseAppEnv('production')).toBe('production');
  });
});

describe('resolveDevQuickLogin', () => {
  it('enables in development + __DEV__', () => {
    expect(resolveDevQuickLogin({ flag: 'true', appEnv: 'development', isDev: true }).enabled).toBe(true);
  });
  it('disabled in production', () => {
    expect(resolveDevQuickLogin({ flag: 'true', appEnv: 'production', isDev: true }).enabled).toBe(false);
  });
  it('disabled with error when flag on but not __DEV__', () => {
    const r = resolveDevQuickLogin({ flag: 'true', appEnv: 'development', isDev: false });
    expect(r.enabled).toBe(false);
    expect(r.error).toBeTruthy();
  });
  it.each(['TRUE', '1', '', undefined, 'false', ' true'])('flag %p -> disabled', (flag) => {
    expect(resolveDevQuickLogin({ flag: flag as string | undefined, appEnv: 'development', isDev: true }).enabled).toBe(false);
  });
  it('flag off produces no error', () => {
    expect(resolveDevQuickLogin({ flag: 'false', appEnv: 'production', isDev: false }).error).toBeUndefined();
  });
});
