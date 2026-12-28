import { FileIcon } from './icons';
import { UnlockLayout } from './unlock/UnlockLayout';

type UnlockedPlaceholderProps = { fileName: string; onLock: () => void };

/** Provisional screen after unlocking, until the main screen exists. */
export function UnlockedPlaceholder({ fileName, onLock }: UnlockedPlaceholderProps) {
  return (
    <UnlockLayout
      subtitle={
        <>
          <FileIcon />
          <span>{fileName}</span>
        </>
      }
    >
      <div className="pk-unlock__form">
        <p className="pk-unlock__status">Bóveda desbloqueada</p>
        {/* Sin foco inicial: un Enter mantenido bloquearía al instante. */}
        <div className="pk-unlock__actions">
          <button type="button" className="mz-button mz-button--primary" onClick={onLock}>
            Bloquear
          </button>
        </div>
      </div>
    </UnlockLayout>
  );
}
