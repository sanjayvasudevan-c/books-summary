import { ReviewRepository, reviewKey } from '../reviewRepository';
import { adminGet, adminSet, clearFirestore, createUser, signInAs } from '../../../tests/support/emulatorAuth';

const A = { studentId: 'STU-1', studentName: 'Alice' };
const B = { studentId: 'STU-2', studentName: 'Bob' };

beforeAll(async () => {
  await createUser('alice@college.edu');
  await createUser('bob@college.edu');
});
beforeEach(async () => {
  await clearFirestore();
});

describe('title-level reviews', () => {
  it('reviewKey prefers titleId, falls back to the copy id', () => {
    expect(reviewKey({ id: 'LIB1:ACC-1', titleId: 'T9' })).toBe('T9');
    expect(reviewKey({ id: 'LIB1:CS01-1' })).toBe('LIB1:CS01-1');
  });

  it('creates, then updates, keeping createdAt; status stays visible', async () => {
    const { uid } = await signInAs('alice@college.edu');
    const first = await ReviewRepository.upsertMyReview('T1', { ...A, rating: 5, comment: 'great' });
    const created = await adminGet('titles/T1/reviews', uid);
    expect(created).toMatchObject({ uid, rating: 5, status: 'visible', helpfulCount: 0, reportCount: 0, titleId: 'T1' });
    const again = await ReviewRepository.upsertMyReview('T1', { ...A, rating: 3, comment: 'ok' });
    expect(again.rating).toBe(3);
    expect(again.createdAt).toBe(first.createdAt);
    expect((await ReviewRepository.getMyReview('T1'))?.comment).toBe('ok');
  });

  it('is shared by every copy of the title and averages across students', async () => {
    await signInAs('alice@college.edu');
    await ReviewRepository.upsertMyReview(reviewKey({ id: 'LIB1:ACC-1', titleId: 'T1' }), { ...A, rating: 5, comment: '' });
    await signInAs('bob@college.edu');
    await ReviewRepository.upsertMyReview(reviewKey({ id: 'LIB1:ACC-2', titleId: 'T1' }), { ...B, rating: 2, comment: 'meh' });
    const s = await ReviewRepository.getReviews('T1');
    expect(s.ratingsCount).toBe(2);
    expect(s.averageRating).toBe(3.5);
  });

  it('clamps out-of-range ratings, hidden reviews are not listed', async () => {
    await signInAs('alice@college.edu');
    const r = await ReviewRepository.upsertMyReview('T1', { ...A, rating: 9, comment: 'x' });
    expect(r.rating).toBe(5);
    await adminSet('titles/T1/reviews', 'zed', { uid: 'zed', rating: 1, comment: '', status: 'hidden', helpfulCount: 0, reportCount: 0 });
    expect((await ReviewRepository.getReviews('T1')).ratingsCount).toBe(1);
  });

  it('getMyReviews lists only the caller’s own reviews across titles', async () => {
    await signInAs('alice@college.edu');
    await ReviewRepository.upsertMyReview('T1', { ...A, rating: 4, comment: '' });
    await ReviewRepository.upsertMyReview('T2', { ...A, rating: 2, comment: '' });
    await signInAs('bob@college.edu');
    await ReviewRepository.upsertMyReview('T1', { ...B, rating: 1, comment: '' });
    expect((await ReviewRepository.getMyReviews()).map((x) => x.titleKey)).toEqual(['T1']);
    await signInAs('alice@college.edu');
    expect((await ReviewRepository.getMyReviews()).map((x) => x.titleKey).sort()).toEqual(['T1', 'T2']);
  });
});
