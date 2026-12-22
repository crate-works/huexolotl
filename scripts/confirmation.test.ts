import { PassThrough } from 'node:stream';
import { confirm } from '@inquirer/prompts';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { confirmDestructiveAction } from './confirmation.ts';

vi.mock('@inquirer/prompts', () => ({
  confirm: vi.fn(),
}));

describe('confirmDestructiveAction', () => {
  beforeEach(() => {
    vi.mocked(confirm).mockReset();
  });

  it('uses the Inquirer confirm prompt', async () => {
    const input = Object.assign(new PassThrough(), { isTTY: true });
    const output = new PassThrough();
    vi.mocked(confirm).mockResolvedValue(true);

    const confirmed = confirmDestructiveAction('Delete index?', input, output);

    await expect(confirmed).resolves.toBe(true);
    expect(confirm).toHaveBeenCalledWith(
      {
        message: 'Delete index?',
        default: false,
      },
      { input, output },
    );
  });

  it('does not confirm without an interactive terminal', async () => {
    const input = new PassThrough();
    const output = new PassThrough();

    await expect(confirmDestructiveAction('Delete index? ', input, output)).resolves.toBe(false);
    expect(output.read()?.toString()).toBe('Confirmation requires an interactive terminal.\n');
  });
});
