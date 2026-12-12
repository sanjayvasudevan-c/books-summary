import { mergeTokens, PushDeps, registerForPush } from '../pushService';

const base = (o: Partial<PushDeps> = {}): PushDeps & { saved: string[] } => {
  const saved: string[] = [];
  return {
    platform: 'android', isDevice: true, isExpoGo: false, projectId: 'p1',
    getPermission: async () => 'granted', requestPermission: async () => 'granted',
    getToken: async () => 'ExponentPushToken[x]', saveToken: async (t) => { saved.push(t); }, saved, ...o
  };
};

it('skips where push cannot work', async () => {
  expect(await registerForPush(base({ platform: 'web' }))).toBe('unsupported_web');
  expect(await registerForPush(base({ isDevice: false }))).toBe('unsupported_simulator');
  expect(await registerForPush(base({ isExpoGo: true }))).toBe('unsupported_expo_go');
  expect(await registerForPush(base({ projectId: undefined }))).toBe('no_project_id');
});

it('registers and saves the token without asking again when already granted', async () => {
  const req = jest.fn();
  const d = base({ requestPermission: req });
  expect(await registerForPush(d)).toBe('registered');
  expect(d.saved).toEqual(['ExponentPushToken[x]']);
  expect(req).not.toHaveBeenCalled();
});

it('asks once when undetermined; stops when denied; never throws', async () => {
  expect(await registerForPush(base({ getPermission: async () => 'undetermined' }))).toBe('registered');
  const denied = base({ getPermission: async () => 'undetermined', requestPermission: async () => 'denied' });
  expect(await registerForPush(denied)).toBe('permission_denied');
  expect(denied.saved).toEqual([]);
  expect(await registerForPush(base({ getToken: async () => { throw new Error('x'); } }))).toBe('error');
});

it('mergeTokens dedupes and keeps the newest five', () => {
  expect(mergeTokens(['a', 'b'], 'a')).toEqual(['b', 'a']);
  expect(mergeTokens(['1', '2', '3', '4', '5'], '6')).toEqual(['2', '3', '4', '5', '6']);
});
