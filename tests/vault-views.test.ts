import { beforeAll, describe, expect, it } from 'vitest';
import * as kdbxweb from 'kdbxweb';
import { getCustomIcon, getEntry, getGroupTree, listEntries } from '../src/core/vault';
import type { EntryDetail, EntrySummary, GroupView, OpenedVault } from '../src/core/types';
import { findGroupView, openFixture } from './helpers';

const FILE = 'kdbx4-structure.kdbx';

let vault: OpenedVault;
let tree: GroupView;

function summaryByTitle(groupName: string, title: string): EntrySummary {
  const group = findGroupView(tree, groupName);
  const found = listEntries(vault, group.id).find((e) => e.title === title);
  if (!found) throw new Error(`entry not found: ${title}`);
  return found;
}

function detailByTitle(groupName: string, title: string): EntryDetail {
  const detail = getEntry(vault, summaryByTitle(groupName, title).id);
  if (!detail) throw new Error(`detail not found: ${title}`);
  return detail;
}

function protectedText(field: EntryDetail['password']): string {
  if (!field.protected) throw new Error('field is not protected');
  // getText solo en tests: core nunca lo usa
  return field.value.getText();
}

beforeAll(async () => {
  vault = await openFixture(FILE);
  tree = getGroupTree(vault);
});

describe('getGroupTree', () => {
  it('forma, nombres, orden y entryCount', () => {
    expect(tree.name).toBe('Raíz');
    expect(tree.entryCount).toBe(0);
    expect(tree.children.map((g) => g.name)).toEqual(['Grupo A', 'Grupo B', 'Papelera']);
    const [a, b, bin] = tree.children;
    expect(a.entryCount).toBe(1);
    expect(a.children.map((g) => g.name)).toEqual(['Subgrupo A1']);
    expect(a.children[0].entryCount).toBe(1);
    expect(a.children[0].children).toEqual([]);
    expect(b.entryCount).toBe(2);
    expect(bin.entryCount).toBe(1);
  });

  it('marca solo la papelera', () => {
    const flags = tree.children.map((g) => [g.name, g.isRecycleBin]);
    expect(flags).toEqual([
      ['Grupo A', false],
      ['Grupo B', false],
      ['Papelera', true],
    ]);
    expect(tree.isRecycleBin).toBe(false);
  });

  it('iconos de grupo', () => {
    expect(tree.icon).toEqual({ kind: 'standard', index: 48, name: 'Folder' });
    expect(findGroupView(tree, 'Papelera').icon).toEqual({ kind: 'standard', index: 43, name: 'TrashBin' });
  });
});

describe('listEntries', () => {
  it('solo entradas directas, en orden de archivo', () => {
    const a = findGroupView(tree, 'Grupo A');
    expect(listEntries(vault, a.id).map((e) => e.title)).toEqual(['Entrada completa']);
    const b = findGroupView(tree, 'Grupo B');
    expect(listEntries(vault, b.id).map((e) => e.title)).toEqual(['Entrada campos', 'Entrada usuario protegido']);
    expect(listEntries(vault, tree.id)).toEqual([]);
  });

  it('resumen con usuario, URL, groupId e icono', () => {
    const s = summaryByTitle('Grupo A', 'Entrada completa');
    expect(s.username).toBe('usuario-completa');
    expect(s.url).toBe('https://ejemplo.test');
    expect(s.groupId).toBe(findGroupView(tree, 'Grupo A').id);
    expect(s.icon).toEqual({ kind: 'standard', index: 1, name: 'World' });
  });

  it('grupo desconocido → []', () => {
    expect(listEntries(vault, 'no-existe')).toEqual([]);
  });

  it('la papelera lista su entrada', () => {
    expect(listEntries(vault, findGroupView(tree, 'Papelera').id).map((e) => e.title)).toEqual(['Entrada borrada']);
  });
});

