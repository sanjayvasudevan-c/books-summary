import {
  collection,
  collectionGroup,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  setDoc,
  updateDoc,
  where
} from 'firebase/firestore';
import { auth, db } from '../config/firebase';
import { Book, BookReview } from '../types';

const REVIEW_LIMIT = 50;

/** Reviews belong to the title; legacy demo copies without a titleId review under their own id. */
export function reviewKey(book: Pick<Book, 'id' | 'titleId'>): string {
  return book.titleId ?? book.id;
}

function requireUid(): string {
  const uid = auth.currentUser?.uid;
  if (!uid) throw new Error('Please sign in again.');
  return uid;
}

function toReview(uid: string, d: Record<string, any>): BookReview {
  return {
    id: uid,
    studentId: d.studentId ?? uid,
    studentName: d.studentName ?? 'Student',
    rating: d.rating,
    comment: d.comment ?? '',
    createdAt: d.createdAt ?? '',
    moderationStatus: 'approved'
  };
}

export interface ReviewSummary {
  reviews: BookReview[];
  averageRating: number;
  ratingsCount: number;
}

/**
 * titles/{titleKey}/reviews/{uid}: one review per student per title (so copy 1 and copy 2 share it).
 * The average is computed from up to 50 visible reviews (a server aggregate arrives with the engagement phase).
 */
export const ReviewRepository = {
  async getReviews(titleKey: string, max = REVIEW_LIMIT): Promise<ReviewSummary> {
    const snap = await getDocs(
      query(collection(db, 'titles', titleKey, 'reviews'), where('status', '==', 'visible'), limit(Math.min(max, REVIEW_LIMIT)))
    );
    const reviews = snap.docs
      .map((d) => toReview(d.id, d.data()))
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    const sum = reviews.reduce((n, r) => n + r.rating, 0);
    return {
      reviews,
      ratingsCount: reviews.length,
      averageRating: reviews.length ? Number((sum / reviews.length).toFixed(1)) : 0
    };
  },

  async getMyReview(titleKey: string): Promise<BookReview | null> {
    const uid = requireUid();
    const snap = await getDoc(doc(db, 'titles', titleKey, 'reviews', uid));
    return snap.exists() ? toReview(uid, snap.data()) : null;
  },

  async upsertMyReview(
    titleKey: string,
    input: { studentId: string; studentName: string; rating: number; comment: string }
  ): Promise<BookReview> {
    const uid = requireUid();
    const ref = doc(db, 'titles', titleKey, 'reviews', uid);
    const now = new Date().toISOString();
    const rating = Math.min(5, Math.max(1, Math.round(input.rating)));
    const comment = input.comment.trim().slice(0, 1000);
    const existing = await getDoc(ref);
    if (existing.exists()) {
      await updateDoc(ref, { rating, comment, studentName: input.studentName, updatedAt: now });
    } else {
      await setDoc(ref, {
        uid,
        titleId: titleKey,
        studentId: input.studentId,
        studentName: input.studentName,
        rating,
        comment,
        createdAt: now,
        updatedAt: now,
        status: 'visible',
        helpfulCount: 0,
        reportCount: 0
      });
    }
    return toReview(uid, (await getDoc(ref)).data()!);
  },

  /** All of the caller's own reviews (collection-group query filtered by uid, as the rules require). */
  async getMyReviews(): Promise<{ titleKey: string; review: BookReview }[]> {
    const uid = requireUid();
    const snap = await getDocs(query(collectionGroup(db, 'reviews'), where('uid', '==', uid), limit(100)));
    return snap.docs
      .map((d) => ({ titleKey: d.ref.parent.parent!.id, review: toReview(uid, d.data()) }))
      .sort((a, b) => b.review.createdAt.localeCompare(a.review.createdAt));
  }
};

/** In-memory reviews for the local mock data provider (no Firebase). */
const localReviews = new Map<string, BookReview>(); // `${titleKey}|${uid}`
const LOCAL_UID = 'local-user';
export const LocalReviewRepository: typeof ReviewRepository = {
  async getReviews(titleKey) {
    const reviews = [...localReviews.entries()].filter(([k]) => k.startsWith(`${titleKey}|`)).map(([, v]) => v);
    const sum = reviews.reduce((n, r) => n + r.rating, 0);
    return { reviews, ratingsCount: reviews.length, averageRating: reviews.length ? Number((sum / reviews.length).toFixed(1)) : 0 };
  },
  async getMyReview(titleKey) {
    return localReviews.get(`${titleKey}|${LOCAL_UID}`) ?? null;
  },
  async upsertMyReview(titleKey, input) {
    const prev = localReviews.get(`${titleKey}|${LOCAL_UID}`);
    const review: BookReview = {
      id: LOCAL_UID,
      studentId: input.studentId,
      studentName: input.studentName,
      rating: Math.min(5, Math.max(1, Math.round(input.rating))),
      comment: input.comment.trim(),
      createdAt: prev?.createdAt ?? new Date().toISOString(),
      moderationStatus: 'approved'
    };
    localReviews.set(`${titleKey}|${LOCAL_UID}`, review);
    return review;
  },
  async getMyReviews() {
    return [...localReviews.entries()]
      .filter(([k]) => k.endsWith(`|${LOCAL_UID}`))
      .map(([k, review]) => ({ titleKey: k.split('|')[0], review }));
  }
};
