import type { KdbxEntry, KdbxGroup } from 'kdbxweb';
import { toEntrySummary } from './vault';
import type { EntrySummary, OpenedVault } from './types';

const SEARCHED_STANDARD_FIELDS = ['Title', 'UserName', 'URL', 'Notes'];

export function normalize(text: string): string {
  return text.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
}

// Plain-text searchable fields of an entry, normalized. Protected values contribute nothing.
function searchableFields(entry: KdbxEntry): string[] {
  const out: string[] = [];
  for (const name of SEARCHED_STANDARD_FIELDS) {
    const value = entry.fields.get(name);
    if (typeof value === 'string') out.push(normalize(value));
  }
  for (const [name, value] of entry.fields) {
    if (SEARCHED_STANDARD_FIELDS.includes(name) || name === 'Password') continue;
    if (typeof value === 'string') out.push(normalize(value));
  }
  for (const tag of entry.tags) out.push(normalize(tag));
  return out;
}

function matches(entry: KdbxEntry, terms: string[]): boolean {
  const fields = searchableFields(entry);
  return terms.every((term) => fields.some((field) => field.includes(term)));
}

export function searchEntries(vault: OpenedVault, query: string): EntrySummary[] {
  const terms = normalize(query).split(/\s+/).filter(Boolean);
  if (terms.length === 0) return [];

  const { meta } = vault.db;
  const binId = meta.recycleBinEnabled === true ? meta.recycleBinUuid?.id : undefined;
  const results: EntrySummary[] = [];

  const visit = (group: KdbxGroup): void => {
    if (binId !== undefined && group.uuid.id === binId) return;
    for (const entry of group.entries) {
      if (matches(entry, terms)) results.push(toEntrySummary(vault, entry));
    }
    for (const child of group.groups) visit(child);
  };
  visit(vault.db.getDefaultGroup());
  return results;
}
