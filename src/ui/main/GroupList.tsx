import type { CSSProperties } from 'react';
import type { GroupView } from '../../core/types';
import cat from '../assets/cat.png';
import { ChevronDownIcon, ChevronRightIcon, LockIcon } from '../icons';
import { KEEPASS_ICONS } from '../keepassIcons';
import { VaultIcon, type LoadCustomIcon } from '../VaultIcon';
import { branchRows, rootRows, splitRecycleBin, type GroupRow } from './groups';

/** `trash-2`, whatever icon the file gives the recycle bin. */
const RecycleBinIcon = KEEPASS_ICONS[43]!;

type GroupListProps = {
  root: GroupView;
  expanded: ReadonlySet<string>;
  /** `null` while searching: no group is current then. */
  currentId: string | null;
  onPick: (groupId: string) => void;
  onToggle: (groupId: string) => void;
  customIcon: LoadCustomIcon;
};

export function GroupList({
  root,
  expanded,
  currentId,
  onPick,
  onToggle,
  customIcon,
}: GroupListProps) {
  const { tree, recycleBin } = splitRecycleBin(root);

  function row({ group, level }: GroupRow) {
    const current = group.id === currentId;
    const open = expanded.has(group.id);
    // La raíz comparte nivel con sus hijos, que se ven siempre.
    const expandable = group.id !== root.id && group.children.length > 0;
    return (
      <li key={group.id}>
        <div className={current ? 'pk-group is-current' : 'pk-group'}>
          <button
            type="button"
            className="pk-group__pick"
            style={{ '--pk-level': level } as CSSProperties}
            aria-current={current || undefined}
            onClick={() => onPick(group.id)}
          >
            {group.id === root.id ? (
              <LockIcon />
            ) : group.isRecycleBin ? (
              <RecycleBinIcon />
            ) : (
              <VaultIcon icon={group.icon} fallback="folder" customIcon={customIcon} />
            )}
            <span className="pk-ellipsis">{group.name}</span>
            <span className="pk-group__count">{group.entryCount || ''}</span>
          </button>
          {expandable ? (
            <button
              type="button"
              className="mz-icon-button"
              aria-label={`${open ? 'Contraer' : 'Desplegar'} ${group.name}`}
              aria-expanded={open}
              onClick={() => onToggle(group.id)}
            >
              {open ? <ChevronDownIcon /> : <ChevronRightIcon />}
            </button>
          ) : (
            <span className="pk-group__space" />
          )}
        </div>
      </li>
    );
  }

  return (
    <nav className="pk-col pk-col--groups" aria-label="Grupos">
      <ul className="pk-list">
        {rootRows(tree, expanded).map(row)}
        {recycleBin && (
          <li className="pk-list__cut">
            <ul>{branchRows(recycleBin, expanded).map(row)}</ul>
          </li>
        )}
      </ul>
      <div className="pk-brand">
        <img src={cat} width="24" height="24" alt="" />
        <span>mizares</span>
      </div>
    </nav>
  );
}