describe('getEntry', () => {
  it('mapea campos estándar, etiqueta y fechas', () => {
    const d = detailByTitle('Grupo A', 'Entrada completa');
    expect(d.title).toEqual({ protected: false, text: 'Entrada completa' });
    expect(d.username).toEqual({ protected: false, text: 'usuario-completa' });
    expect(d.url).toEqual({ protected: false, text: 'https://ejemplo.test' });
    expect(d.notes).toEqual({ protected: false, text: 'notas de prueba' });
    expect(d.tags).toEqual(['etiqueta1']);
    expect(d.created.toISOString()).toBe('2026-12-14T13:10:53.000Z');
    expect(d.modified.toISOString()).toBe('2026-12-14T13:16:26.000Z');
    expect(d.expires?.toISOString()).toBe('2026-12-31T13:11:35.000Z');
    expect(d.customFields).toEqual([]);
  });

  it('contraseña protegida', () => {
    const d = detailByTitle('Grupo A', 'Entrada completa');
    expect(d.password.protected).toBe(true);
    expect(protectedText(d.password)).toBe('secreto-completa');
  });

  it('campos personalizados, plano y protegido, en orden', () => {
    const d = detailByTitle('Grupo B', 'Entrada campos');
    expect(d.customFields.map((f) => f.name)).toEqual(['plano', 'secreto']);
    expect(d.customFields[0].value).toEqual({ protected: false, text: 'valor-plano' });
    expect(d.customFields[1].value.protected).toBe(true);
    expect(protectedText(d.customFields[1].value)).toBe('valor-secreto');
  });

  it('campo estándar ausente o vacío → texto vacío; sin expiración → null', () => {
    const d = detailByTitle('Grupo B', 'Entrada campos');
    expect(d.url).toEqual({ protected: false, text: '' });
    expect(d.expires).toBeNull();
  });

  it('id desconocido → null', () => {
    expect(getEntry(vault, 'no-existe')).toBeNull();
  });

  it('el historial no aparece como entradas', () => {
    const all = [tree, ...tree.children, ...tree.children[0].children].flatMap((g) => listEntries(vault, g.id));
    const titles = all.map((e) => e.title);
    expect(titles.filter((t) => t === 'Entrada completa')).toHaveLength(1);
    expect(titles).toHaveLength(5);
  });
});

describe('usuario protegido (en memoria)', () => {
  it('→ null en el resumen y protected en el detalle', async () => {
    const separate = await openFixture(FILE); // instancia propia: nunca se guarda
    const group = findGroupView(getGroupTree(separate), 'Grupo B');
    const summary = listEntries(separate, group.id).find((e) => e.title === 'Entrada usuario protegido')!;
    const entry = separate.db.getDefaultGroup().groups[1].entries[1];
    entry.fields.set('UserName', kdbxweb.ProtectedValue.fromString('usuario-oculto'));

    const after = listEntries(separate, group.id).find((e) => e.id === summary.id)!;
    expect(after.username).toBeNull();
    const detail = getEntry(separate, summary.id)!;
    expect(detail.username.protected).toBe(true);
    expect(protectedText(detail.username)).toBe('usuario-oculto');
  });
});

describe('iconos', () => {
  it('estándar con nombre', () => {
    expect(summaryByTitle('Grupo A', 'Entrada completa').icon).toMatchObject({ kind: 'standard', index: 1 });
  });

  it('personalizado y getCustomIcon', () => {
    const s = summaryByTitle('Subgrupo A1', 'Entrada icono propio');
    expect(s.icon.kind).toBe('custom');
    if (s.icon.kind !== 'custom') return;
    const bytes = getCustomIcon(vault, s.icon.id);
    expect(bytes).toBeInstanceOf(Uint8Array);
    expect(bytes!.byteLength).toBeGreaterThan(0);
    expect(getCustomIcon(vault, 'no-existe')).toBeNull();
  });
});

describe('seguridad y solo lectura', () => {
  it('JSON.stringify de las vistas no contiene valores protegidos', () => {
    const views: unknown[] = [tree];
    const collect = (g: GroupView) => {
      for (const summary of listEntries(vault, g.id)) {
        views.push(summary, getEntry(vault, summary.id));
      }
      g.children.forEach(collect);
    };
    collect(tree);
    const dump = JSON.stringify(views);
    for (const secret of ['secreto-completa', 'valor-secreto']) {
      expect(dump).not.toContain(secret);
    }
  });

  it('la base no cambia tras las llamadas', async () => {
    const fresh = await openFixture(FILE);
    const before = JSON.stringify({
      meta: fresh.db.meta.name,
      bin: fresh.db.meta.recycleBinUuid?.id,
      icons: fresh.db.meta.customIcons.size,
      groups: fresh.db.getDefaultGroup().groups.map((g) => [g.name, g.entries.length]),
      hist: fresh.db.getDefaultGroup().groups[0].entries[0].history.length,
    });
    const t = getGroupTree(fresh);
    for (const g of t.children) {
      for (const e of listEntries(fresh, g.id)) getEntry(fresh, e.id);
    }
    const after = JSON.stringify({
      meta: fresh.db.meta.name,
      bin: fresh.db.meta.recycleBinUuid?.id,
      icons: fresh.db.meta.customIcons.size,
      groups: fresh.db.getDefaultGroup().groups.map((g) => [g.name, g.entries.length]),
      hist: fresh.db.getDefaultGroup().groups[0].entries[0].history.length,
    });
    expect(after).toBe(before);
  });
});
