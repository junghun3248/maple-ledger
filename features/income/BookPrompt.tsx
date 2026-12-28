import type { LucideIcon } from 'lucide-react';
export function BookPrompt({
  icon: Icon,
  title,
  detail,
  busy,
  error,
  onRetry,
  onOpen,
}: {
  icon: LucideIcon;
  title: string;
  detail: string;
  busy: boolean;
  error?: string;
  onRetry: () => void;
  onOpen: () => void;
}) {
  return (
    <section className="book-prompt">
      <Icon size={36} aria-hidden="true" />
      <h2>{title}</h2>
      <p>{detail}</p>
      {error && <p role="status">{error}</p>}
      {error && (
        <button type="button" disabled={busy} onClick={onRetry}>
          다시 불러오기
        </button>
      )}
      <button className="primary" disabled={busy} onClick={onOpen}>
        기록장 열기
      </button>
    </section>
  );
}
