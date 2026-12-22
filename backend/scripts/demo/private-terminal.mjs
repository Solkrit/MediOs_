import { createInterface } from 'node:readline';
import { Writable } from 'node:stream';

export async function readHidden(label) {
  if (!process.stdin.isTTY || !process.stdout.isTTY) throw new Error('Run this command in an interactive terminal.');
  process.stdin.ref(); process.stdout.write(label);
  const muted = new Writable({ write(_chunk, _encoding, callback) { callback(); } });
  const rl = createInterface({ input: process.stdin, output: muted, terminal: true });
  try {
    return await new Promise((resolve, reject) => {
      let answered = false;
      rl.once('SIGINT', () => rl.close());
      rl.once('close', () => { if (!answered) reject(new Error('Cancelled.')); });
      rl.question('', answer => { answered = true; resolve(answer); });
    });
  } finally { rl.close(); process.stdin.pause(); process.stdin.unref(); muted.end(); process.stdout.write('\n'); }
}

export async function finishTerminal(code) {
  await Promise.all([new Promise(resolve => process.stdout.write('', resolve)), new Promise(resolve => process.stderr.write('', resolve))]);
  process.exit(code);
}
