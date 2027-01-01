import type { ReactNode } from 'react';
import cat from '../assets/cat.png';
import logotype from '../assets/logotype.png';
import './unlock.css';

type UnlockLayoutProps = {
  /** Line under the title. */
  subtitle?: ReactNode;
  children?: ReactNode;
};

/** Brand, content slot and footer. */
export function UnlockLayout({ subtitle, children }: UnlockLayoutProps) {
  return (
    <div className="pk-unlock">
      <main className="pk-unlock__main">
        <div className="pk-unlock__column">
          <div className="pk-unlock__brand">
            <h1 className="pk-unlock__title">
              <img
                className="pk-unlock__logo"
                src={logotype}
                width="200"
                height="193"
                alt="Personal Keys"
              />
            </h1>
            {subtitle && <p className="pk-unlock__vault">{subtitle}</p>}
          </div>
          {children}
        </div>
      </main>
      <footer className="pk-unlock__footer">
        <img src={cat} width="40" height="40" alt="" />
        <span>mizares</span>
      </footer>
    </div>
  );
}
