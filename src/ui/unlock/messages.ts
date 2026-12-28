import type { SessionErrorCode } from '../../state/session';

export type AlertMessage = { title: string; text: string };

/** Shown under the password field instead of as an alert. */
export const WRONG_PASSWORD = 'Contraseña incorrecta. Inténtalo de nuevo.';

export const ALERTS: Record<Exclude<SessionErrorCode, 'INVALID_CREDENTIALS'>, AlertMessage> = {
  'not-found': {
    title: 'No se encuentra la bóveda',
    text: 'Puede que el archivo se haya movido o borrado. Elige dónde está ahora.',
  },
  INVALID_FILE: {
    title: 'El archivo no es una bóveda válida',
    text: 'Puede estar dañado o a medio sincronizar. Prueba de nuevo o elige otro.',
  },
  UNSUPPORTED_FORMAT: {
    title: 'Formato no compatible',
    text: 'Personal Keys abre bóvedas KDBX 3.1 y 4.',
  },
  'permission-denied': {
    title: 'Sin permiso para leer la bóveda',
    text: 'Revisa los permisos del archivo en macOS o elige otro.',
  },
  'read-failed': {
    title: 'No se puede leer la bóveda',
    text: 'Comprueba que el archivo esté disponible en este Mac y prueba de nuevo.',
  },
  'pick-failed': {
    title: 'No se pudo elegir el archivo',
    text: 'Vuelve a intentarlo.',
  },
  'no-vault': {
    title: 'No hay ninguna bóveda elegida',
    text: 'Elige tu archivo de bóveda.',
  },
  UNKNOWN: {
    title: 'No se puede abrir la bóveda',
    text: 'Ha ocurrido un error inesperado. Prueba de nuevo.',
  },
};

/** The session could not start: there is no way to retry from the app. */
export const FAILED_ALERT: AlertMessage = {
  title: 'No se puede abrir la bóveda',
  text: 'El bloqueo automático no está disponible. Cierra Personal Keys y vuelve a abrirla.',
};
