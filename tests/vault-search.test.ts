import { beforeAll, describe, expect, it } from 'vitest';
import * as kdbxweb from 'kdbxweb';
import { normalize, searchEntries } from '../src/core/search';
import { getGroupTree, listEntries } from '../src/core/vault';
import type { EntrySummary, OpenedVault } from '../src/core/types';
import { openFixture } from './helpers';

const FILE = 'kdbx4-structure.kdbx';

let vault: OpenedVault;

function titles(results: EntrySummary[]): (string | null)[] {
  return results.map((r) => r.title);
}

function findEntry(v: OpenedVault, title: string): kdbxweb.KdbxEntry {
  const visit = (group: kdbxweb.KdbxGroup): kdbxweb.KdbxEntry | null => {
    for (const entry of group.entries) {
      if (entry.fields.get('Title') === title) return entry;
    }
    for (const child of group.groups) {
      const found = visit(child);
      if (found) return found;
    }
    return null;
  };
  const found = visit(v.db.getDefaultGroup());
  if (!found) throw new Error(`entry not found: ${title}`);
  return found;
}

beforeAll(async () => {
  vault = await openFixture(FILE);
});

describe('normalize', () => {
  it('quita diacríticos y pasa a minúsculas', () => {
    expect(normalize('Contraseña')).toBe('contrasena');
    expect(normalize('ÁÉÍÓÚ')).toBe('aeiou');
    expect(normalize('ü')).toBe('u');
    expect(normalize('MiXeD CaSe')).toBe('mixed case');
  });
});

describe('searchEntries sobre el fixture', () => {
  it.each([
    ['etiqueta1', ['Entrada completa']],
    ['notas de prueba', ['Entrada completa']],
    ['ejemplo.test', ['Entrada completa']],
    ['valor-plano', ['Entrada campos']],
    ['ENTRADA COMPLETA', ['Entrada completa']],
    ['completa usuario-completa', ['Entrada completa']],
  ])('%s', (query, expected) => {
    expect(titles(searchEntries(vault, query))).toEqual(expected);
  });

  it.each([
    ['valor-secreto'], // custom protegido
    ['secreto-completa'], // contraseña
    ['borrada'], // papelera
    ['completa campos'], // AND entre términos
    [''],
    ['   '],
    ['Grupo'], // nombres de grupo
  ])('%j devuelve []', (query) => {
    expect(searchEntries(vault, query)).toEqual([]);
  });

  it('orden de pre-order sin papelera', () => {
    expect(titles(searchEntries(vault, 'entrada'))).toEqual([
      'Entrada completa',
      'Entrada icono propio',
      'Entrada campos',
      'Entrada usuario protegido',
    ]);
  });

  it('cada resultado es igual al de listEntries de su grupo', () => {
    const results = searchEntries(vault, 'entrada');
    expect(results.length).toBeGreaterThan(0);
    for (const result of results) {
      const listed = listEntries(vault, result.groupId).find((e) => e.id === result.id);
      expect(result).toEqual(listed);
    }
  });
});

describe('searchEntries con cambios en memoria', () => {
  it('título con diacríticos y mayúsculas', async () => {
    const fresh = await openFixture(FILE);
    findEntry(fresh, 'Entrada completa').fields.set('Title', 'Contraseña Gmail');
    for (const q of ['contrasena', 'GMAIL', 'contraseña']) {
      expect(titles(searchEntries(fresh, q))).toEqual(['Contraseña Gmail']);
    }
  });

  it('no busca en nombres de campos personalizados', async () => {
    const fresh = await openFixture(FILE);
    findEntry(fresh, 'Entrada completa').fields.set('nombrecampo', 'x');
    expect(searchEntries(fresh, 'nombrecampo')).toEqual([]);
  });

  it('usuario protegido: no se busca, la entrada sigue encontrándose por título', async () => {
    const fresh = await openFixture(FILE);
    findEntry(fresh, 'Entrada usuario protegido').fields.set(
      'UserName',
      kdbxweb.ProtectedValue.fromString('usuario-oculto'),
    );
    expect(searchEntries(fresh, 'usuario-oculto')).toEqual([]);
    expect(titles(searchEntries(fresh, 'usuario protegido'))).toEqual(['Entrada usuario protegido']);
  });

  it('papelera desactivada: se incluye su contenido', async () => {
    const fresh = await openFixture(FILE);
    fresh.db.meta.recycleBinEnabled = false;
    expect(titles(searchEntries(fresh, 'borrada'))).toEqual(['Entrada borrada']);
  });

  it('el historial no se busca', async () => {
    const fresh = await openFixture(FILE);
    const entry = findEntry(fresh, 'Entrada completa');
    expect(entry.history.length).toBeGreaterThan(0);
    entry.history[0].fields.set('Title', 'textounicohistorial');
    expect(searchEntries(fresh, 'textounicohistorial')).toEqual([]);
  });

  it('no modifica la base', async () => {
    const fresh = await openFixture(FILE);
    const snapshot = () =>
      JSON.stringify({
        tree: getGroupTree(fresh),
        meta: fresh.meta,
        name: fresh.db.meta.name,
        bin: fresh.db.meta.recycleBinUuid?.id,
        hist: findEntry(fresh, 'Entrada completa').history.length,
      });
    const before = snapshot();
    searchEntries(fresh, 'entrada');
    searchEntries(fresh, 'etiqueta1');
    expect(snapshot()).toBe(before);
  });
});
