import type * as kdbxweb from 'kdbxweb';

export type KdfKind = 'aes' | 'argon2d' | 'argon2id';

export interface VaultMeta {
  name: string; // db.meta.name, '' if missing
  kdbxVersion: '3.1' | '4.0' | '4.1';
  kdf: KdfKind;
}

export interface OpenedVault {
  db: kdbxweb.Kdbx; // consumed only by core modules
  meta: VaultMeta;
}

export type FieldValue =
  | { protected: false; text: string }
  | { protected: true; value: kdbxweb.ProtectedValue };

export type IconRef =
  | { kind: 'standard'; index: number; name: string }
  | { kind: 'custom'; id: string };

export interface GroupView {
  id: string; // KdbxUuid.id
  name: string;
  icon: IconRef;
  isRecycleBin: boolean;
  entryCount: number; // direct entries only
  children: GroupView[];
}

export interface EntrySummary {
  id: string;
  groupId: string;
  title: string | null; // null when the field is protected in the file
  username: string | null;
  url: string | null;
  icon: IconRef;
}

export interface EntryDetail {
  id: string;
  groupId: string;
  icon: IconRef;
  title: FieldValue;
  username: FieldValue;
  password: FieldValue;
  url: FieldValue;
  notes: FieldValue;
  customFields: { name: string; value: FieldValue }[]; // file order
  tags: string[];
  created: Date;
  modified: Date;
  expires: Date | null; // null when times.expires is false
}
