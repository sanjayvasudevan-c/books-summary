import { UserRole } from '../types';

/** Exact match of the part after the last '@', case-insensitive. Empty domain = no client-side hint. */
export function emailInDomain(email: string, domain: string): boolean {
  if (!domain) return true;
  if (!email || email.split('@').length !== 2) return false;
  return email.split('@')[1].trim().toLowerCase() === domain.trim().toLowerCase();
}

const ROLES: readonly UserRole[] = ['admin', 'editor', 'club_owner'];

/** The `role` custom claim is the only authority: an exact known string, everything else is student. */
export function roleFromClaims(claims: Record<string, unknown> | null | undefined): UserRole {
  const r = claims?.role;
  return typeof r === 'string' && (ROLES as readonly string[]).includes(r) ? (r as UserRole) : 'student';
}

/** The club a `club_owner` may edit, from the `clubId` claim; null for every other role. */
export function clubIdFromClaims(claims: Record<string, unknown> | null | undefined): string | null {
  const c = claims?.clubId;
  return claims?.role === 'club_owner' && typeof c === 'string' && c ? c : null;
}

/** Thrown when sign-in/registration succeeded but the email is not verified yet. Message is user-facing. */
export class VerificationRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VerificationRequiredError';
  }
}
