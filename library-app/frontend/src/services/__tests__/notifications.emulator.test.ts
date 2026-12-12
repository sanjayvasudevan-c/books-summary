import { listMyNotifications, markNotificationRead } from '../notificationRepository';
import { adminGet, adminSet, clearFirestore, createUser, signInAs } from '../../../tests/support/emulatorAuth';

beforeAll(async () => {
  await createUser('alice@college.edu');
  await createUser('bob@college.edu');
});
beforeEach(() => clearFirestore());

const note = (uid: string, at: string, title: string) => ({ uid, type: 'due_soon', title, body: 'b', createdAt: at, readAt: null });

it('lists only my notices, newest first, and marks one read', async () => {
  const { uid: a } = await signInAs('alice@college.edu');
  const { uid: b } = await createUser('bob2@college.edu');
  await adminSet('notifications', 'n1', note(a, '2026-12-10T04:00:00.000Z', 'old'));
  await adminSet('notifications', 'n2', note(a, '2026-12-12T04:00:00.000Z', 'new'));
  await adminSet('notifications', 'n3', note(b, '2026-12-12T05:00:00.000Z', 'not mine'));
  const mine = await listMyNotifications();
  expect(mine.map((n) => n.title)).toEqual(['new', 'old']);
  await markNotificationRead('n2', new Date('2026-12-12T06:00:00.000Z'));
  expect((await adminGet('notifications', 'n2')).readAt).toBe('2026-12-12T06:00:00.000Z');
  await expect(markNotificationRead('n3')).rejects.toBeTruthy(); // someone else's notice
});
