import type { ComponentType } from 'react';

type EmptyStateProps = { icon: ComponentType; title: string; text: string };

export function EmptyState({ icon: Icon, title, text }: EmptyStateProps) {
  return (
    <div className="pk-empty">
      <Icon />
      <strong>{title}</strong>
      <p>{text}</p>
    </div>
  );
}
