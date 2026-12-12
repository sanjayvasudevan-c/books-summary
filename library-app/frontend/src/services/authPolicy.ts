import { UserRole } from '../types';

/** Exact match of the part after the last '@', case-insensitive. Empty domain = no client-side hint. */
export function emailInDomain(email: string, domain: string): boolean {
  if (!domain) return true;
  if (!email || email.split('@').length !== 2) return false;
  return email.split('@')[1].trim().toLowerCase() === domain.trim().toLowerCase();
}

/** The `role` custom claim is the only authority: exactly 'admin' means admin, everything else is student. */
export function roleFromClaims(claims: Record<string, unknown> | null | undefined): UserRole {
  return claims && claims.role === 'admin' ? 'admin' : 'student';
}

/** Thrown when sign-in/registration succeeded but the email is not verified yet. Message is user-facing. */
export class VerificationRequiredError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'VerificationRequiredError';
  }
}
