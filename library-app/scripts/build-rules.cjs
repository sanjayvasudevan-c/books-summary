#!/usr/bin/env node
// Renders firestore.rules / storage.rules from the *.tmpl files.
// Single source of truth for the college domain: the COLLEGE_DOMAIN env var (or --domain).
// The same value should feed EXPO_PUBLIC_COLLEGE_DOMAIN (client hint) and backend COLLEGE_DOMAIN.
const fs = require('fs');
const path = require('path');

const PLACEHOLDER = '__COLLEGE_DOMAIN__';
const DOMAIN_RE = /^[a-z0-9]([a-z0-9-]*[a-z0-9])?(\.[a-z0-9]([a-z0-9-]*[a-z0-9])?)+$/;

function validateDomain(domain) {
  const d = typeof domain === 'string' ? domain.trim().toLowerCase() : '';
  if (!DOMAIN_RE.test(d)) {
    throw new Error(`Invalid or missing COLLEGE_DOMAIN: ${JSON.stringify(domain)} (expected e.g. college.edu)`);
  }
  return d;
}

// __COLLEGE_DOMAIN_RE__ is the domain escaped for a rules string literal holding a regex
// (Firestore rules strings have no endsWith, so the check is `email.matches('[^@]+@college\\.edu')`).
function renderRules(template, domain) {
  const re = domain.replace(/\./g, '\\\\.');
  return template.split('__COLLEGE_DOMAIN_RE__').join(re).split(PLACEHOLDER).join(domain);
}

function main(argv, env) {
  const arg = (name) => {
    const i = argv.indexOf(name);
    return i >= 0 ? argv[i + 1] : undefined;
  };
  const domain = validateDomain(arg('--domain') || env.COLLEGE_DOMAIN);
  const root = path.resolve(__dirname, '..');
  const out = path.resolve(arg('--out') || root);
  fs.mkdirSync(out, { recursive: true });
  for (const name of ['firestore.rules', 'storage.rules']) {
    const tmpl = fs.readFileSync(path.join(root, `${name}.tmpl`), 'utf8');
    fs.writeFileSync(path.join(out, name), renderRules(tmpl, domain));
    console.log(`wrote ${path.join(out, name)} for @${domain}`);
  }
}

if (require.main === module) {
  try {
    main(process.argv.slice(2), process.env);
  } catch (e) {
    console.error(e.message);
    process.exit(1);
  }
}

module.exports = { validateDomain, renderRules };
