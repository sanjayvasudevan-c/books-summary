import { execFileSync, spawnSync } from 'child_process';
import fs from 'fs';
import os from 'os';
import path from 'path';

// eslint-disable-next-line @typescript-eslint/no-var-requires
const { renderRules, validateDomain } = require('../../scripts/build-rules.cjs');
const SCRIPT = path.resolve(__dirname, '../../scripts/build-rules.cjs');

describe('validateDomain', () => {
  it('lowercases a valid domain', () => expect(validateDomain('College.EDU')).toBe('college.edu'));
  it.each(['', 'x', "a'b.edu", 'a b.edu', '@college.edu', 'college.edu/', 'a..edu', undefined])(
    'rejects %p',
    (d) => expect(() => validateDomain(d as any)).toThrow()
  );
});

describe('renderRules', () => {
  it('replaces every placeholder', () => {
    expect(renderRules('x __COLLEGE_DOMAIN__ y __COLLEGE_DOMAIN__', 'college.edu')).toBe(
      'x college.edu y college.edu'
    );
  });
});

describe('renderRules regex placeholder', () => {
  it('escapes dots for a rules string literal', () => {
    expect(renderRules("matches('[^@]+@__COLLEGE_DOMAIN_RE__')", 'cit.ac.in')).toBe("matches('[^@]+@cit\\\\.ac\\\\.in')");
  });
});

describe('CLI', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'rules-'));
  it('writes both rule files from env', () => {
    execFileSync('node', [SCRIPT, '--out', tmp], { env: { ...process.env, COLLEGE_DOMAIN: 'college.edu' } });
    for (const f of ['firestore.rules', 'storage.rules']) {
      const t = fs.readFileSync(path.join(tmp, f), 'utf8');
      expect(t).toContain('@college\\\\.edu');
      expect(t).not.toContain('__COLLEGE_DOMAIN__');
    }
  });
  it('fails without a domain', () => {
    const env = { ...process.env };
    delete env.COLLEGE_DOMAIN;
    const r = spawnSync('node', [SCRIPT, '--out', tmp], { env });
    expect(r.status).not.toBe(0);
  });
});
