import { PassThrough } from 'node:stream';
import { describe, expect, it } from 'vitest';
import { confirmDestructiveAction } from './confirmation.ts';

describe('confirmDestructiveAction', () => {
  it('only confirms when the user types yes', async () => {
    const input = Object.assign(new PassThrough(), { isTTY: true });
    const output = new PassThrough();
    const confirmed = confirmDestructiveAction('Delete index? ', input, output);
    input.write('yes\n');
    await expect(confirmed).resolves.toBe(true);

    const noInput = Object.assign(new PassThrough(), { isTTY: true });
    const noOutput = new PassThrough();
    const notConfirmed = confirmDestructiveAction('Delete index? ', noInput, noOutput);
    noInput.write('no\n');
    await expect(notConfirmed).resolves.toBe(false);
  });

  it('does not confirm without an interactive terminal', async () => {
    const input = new PassThrough();
    const output = new PassThrough();

    await expect(confirmDestructiveAction('Delete index? ', input, output)).resolves.toBe(false);
    expect(output.read()?.toString()).toBe('Confirmation requires an interactive terminal.\n');
  });
});
