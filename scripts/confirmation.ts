import type { Readable, Writable } from 'node:stream';
import { confirm } from '@inquirer/prompts';

type TerminalInput = Readable & { isTTY?: boolean };

export async function confirmDestructiveAction(question: string, input: TerminalInput = process.stdin, output: Writable = process.stdout): Promise<boolean> {
  if (!input.isTTY) {
    output.write('Confirmation requires an interactive terminal.\n');
    return false;
  }
  return confirm({ message: question, default: false }, { input, output });
}
