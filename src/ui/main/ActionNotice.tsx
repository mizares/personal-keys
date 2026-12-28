import { CircleAlertIcon, CircleCheckIcon } from '../icons';
import type { ActionStatus } from './useFieldActions';

/** Both live regions stay mounted so that their changes are announced. */
export function ActionNotice({ status }: { status: ActionStatus | null }) {
  return (
    <div className="pk-toast">
      <div role="status">
        {status?.ok === true && (
          <div className="mz-alert mz-alert--success">
            <CircleCheckIcon className="mz-alert__icon" />
            <div className="mz-alert__body">
              <p className="mz-alert__text">
                {status.message} Se borrará del portapapeles en 20 segundos.
              </p>
            </div>
          </div>
        )}
      </div>
      <div role="alert">
        {status?.ok === false && (
          <div className="mz-alert mz-alert--error">
            <CircleAlertIcon className="mz-alert__icon" />
            <div className="mz-alert__body">
              <p className="mz-alert__title">{status.title}</p>
              <p className="mz-alert__text">Vuelve a intentarlo.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
