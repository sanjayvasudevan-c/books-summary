import { cmsRepository } from '../cmsRepository';
import { adminGet, adminSet, clearFirestore, createUser, signInAs, signOutAll } from '../../../../tests/support/emulatorAuth';

beforeAll(async () => {
  await createUser('admin@college.edu', { role: 'admin' });
  await createUser('editor@college.edu', { role: 'editor' });
  await createUser('student@college.edu');
});
beforeEach(async () => {
  await clearFirestore();
  await signOutAll();
});

const topic = { slug: 'linux', name: 'Linux' };

describe('cmsRepository against the emulator rules', () => {
  it.each(['admin@college.edu', 'editor@college.edu'])('%s saves a draft and lists it', async (email) => {
    const { uid } = await signInAs(email);
    const doc = await cmsRepository.saveDraft('topic', null, topic, { uid });
    expect(doc).toMatchObject({ id: 'linux', status: 'draft', version: 0 });
    const page = await cmsRepository.listPage('topic', { status: 'draft' });
    expect(page.items.map((i) => i.id)).toEqual(['linux']);
    expect(await cmsRepository.counts('topic')).toEqual({ draft: 1, published: 0, needs_review: 0 });
  });

  it('an update through the client leaves status and version alone (a published doc stays published)', async () => {
    await adminSet('topics', 'linux', { ...topic, status: 'published', version: 3, updatedAt: '2026-01-01T00:00:00Z' });
    const { uid } = await signInAs('editor@college.edu');
    await cmsRepository.saveDraft('topic', 'linux', { ...topic, name: 'Linux 2', status: 'draft', version: 0 }, { uid });
    expect(await adminGet('topics', 'linux')).toMatchObject({ name: 'Linux 2', status: 'published', version: 3 });
  });

  it('the editor deletes a draft but not a published doc', async () => {
    await adminSet('topics', 'a', { ...topic, slug: 'a', status: 'draft', version: 0, updatedAt: 'x' });
    await adminSet('topics', 'b', { ...topic, slug: 'b', status: 'published', version: 1, updatedAt: 'x' });
    await signInAs('editor@college.edu');
    await cmsRepository.deleteDraft('topic', 'a');
    await expect(cmsRepository.deleteDraft('topic', 'b')).rejects.toThrow(/permission|false for/i);
    expect(await adminGet('topics', 'a')).toBeUndefined();
  });

  it('a student is denied listing and saving', async () => {
    await adminSet('topics', 'linux', { ...topic, status: 'draft', version: 0, updatedAt: 'x' });
    const { uid } = await signInAs('student@college.edu');
    await expect(cmsRepository.listPage('topic')).rejects.toThrow(/permission|false for/i);
    await expect(cmsRepository.saveDraft('topic', null, topic, { uid })).rejects.toThrow(/permission|false for/i);
  });
});
