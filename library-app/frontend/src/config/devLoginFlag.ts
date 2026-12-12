// Pure helpers (no React Native imports) shared by runtime config and app.config.ts.
export type AppEnv = 'development' | 'preview' | 'production';

/** Anything unknown or unset resolves to 'production' (fail closed). */
export function parseAppEnv(raw: string | undefined): AppEnv {
  if (raw === 'development' || raw === 'preview' || raw === 'production') return raw;
  return 'production';
}

export function resolveDevQuickLogin(input: {
  flag: string | undefined;
  appEnv: AppEnv;
  isDev: boolean;
}): { enabled: boolean; error?: string; warning?: string } {
  // Only the exact lowercase string 'true' turns the flag on.
  if (input.flag !== 'true') return { enabled: false };
  if (input.appEnv === 'production') {
    return { enabled: false, error: 'Dev quick-login flag is set in a production build; forcing it OFF.' };
  }
  if (!input.isDev) {
    return { enabled: false, error: 'Dev quick-login flag is set in a non-__DEV__ (release) build; forcing it OFF.' };
  }
  const warning = input.appEnv === 'preview' ? 'Dev quick-login enabled in a preview build.' : undefined;
  return { enabled: true, warning };
}
