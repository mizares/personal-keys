import { invoke } from '@tauri-apps/api/core';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { OpenUrlError, openUrl } from '../src/platform/tauri';

vi.mock('@tauri-apps/api/core', () => ({ invoke: vi.fn() }));

const invokeMock = vi.mocked(invoke);

const URL_TEXT = 'https://example.com/?q=a%20b#c';

/** Resolves with the error a rejected call produced. */
async function rejectionOf(call: Promise<unknown>): Promise<OpenUrlError> {
  const error = await call.then(
    () => {
      throw new Error('expected a rejection');
    },
    (e: unknown) => e,
  );
  expect(error).toBeInstanceOf(OpenUrlError);
  return error as OpenUrlError;
}

beforeEach(() => {
  invokeMock.mockReset();
});

describe('openUrl', () => {
  it('invoca open_url con la URL recibida', async () => {
    invokeMock.mockResolvedValue(null);
    await expect(openUrl(URL_TEXT)).resolves.toBeUndefined();
    expect(invokeMock.mock.calls).toEqual([['open_url', { url: URL_TEXT }]]);
  });

  it.each(['unsupported-url', 'open-failed'])(
    'convierte el código %s en OpenUrlError',
    async (code) => {
      invokeMock.mockRejectedValue(code);
      const error = await rejectionOf(openUrl(URL_TEXT));
      expect(error.code).toBe(code);
    },
  );

  it.each(['unsupported', `refused: ${URL_TEXT}`, new Error(`refused: ${URL_TEXT}`), undefined])(
    'sustituye un rechazo desconocido (%s) sin reenviar su texto',
    async (rejection) => {
      invokeMock.mockRejectedValue(rejection);
      const error = await rejectionOf(openUrl(URL_TEXT));
      expect(error.code).toBe('open-failed');
      expect(error.message).toBe('open-failed');
      expect(error.cause).toBeUndefined();
    },
  );
});
