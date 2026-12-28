import type { GroupView } from '../../core/types';

export type GroupRow = { group: GroupView; level: number };

/** The tree without the recycle bin, and the bin apart, wherever the file keeps it. */
export function splitRecycleBin(root: GroupView): {
  tree: GroupView;
  recycleBin: GroupView | null;
} {
  let recycleBin: GroupView | null = null;
  const prune = (group: GroupView): GroupView => ({
    ...group,
    children: group.children
      .filter((child) => {
        if (child.isRecycleBin) recycleBin = child;
        return !child.isRecycleBin;
      })
      .map(prune),
  });
  const tree = prune(root);
  return { tree, recycleBin };
}

/** The row of a group and, if expanded, those of its descendants. */
export function branchRows(
  group: GroupView,
  expanded: ReadonlySet<string>,
  level = 0,
): GroupRow[] {
  const below = expanded.has(group.id)
    ? group.children.flatMap((child) => branchRows(child, expanded, level + 1))
    : [];
  return [{ group, level }, ...below];
}

/** The root and its direct children share level 0; the root never collapses. */
export function rootRows(root: GroupView, expanded: ReadonlySet<string>): GroupRow[] {
  return [
    { group: root, level: 0 },
    ...root.children.flatMap((child) => branchRows(child, expanded)),
  ];
}

export function findGroup(root: GroupView, id: string): GroupView | null {
  if (root.id === id) return root;
  for (const child of root.children) {
    const found = findGroup(child, id);
    if (found) return found;
  }
  return null;
}

/** Id → path from the root's child down; the root's own path is its name. */
export function groupPaths(root: GroupView): Map<string, string> {
  const paths = new Map([[root.id, root.name]]);
  const visit = (group: GroupView, path: string): void => {
    paths.set(group.id, path);
    for (const child of group.children) visit(child, `${path} / ${child.name}`);
  };
  for (const child of root.children) visit(child, child.name);
  return paths;
}
