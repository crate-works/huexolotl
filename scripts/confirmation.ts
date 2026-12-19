import { createInterface } from 'node:readline/promises';
import type { Readable, Writable } from 'node:stream';

type TerminalInput = Readable & { isTTY?: boolean };

export async function confirmDestructiveAction(question: string, input: TerminalInput = process.stdin, output: Writable = process.stdout): Promise<boolean> {
  if (!input.isTTY) {
    output.write('Confirmation requires an interactive terminal.\n');
    return false;
  }

  const readline = createInterface({ input, output });
  try {
    return (await readline.question(question)).trim().toLowerCase() === 'yes';
  } finally {
    readline.close();
  }
}
