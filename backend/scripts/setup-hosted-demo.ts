import { PrismaClient } from '@prisma/client';
import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';
import { hashStaffPassword } from '../src/auth/staff-password.util';
import {
  HOSTED_DEMO,
  HostedDemoSetupError,
  initializeHostedDemo,
  inspectHostedDemo,
  validateNeonDemoTarget,
} from '../src/seed/hosted-demo-bootstrap';

// Secrets are typed in the local terminal, never stored in .env, command
// arguments, logs, or shell history. This command never reads the local .env.
async function readHidden(label: string): Promise<string> {
  if (!process.stdin.isTTY || !process.stdout.isTTY) {
    throw new HostedDemoSetupError(
      'Run this command in an interactive terminal (VS Code Terminal or PowerShell).',
    );
  }
  process.stdin.ref();
  process.stdout.write(label);
  const muted = new Writable({
    write(_chunk, _encoding, callback) {
      callback();
    },
  });
  const rl = createInterface({
    input: process.stdin,
    output: muted,
    terminal: true,
  });
  try {
    return await new Promise<string>((resolve, reject) => {
      let answered = false;
      rl.once('SIGINT', () => rl.close());
      rl.once('close', () => {
        if (!answered) reject(new HostedDemoSetupError('Setup cancelled.'));
      });
      rl.question('', (answer) => {
        answered = true;
        resolve(answer);
      });
    });
  } finally {
    rl.close();
    process.stdin.pause();
    process.stdin.unref();
    muted.end();
    process.stdout.write('\n');
  }
}

async function main() {
  const args = process.argv.slice(2);
  if (args.length !== 1 || !['--check', '--apply'].includes(args[0])) {
    throw new HostedDemoSetupError(
      'Use npm run setup:hosted -- --check (read only), or --apply (create the demo hospital).',
    );
  }
  const databaseUrl = (
    await readHidden(
      'Paste the direct Neon connection string used in Render (hidden), then press Enter: ',
    )
  ).trim();
  const target = validateNeonDemoTarget(databaseUrl);
  console.log(`Target: ${target.host}/${target.database}`);
  console.log(
    `Hospital: ${HOSTED_DEMO.name} (${HOSTED_DEMO.code}); admin: ${HOSTED_DEMO.adminEmail}`,
  );
  const prisma = new PrismaClient({
    datasources: { db: { url: databaseUrl } },
  });
  try {
    const [database] = await prisma.$queryRaw<
      Array<{ name: string }>
    >`SELECT current_database() AS name`;
    if (database?.name !== target.database) {
      throw new HostedDemoSetupError(
        'The connected database does not match the supplied Neon target.',
      );
    }
    const existing = await inspectHostedDemo(prisma);
    if (args[0] === '--check') {
      console.log(
        existing ?? {
          hospitalExists: false,
          next: 'Run npm run setup:hosted -- --apply to create the demo hospital and admin.',
        },
      );
      return;
    }
    if (existing) {
      // Take the same transaction lock and recheck; never request a password
      // that might misleadingly look like a password-reset operation.
      const result = await prisma.$transaction(
        (tx) => initializeHostedDemo(tx, ''),
        { maxWait: 10000, timeout: 90000 },
      );
      console.log(result);
      console.log(
        'Already configured. Existing account and password were not changed.',
      );
      return;
    }
    const password = await readHidden(
      'Choose the new admin password (12+ characters, at most 72 UTF-8 bytes; hidden): ',
    );
    const bytes = Buffer.byteLength(password, 'utf8');
    if (password.length < 12 || bytes > 72 || !password.trim()) {
      throw new HostedDemoSetupError(
        'Use at least 12 characters and at most 72 UTF-8 bytes for the password.',
      );
    }
    if (
      password !== (await readHidden('Repeat the admin password (hidden): '))
    ) {
      throw new HostedDemoSetupError(
        'Passwords do not match. Nothing was created.',
      );
    }
    const passwordHash = await hashStaffPassword(password);
    const result = await prisma.$transaction(
      (tx) => initializeHostedDemo(tx, passwordHash),
      { maxWait: 10000, timeout: 90000 },
    );
    console.log(result);
    console.log(
      result.created
        ? 'Setup complete. Log in using DEMO, admin@test.com, and the password you just chose.'
        : 'Already configured by another setup. Existing password was not changed.',
    );
  } finally {
    await prisma.$disconnect();
  }
}

void main()
  .catch((error: unknown) => {
    if (error instanceof HostedDemoSetupError) {
      console.error(error.message);
    } else {
      const code = (error as { code?: unknown })?.code;
      console.error(
        `Setup failed${typeof code === 'string' && /^P\d{4}$/.test(code) ? ` (${code})` : ''}. Check the Neon connection, network access and applied migrations. No partial setup transaction is committed on failure.`,
      );
      // Deliberately do not print a Prisma error stack or connection string.
    }
    process.exitCode = 1;
  })
  .finally(async () => {
    // Windows terminal handles can remain referenced after hidden readline input.
    // Prisma is disconnected above; flush the messages before ending this CLI.
    await Promise.all([
      new Promise<void>((resolve) => process.stdout.write('', () => resolve())),
      new Promise<void>((resolve) => process.stderr.write('', () => resolve())),
    ]);
    process.exit(process.exitCode ?? 0);
  });
