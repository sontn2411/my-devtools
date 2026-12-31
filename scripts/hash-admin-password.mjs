import { hashPassword } from '../src/utils/adminSecurity.js';

const password = process.argv[2];

if (!password || password.length < 8) {
  console.error('Usage: node scripts/hash-admin-password.mjs "<password-min-8-chars>"');
  process.exit(1);
}

console.log(`ADMIN_PASSWORD_HASH=${hashPassword(password)}`);
