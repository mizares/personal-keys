import { ByteUtils, Consts, Credentials, Kdbx, KdbxError, ProtectedValue } from 'kdbxweb';
import type { KdbxEntry, KdbxGroup, KdbxUuid } from 'kdbxweb';
import { registerArgon2 } from './argon2';
import { VaultError, type VaultErrorCode } from './errors';
import { standardIcon } from './icons';
import type {
  EntryDetail,
  EntrySummary,
  FieldValue,
  GroupView,
  IconRef,
  KdfKind,
  OpenedVault,
  VaultMeta,
} from './types';

function mapErrorCode(code: string): VaultErrorCode {
  switch (code) {
    case Consts.ErrorCodes.InvalidKey:
      return 'INVALID_CREDENTIALS';
    case Consts.ErrorCodes.BadSignature:
    case Consts.ErrorCodes.FileCorrupt:
      return 'INVALID_FILE';
    case Consts.ErrorCodes.InvalidVersion:
    case Consts.ErrorCodes.Unsupported:
      return 'UNSUPPORTED_FORMAT';
    default:
      return 'UNKNOWN';
  }
}

function readKdf(db: Kdbx): KdfKind {
  const params = db.header.kdfParameters;
  if (!params) return 'aes'; // KDBX 3.x has no KDF parameters: AES-KDF with transform rounds
  const uuid = params.get('$UUID');
  if (!(uuid instanceof ArrayBuffer)) throw new VaultError('INVALID_FILE');
  switch (ByteUtils.bytesToBase64(uuid)) {
    case Consts.KdfId.Argon2d:
      return 'argon2d';
    case Consts.KdfId.Argon2id:
      return 'argon2id';
    case Consts.KdfId.Aes:
      return 'aes';
    default:
      throw new VaultError('UNSUPPORTED_FORMAT');
  }
}

function readMeta(db: Kdbx): VaultMeta {
  let kdbxVersion: VaultMeta['kdbxVersion'];
  if (db.versionMajor === 3) kdbxVersion = '3.1';
  else if (db.versionMajor === 4 && db.versionMinor === 0) kdbxVersion = '4.0';
  else if (db.versionMajor === 4 && db.versionMinor === 1) kdbxVersion = '4.1';
  else throw new VaultError('UNSUPPORTED_FORMAT');
  return { name: db.meta.name ?? '', kdbxVersion, kdf: readKdf(db) };
}

/** Wraps a typed password so the plain string is not passed around. */
export function protectPassword(text: string): ProtectedValue {
  return ProtectedValue.fromString(text);
}

export async function openVault(
  data: ArrayBuffer,
  password: ProtectedValue,
): Promise<OpenedVault> {
  registerArgon2();
  try {
    const db = await Kdbx.load(data, new Credentials(password));
    return { db, meta: readMeta(db) };
  } catch (e) {
    if (e instanceof VaultError) throw e;
    // Never forward kdbxweb's message: only the mapped code.
    // A header cut short makes kdbxweb read out of bounds (RangeError): that is a bad file.
    if (e instanceof RangeError) throw new VaultError('INVALID_FILE');
    throw new VaultError(e instanceof KdbxError ? mapErrorCode(e.code) : 'UNKNOWN');
  }
}

// ---- Vistas de solo lectura (spec 01) ----

const STANDARD_FIELDS = new Set(['Title', 'UserName', 'Password', 'URL', 'Notes']);

function resolveIcon(vault: OpenedVault, icon: number | undefined, custom: KdbxUuid | undefined): IconRef {
  if (custom && vault.db.meta.customIcons.has(custom.id)) {
    return { kind: 'custom', id: custom.id };
  }
  return standardIcon(icon ?? 0);
}

function toFieldValue(value: string | ProtectedValue | undefined): FieldValue {
  if (value === undefined) return { protected: false, text: '' };
  if (typeof value === 'string') return { protected: false, text: value };
  return { protected: true, value };
}

function plainText(value: string | ProtectedValue | undefined): string | null {
  if (value === undefined) return '';
  return typeof value === 'string' ? value : null;
}

function findGroup(root: KdbxGroup, groupId: string): KdbxGroup | null {
  if (root.uuid.id === groupId) return root;
  for (const child of root.groups) {
    const found = findGroup(child, groupId);
    if (found) return found;
  }
  return null;
}

function findEntry(group: KdbxGroup, entryId: string): KdbxEntry | null {
  for (const entry of group.entries) {
    if (entry.uuid.id === entryId) return entry;
  }
  for (const child of group.groups) {
    const found = findEntry(child, entryId);
    if (found) return found;
  }
  return null;
}

function buildGroup(vault: OpenedVault, group: KdbxGroup): GroupView {
  const { meta } = vault.db;
  return {
    id: group.uuid.id,
    name: group.name ?? '',
    icon: resolveIcon(vault, group.icon, group.customIcon),
    isRecycleBin: meta.recycleBinEnabled === true && meta.recycleBinUuid?.id === group.uuid.id,
    entryCount: group.entries.length,
    children: group.groups.map((child) => buildGroup(vault, child)),
  };
}

export function getGroupTree(vault: OpenedVault): GroupView {
  return buildGroup(vault, vault.db.getDefaultGroup());
}

export function toEntrySummary(vault: OpenedVault, entry: KdbxEntry): EntrySummary {
  return {
    id: entry.uuid.id,
    groupId: entry.parentGroup?.uuid.id ?? '',
    title: plainText(entry.fields.get('Title')),
    username: plainText(entry.fields.get('UserName')),
    url: plainText(entry.fields.get('URL')),
    icon: resolveIcon(vault, entry.icon, entry.customIcon),
  };
}

export function listEntries(vault: OpenedVault, groupId: string): EntrySummary[] {
  const group = findGroup(vault.db.getDefaultGroup(), groupId);
  if (!group) return [];
  return group.entries.map((entry) => toEntrySummary(vault, entry));
}

export function getEntry(vault: OpenedVault, entryId: string): EntryDetail | null {
  const entry = findEntry(vault.db.getDefaultGroup(), entryId);
  if (!entry) return null;
  const { fields, times } = entry;
  const customFields: EntryDetail['customFields'] = [];
  for (const [name, value] of fields) {
    if (!STANDARD_FIELDS.has(name)) customFields.push({ name, value: toFieldValue(value) });
  }
  return {
    id: entry.uuid.id,
    groupId: entry.parentGroup?.uuid.id ?? '',
    icon: resolveIcon(vault, entry.icon, entry.customIcon),
    title: toFieldValue(fields.get('Title')),
    username: toFieldValue(fields.get('UserName')),
    password: toFieldValue(fields.get('Password')),
    url: toFieldValue(fields.get('URL')),
    notes: toFieldValue(fields.get('Notes')),
    customFields,
    tags: [...entry.tags],
    created: times.creationTime ?? new Date(0),
    modified: times.lastModTime ?? new Date(0),
    expires: times.expires ? (times.expiryTime ?? null) : null,
  };
}

export function getCustomIcon(vault: OpenedVault, iconId: string): Uint8Array | null {
  const icon = vault.db.meta.customIcons.get(iconId);
  if (!icon) return null;
  return new Uint8Array(icon.data.slice(0));
}
