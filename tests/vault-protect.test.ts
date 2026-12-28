import { ProtectedValue } from 'kdbxweb';
import { describe, expect, it } from 'vitest';
import { openVault, protectPassword } from '../src/core/vault';
import { PASSWORD, readFixture } from './helpers';

describe('protectPassword', () => {
  it('devuelve un ProtectedValue con el mismo texto', () => {
    const value = protectPassword(PASSWORD);
    expect(value).toBeInstanceOf(ProtectedValue);
    expect(value.getText()).toBe(PASSWORD);
  });

  it('admite la cadena vacía', () => {
    expect(protectPassword('').getText()).toBe('');
  });

  it('el valor sirve para abrir una bóveda', async () => {
    const vault = await openVault(readFixture('kdbx4-argon2id.kdbx'), protectPassword(PASSWORD));
    expect(vault.meta.name).toBe('kdbx4-argon2id');
  });
});
