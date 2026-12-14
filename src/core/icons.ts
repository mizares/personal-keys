import type { IconRef } from './types';

// Nombres de KeePass PwIcon (0–68). No se usa kdbxweb.Consts.Icons: duplica 39 y deja 38 vacío.
const NAMES = [
  'Key', 'World', 'Warning', 'NetworkServer', 'MarkedDirectory', 'UserCommunication',
  'Parts', 'Notepad', 'WorldSocket', 'Identity', 'PaperReady', 'Digicam',
  'IRCommunication', 'MultiKeys', 'Energy', 'Scanner', 'WorldStar', 'CDRom',
  'Monitor', 'EMail', 'Configuration', 'ClipboardReady', 'PaperNew', 'Screen',
  'EnergyCareful', 'EMailBox', 'Disk', 'Drive', 'PaperQ', 'TerminalEncrypted',
  'Console', 'Printer', 'ProgramIcons', 'Run', 'Settings', 'WorldComputer',
  'Archive', 'Homebanking', 'DriveWindows', 'Clock', 'EMailSearch', 'PaperFlag',
  'Memory', 'TrashBin', 'Note', 'Expired', 'Info', 'Package', 'Folder',
  'FolderOpen', 'FolderPackage', 'LockOpen', 'PaperLocked', 'Checked', 'Pen',
  'Thumbnail', 'Book', 'List', 'UserKey', 'Tool', 'Home', 'Star', 'Tux',
  'Feather', 'Apple', 'Wiki', 'Money', 'Certificate', 'BlackBerry',
] as const;

export const STANDARD_ICON_COUNT = NAMES.length; // 69

export function standardIcon(index: number): IconRef {
  const valid = Number.isInteger(index) && index >= 0 && index < NAMES.length;
  const i = valid ? index : 0;
  return { kind: 'standard', index: i, name: NAMES[i] };
}
