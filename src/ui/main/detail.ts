import type { EntryDetail, FieldValue } from '../../core/types';

/** A field of the detail column: what it shows and what can be done with it. */
export type DetailField = {
  /** Unique within the entry: custom names may repeat, so they go by position. */
  key: string;
  label: string;
  value: FieldValue;
  /** Dots until the eye button is held. */
  hidden: boolean;
  /** Monospace once readable. */
  code: boolean;
  multiline: boolean;
  revealLabel: string;
  /** `null` when the field has no copy button. */
  copy: { label: string; notice: string } | null;
  /** `null` when there is nothing to open in the browser. */
  openable: string | null;
};

// Con un valor protegido basta la longitud: no se descifra.
function isEmpty(value: FieldValue): boolean {
  return value.protected ? value.value.byteLength === 0 : value.text === '';
}

/** The text itself if it is an absolute `http`/`https` URL with a host. */
export function openableUrl(text: string): string | null {
  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return null;
  }
  const web = url.protocol === 'http:' || url.protocol === 'https:';
  return web && url.hostname !== '' ? text : null;
}

function field(
  key: string,
  label: string,
  value: FieldValue,
  revealName: string,
  copy: DetailField['copy'],
  extra: Partial<DetailField> = {},
): DetailField {
  return {
    key,
    label,
    value,
    hidden: value.protected,
    code: false,
    multiline: false,
    revealLabel: `Mantén pulsado para mostrar ${revealName}`,
    copy,
    openable: null,
    ...extra,
  };
}

/** The non-empty fields, in the two blocks of the column. */
export function detailFields(entry: EntryDetail): { main: DetailField[]; custom: DetailField[] } {
  const { title, username, password, url, notes } = entry;
  const main = [
    // Un título sin proteger ya se lee en la cabecera.
    ...(title.protected
      ? [
          field('title', 'Título', title, 'el título', {
            label: 'Copiar título',
            notice: 'Título copiado.',
          }),
        ]
      : []),
    field('username', 'Usuario', username, 'el usuario', {
      label: 'Copiar usuario',
      notice: 'Usuario copiado.',
    }),
    field(
      'password',
      'Contraseña',
      password,
      'la contraseña',
      { label: 'Copiar contraseña', notice: 'Contraseña copiada.' },
      // Oculta siempre, aunque el archivo no la proteja.
      { hidden: true, code: true },
    ),
    field(
      'url',
      'URL',
      url,
      'la URL',
      { label: 'Copiar URL', notice: 'URL copiada.' },
      { openable: url.protected ? null : openableUrl(url.text) },
    ),
    field(
      'notes',
      'Notas',
      notes,
      'las notas',
      notes.protected ? { label: 'Copiar notas', notice: 'Notas copiadas.' } : null,
      { multiline: true },
    ),
  ];
  const custom = entry.customFields.map(({ name, value }, index) =>
    field(
      `custom-${index}`,
      name,
      value,
      name,
      { label: `Copiar ${name}`, notice: `Campo «${name}» copiado.` },
      { code: value.protected },
    ),
  );
  const filled = (fields: DetailField[]) => fields.filter(({ value }) => !isEmpty(value));
  return { main: filled(main), custom: filled(custom) };
}

const MONTHS = ['ene', 'feb', 'mar', 'abr', 'may', 'jun', 'jul', 'ago', 'sep', 'oct', 'nov', 'dic'];

// `Intl` abrevia septiembre como «sept»: los meses van a mano.
export function formatDate(date: Date): string {
  return `${date.getDate()} ${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

/** `new Date(0)` stands for a date the file does not have. */
function isMissing(date: Date): boolean {
  return date.getTime() === 0;
}

/** Text of the expiry warning, or `null` if the entry has not expired. */
export function expiredText(expires: Date | null, now: Date): string | null {
  if (!expires || isMissing(expires) || expires.getTime() > now.getTime()) return null;
  return `Caducó el ${formatDate(expires)}.`;
}

/** The dates at the foot of the column. A past expiry belongs to the warning. */
export function dateTexts(
  { created, modified, expires }: Pick<EntryDetail, 'created' | 'modified' | 'expires'>,
  now: Date,
): string[] {
  const pending = expires && expires.getTime() > now.getTime() ? expires : null;
  const dates: [string, Date | null][] = [
    ['Creada el', created],
    ['Modificada el', modified],
    ['Caduca el', pending],
  ];
  return dates.flatMap(([label, date]) =>
    date && !isMissing(date) ? [`${label} ${formatDate(date)}`] : [],
  );
}
