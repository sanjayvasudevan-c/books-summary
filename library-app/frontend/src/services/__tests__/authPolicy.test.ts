import { emailInDomain, roleFromClaims, VerificationRequiredError } from '../authPolicy';

describe('emailInDomain', () => {
  it.each([
    ['a@college.edu', 'college.edu', true],
    ['A@COLLEGE.EDU', 'college.edu', true],
    ['a@college.edu', 'College.EDU', true],
    ['a@notcollege.edu', 'college.edu', false],
    ['a@college.edu.evil.com', 'college.edu', false],
    ['a@evil.com@college.edu', 'college.edu', false],
    ['college.edu', 'college.edu', false],
    ['', 'college.edu', false],
    ['a@college.edu', '', true] // no domain configured: client hint is skipped, rules still enforce
  ])('%s vs %s -> %s', (email, domain, expected) => {
    expect(emailInDomain(email, domain)).toBe(expected);
  });
});

describe('roleFromClaims', () => {
  it('is admin only for the exact claim', () => {
    expect(roleFromClaims({ role: 'admin' })).toBe('admin');
  });
  it.each([{}, { role: 'Admin' }, { role: 'student' }, { role: true }, { admin: true }, null, undefined])(
    'is student for %p',
    (c) => {
      expect(roleFromClaims(c as any)).toBe('student');
    }
  );
});

describe('VerificationRequiredError', () => {
  it('is an Error with a readable message', () => {
    const e = new VerificationRequiredError('verify me');
    expect(e).toBeInstanceOf(Error);
    expect(e.message).toBe('verify me');
    expect(e.name).toBe('VerificationRequiredError');
  });
});
