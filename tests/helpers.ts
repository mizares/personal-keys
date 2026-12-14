import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import * as kdbxweb from 'kdbxweb';
import { openVault } from '../src/core/vault';
import type { GroupView, OpenedVault } from '../src/core/types';

export const PASSWORD = 'Contraseña123#';

export function pw(text: string): kdbxweb.ProtectedValue {
  return kdbxweb.ProtectedValue.fromString(text);
}

export function readFixture(name: string): ArrayBuffer {
  const buf = readFileSync(join(__dirname, 'fixtures', name));
  return buf.buffer.slice(buf.byteOffset, buf.byteOffset + buf.byteLength) as ArrayBuffer;
}

export function openFixture(name: string, password = PASSWORD): Promise<OpenedVault> {
  return openVault(readFixture(name), pw(password));
}

export function findGroupView(root: GroupView, name: string): GroupView {
  if (root.name === name) return root;
  for (const child of root.children) {
    try {
      return findGroupView(child, name);
    } catch {
      // sigue buscando en el siguiente hijo
    }
  }
  throw new Error(`group not found: ${name}`);
}
