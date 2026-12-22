import { PrismaClient } from '@prisma/client';
import bcrypt from 'bcrypt';
import { DateTime } from 'luxon';
import { createRequire } from 'node:module';
import { readHidden, finishTerminal } from './demo/private-terminal.mjs';
import { seedHostedCheckpoint } from './demo/hosted-checkpoint.mjs';

// Reuse the already-tested Neon URL guard, via the existing ts-node dependency.
const { validateNeonDemoTarget } = createRequire(import.meta.url)('../src/seed/hosted-demo-bootstrap.ts');
let phase = 'input';
async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--apply', '--check'].includes(args[0])) throw new Error('Use npm run demo:hosted -- --apply to seed, or --check for read-only verification.');
  const checkOnly = args[0] === '--check';
  const databaseUrl = (await readHidden('Paste the direct Neon connection string used by Render (hidden): ')).trim();
  const target = validateNeonDemoTarget(databaseUrl);
  const day = process.env.DEMO_SEED_DATE || DateTime.now().setZone('Asia/Kolkata').toISODate();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(day) || DateTime.fromISO(day).toISODate() !== day) throw new Error('DEMO_SEED_DATE must be a valid YYYY-MM-DD date.');
  console.log(`Target: ${target.host}/${target.database}; DEMO hospital; presentation date ${day}.`);
  let passwordHash;
  if (!checkOnly) {
    const password = await readHidden('Choose a password for NEW demo staff accounts (12+ characters, max 72 UTF-8 bytes; hidden): ');
    if (password.length < 12 || Buffer.byteLength(password, 'utf8') > 72 || !password.trim()) throw new Error('Use at least 12 characters and at most 72 UTF-8 bytes.');
    if (password !== await readHidden('Repeat the demo staff password (hidden): ')) throw new Error('Passwords do not match. Nothing was inserted.');
    passwordHash = await bcrypt.hash(password, 12);
  }
  phase = 'database';
  const prisma = new PrismaClient({ datasources: { db: { url: databaseUrl } } });
  try {
    const [database] = await prisma.$queryRaw`SELECT current_database() AS name`;
    if (database?.name !== target.database) throw new Error('Connected database does not match the selected Neon target.');
    const result = await prisma.$transaction(tx => seedHostedCheckpoint(tx, { day, passwordHash, checkOnly }), { maxWait: 10000, timeout: 180000 });
    console.log(JSON.stringify({ ...result, target }, null, 2));
    console.log(checkOnly ? 'Read-only verification complete.' : 'Hosted demo data prepared. Existing records and passwords were preserved.');
  } finally { await prisma.$disconnect(); }
}

main().then(() => finishTerminal(0)).catch(async error => {
  // Never print Prisma errors/stacks, connection URLs, passwords or hashes.
  if (phase === 'input') console.error(error.message);
  else {
    const known = /^The existing|^IPD or Emergency|^Required existing role|^Pre-existing|^Fixture ID|^Connected database|^Demo date|^A private demo-account/.test(error.message || '');
    console.error(known ? error.message : `Hosted seed stopped${/^P\d{4}$/.test(error.code || '') ? ` (${error.code})` : ''}. Check the Neon connection, migrations and demo plan. The transaction was rolled back.`);
  }
  await finishTerminal(1);
});
