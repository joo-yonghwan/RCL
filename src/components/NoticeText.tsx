import { MessageSquarePlus } from 'lucide-react';
import { NOTICE_FEEDBACK_ICON_TOKEN } from '../data/notices';

/**
 * Renders a notice paragraph, replacing {FEEDBACK_ICON} tokens with the
 * same icon used in the top header ("RCL 개선 요청 & 칭찬하기").
 */
export function NoticeText({ text }: { text: string }) {
  const parts = text.split(NOTICE_FEEDBACK_ICON_TOKEN);
  return (
    <>
      {parts.map((part, i) => (
        <span key={i}>
          {part}
          {i < parts.length - 1 && (
            <span
              className="inline-flex items-center justify-center align-middle mx-0.5 w-6 h-6 rounded-md border border-[var(--border-color)] bg-[var(--bg-subtle)] text-[var(--brand)]"
              aria-label="RCL 개선 요청 & 칭찬하기 아이콘"
              role="img"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" />
            </span>
          )}
        </span>
      ))}
    </>
  );
}
