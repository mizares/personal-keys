import type { EntryDetail as Entry } from '../../core/types';
import { FolderIcon } from '../icons';
import { KEEPASS_ICONS } from '../keepassIcons';
import type { LoadCustomIcon } from '../VaultIcon';
import { ActionNotice } from './ActionNotice';
import { dateTexts, detailFields, expiredText, type DetailField } from './detail';
import { EntryTile, titleText } from './EntryList';
import { Field } from './Field';
import { useFieldActions } from './useFieldActions';
import { useHoldToReveal } from './useHoldToReveal';

/** `calendar-x`, ya dibujado entre los iconos de KeePass. */
const CalendarXIcon = KEEPASS_ICONS[45]!;

type EntryDetailProps = {
  entry: Entry;
  /** Path of the entry's group. */
  path: string | undefined;
  customIcon: LoadCustomIcon;
  copy: (value: string) => Promise<void>;
  openUrl: (url: string) => Promise<void>;
};

/** Mount it with the entry id as `key`: another entry starts with nothing shown. */
export function EntryDetail({ entry, path, customIcon, copy, openUrl }: EntryDetailProps) {
  const { revealed, holdProps } = useHoldToReveal();
  const { status, trackCopy, trackOpen } = useFieldActions();
  const { main, custom } = detailFields(entry);
  const now = new Date();
  const expired = expiredText(entry.expires, now);
  const dates = dateTexts(entry, now);

  function block(fields: DetailField[]) {
    return (
      <dl className="pk-fields">
        {fields.map((field) => (
          <Field
            key={field.key}
            field={field}
            revealed={revealed === field.key}
            copied={status?.ok === true && status.key === field.key}
            hold={holdProps(field.key)}
            copy={copy}
            onCopy={(result) => trackCopy(field.key, field.copy!.notice, result)}
            openUrl={openUrl}
            onOpen={trackOpen}
          />
        ))}
      </dl>
    );
  }

  return (
    <>
      <div className={status ? 'pk-detail__scroll has-toast' : 'pk-detail__scroll'}>
        <div className="pk-detail__inner">
          <header className="pk-detail__head">
            <EntryTile icon={entry.icon} large customIcon={customIcon} />
            <div>
              <h1>{titleText(entry.title.protected ? null : entry.title.text)}</h1>
              <p className="pk-detail__path">
                <FolderIcon />
                <span className="pk-ellipsis">{path}</span>
              </p>
            </div>
          </header>
          {expired && (
            <div className="mz-alert mz-alert--warning">
              <CalendarXIcon className="mz-alert__icon" />
              <div className="mz-alert__body">
                <p className="mz-alert__title">Entrada caducada</p>
                <p className="mz-alert__text">{expired}</p>
              </div>
            </div>
          )}
          {main.length > 0 && block(main)}
          {custom.length > 0 && (
            <section className="pk-section">
              <h2>Otros campos</h2>
              {block(custom)}
            </section>
          )}
          {entry.tags.length > 0 && (
            <section className="pk-section">
              <h2>Etiquetas</h2>
              <ul className="pk-tags">
                {entry.tags.map((tag, index) => (
                  <li key={index} className="mz-badge">
                    {tag}
                  </li>
                ))}
              </ul>
            </section>
          )}
          {dates.length > 0 && (
            <p className="pk-dates">
              {dates.map((text) => (
                <span key={text}>{text}</span>
              ))}
            </p>
          )}
        </div>
      </div>
      <ActionNotice status={status} />
    </>
  );
}
