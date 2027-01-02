import { useMemo, useRef, useState } from 'react';
import { Heart, MessageSquarePlus, ThumbsUp, X } from 'lucide-react';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import type { FeedbackCategory, FeedbackItem, FeedbackStatus, UserRole } from '../types';

const CATEGORY_LABELS: Record<FeedbackCategory, string> = {
  praise: '👏 칭찬하기',
  metric: '새 지표·그래프',
  granfondo: '그란폰도 기능',
  ui: '화면·불편 개선',
  other: '기타 제안',
};

const STATUS_META: Record<FeedbackStatus, { label: string; badge: string }> = {
  received: {
    label: '접수됨',
    badge: 'bg-slate-500/15 text-slate-600 dark:text-slate-300',
  },
  reviewing: {
    label: '검토 중',
    badge: 'bg-amber-500/15 text-amber-600 dark:text-amber-400',
  },
  in_progress: {
    label: '진행 중',
    badge: 'bg-blue-500/15 text-blue-600 dark:text-blue-400',
  },
  completed: {
    label: '반영 완료',
    badge: 'bg-emerald-500/15 text-emerald-600 dark:text-emerald-400',
  },
};

export interface FeedbackBoardProps {
  items: FeedbackItem[];
  currentUid: string;
  currentRole: UserRole;
  onCreate: (payload: { category: FeedbackCategory; title: string; description: string }) => void;
  onToggleUpvote: (id: string) => void;
  onUpdateStatus: (id: string, status: FeedbackStatus, adminNote?: string) => void;
  compact?: boolean;
}

export function FeedbackBoard({
  items,
  currentUid,
  currentRole,
  onCreate,
  onToggleUpvote,
  onUpdateStatus,
  compact = false,
}: FeedbackBoardProps) {
  const [showForm, setShowForm] = useState(false);
  const [category, setCategory] = useState<FeedbackCategory>('praise');
  const [filterType, setFilterType] = useState<'all' | 'praise' | 'improve'>('all');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [sortBy, setSortBy] = useState<'votes' | 'latest'>('votes');
  const [editingNoteId, setEditingNoteId] = useState<string | null>(null);
  const [noteDraft, setNoteDraft] = useState('');

  const sorted = useMemo(() => {
    const filtered = items.filter((it) => {
      if (filterType === 'praise') return it.category === 'praise';
      if (filterType === 'improve') return it.category !== 'praise';
      return true;
    });
    return [...filtered].sort((a, b) => {
      if (sortBy === 'votes') {
        return b.upvoterUids.length - a.upvoterUids.length || b.createdAt.localeCompare(a.createdAt);
      }
      return b.createdAt.localeCompare(a.createdAt);
    });
  }, [items, filterType, sortBy]);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !description.trim()) return;
    onCreate({ category, title: title.trim(), description: description.trim() });
    setTitle('');
    setDescription('');
    setShowForm(false);
  };

  const isPraiseForm = category === 'praise';

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-1.5">
          {(
            [
              { id: 'all', label: '전체' },
              { id: 'praise', label: '👏 칭찬' },
              { id: 'improve', label: '💡 개선' },
            ] as const
          ).map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilterType(f.id)}
              className={`px-2.5 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
                filterType === f.id
                  ? 'bg-[var(--text-primary)] text-[var(--bg-card)]'
                  : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
              }`}
            >
              {f.label}
            </button>
          ))}
          <span className="text-[var(--border-color)] mx-0.5">|</span>
          <button
            type="button"
            onClick={() => setSortBy('votes')}
            className={`px-2 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              sortBy === 'votes'
                ? 'bg-[var(--brand)] text-white'
                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            공감순
          </button>
          <button
            type="button"
            onClick={() => setSortBy('latest')}
            className={`px-2 py-1 rounded-lg text-xs font-semibold cursor-pointer ${
              sortBy === 'latest'
                ? 'bg-[var(--brand)] text-white'
                : 'bg-[var(--bg-subtle)] text-[var(--text-secondary)]'
            }`}
          >
            최신순
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-[var(--brand)] hover:opacity-90 text-white text-xs font-semibold cursor-pointer"
        >
          <MessageSquarePlus className="w-3.5 h-3.5" />
          {showForm ? '작성 닫기' : '개선·칭찬 남기기'}
        </button>
      </div>

      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[var(--brand)]/40 bg-[var(--bg-page)] p-3.5 space-y-2.5"
        >
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(CATEGORY_LABELS) as FeedbackCategory[]).map((k) => (
              <button
                key={k}
                type="button"
                onClick={() => setCategory(k)}
                className={`px-2.5 py-1 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                  category === k
                    ? k === 'praise'
                      ? 'bg-rose-500 text-white'
                      : 'bg-[var(--brand)] text-white'
                    : 'bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-secondary)]'
                }`}
              >
                {CATEGORY_LABELS[k]}
              </button>
            ))}
          </div>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              isPraiseForm
                ? '어떤 점이 마음에 들었나요? 칭찬 한마디를 적어주세요!'
                : '어떤 기능이 추가·개선되면 좋을까요?'
            }
            className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand)]"
          />
          <textarea
            required
            rows={compact ? 2 : 3}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={
              isPraiseForm
                ? 'RCL에서 좋았던 기능이나 개발자·크루에게 전하고 싶은 응원을 자유롭게 남겨주세요.'
                : '사용 중 불편했던 점이나 보고 싶은 지표·그래프를 자유롭게 적어주세요.'
            }
            className="w-full px-3 py-2 text-sm rounded-lg bg-[var(--bg-card)] border border-[var(--border-color)] text-[var(--text-primary)] placeholder:text-[var(--text-muted)] focus:outline-none focus:border-[var(--brand)] resize-none"
          />
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3 py-1.5 rounded-lg text-xs font-medium text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
            >
              취소
            </button>
            <button
              type="submit"
              className={`px-3.5 py-1.5 rounded-lg text-white text-xs font-semibold cursor-pointer ${
                isPraiseForm ? 'bg-rose-500 hover:bg-rose-600' : 'bg-[var(--brand)]'
              }`}
            >
              {isPraiseForm ? '칭찬 등록' : '요청 등록'}
            </button>
          </div>
        </form>
      )}

      {sorted.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[var(--border-color)] p-6 text-center text-xs text-[var(--text-muted)]">
          아직 등록된 글이 없습니다. 첫 번째 개선 아이디어나 칭찬 한마디를 남겨보세요!
        </div>
      ) : (
        <div className="space-y-2.5">
          {sorted.map((item) => {
            const voted = item.upvoterUids.includes(currentUid);
            const isPraise = item.category === 'praise';
            const st = STATUS_META[item.status];
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3.5 space-y-2 ${
                  isPraise
                    ? 'border-rose-500/30 bg-rose-500/5'
                    : 'border-[var(--border-color)] bg-[var(--bg-card)]'
                }`}
              >
                <div className="flex items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5">
                      {isPraise ? (
                        <span className="text-[11px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-600 dark:text-rose-400">
                          👏 칭찬하기
                        </span>
                      ) : (
                        <>
                          <span className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${st.badge}`}>
                            {st.label}
                          </span>
                          <span className="text-[11px] font-medium px-2 py-0.5 rounded-full bg-[var(--bg-subtle)] text-[var(--text-secondary)]">
                            {CATEGORY_LABELS[item.category] ?? '기타 제안'}
                          </span>
                        </>
                      )}
                      <span className="text-[11px] text-[var(--text-muted)]">
                        {item.authorName} · {item.createdAt}
                      </span>
                    </div>
                    <h4 className="text-sm font-bold text-[var(--text-primary)] leading-snug">
                      {item.title}
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => onToggleUpvote(item.id)}
                    className={`flex flex-col items-center justify-center min-w-[46px] px-2 py-1.5 rounded-xl border text-xs font-bold transition-colors cursor-pointer shrink-0 ${
                      voted
                        ? isPraise
                          ? 'border-rose-500 bg-rose-500/15 text-rose-600 dark:text-rose-400'
                          : 'border-[var(--brand)] bg-[var(--brand-soft)] text-[var(--brand)]'
                        : 'border-[var(--border-color)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:border-[var(--brand)]/50'
                    }`}
                  >
                    {isPraise ? (
                      <Heart className={`w-3.5 h-3.5 mb-0.5 ${voted ? 'fill-current' : ''}`} />
                    ) : (
                      <ThumbsUp className="w-3.5 h-3.5 mb-0.5" />
                    )}
                    <span className="num">{item.upvoterUids.length}</span>
                  </button>
                </div>

                <p className="text-xs text-[var(--text-secondary)] leading-relaxed">
                  {item.description}
                </p>

                {item.adminNote && (
                  <div className="rounded-lg bg-[var(--bg-subtle)] px-3 py-2 text-xs text-[var(--text-secondary)]">
                    <span className="font-semibold text-[var(--brand)] mr-1.5">관리자 답변</span>
                    {item.adminNote}
                  </div>
                )}

                {currentRole === 'admin' && (
                  <div className="pt-1.5 border-t border-[var(--border-color)] flex flex-wrap items-center gap-1.5">
                    {!isPraise && (
                      <>
                        <span className="text-[11px] font-semibold text-[var(--text-muted)] mr-1">
                          상태 변경:
                        </span>
                        {(Object.keys(STATUS_META) as FeedbackStatus[]).map((s) => (
                          <button
                            key={s}
                            type="button"
                            onClick={() => onUpdateStatus(item.id, s, item.adminNote)}
                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium cursor-pointer ${
                              item.status === s
                                ? 'bg-[var(--text-primary)] text-[var(--bg-card)]'
                                : 'bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                            }`}
                          >
                            {STATUS_META[s].label}
                          </button>
                        ))}
                      </>
                    )}
                    <button
                      type="button"
                      onClick={() => {
                        if (editingNoteId === item.id) {
                          setEditingNoteId(null);
                        } else {
                          setEditingNoteId(item.id);
                          setNoteDraft(item.adminNote ?? '');
                        }
                      }}
                      className="ml-auto text-[11px] font-medium text-[var(--brand)] hover:underline cursor-pointer"
                    >
                      {editingNoteId === item.id ? '닫기' : '답변 작성'}
                    </button>
                    {editingNoteId === item.id && (
                      <div className="w-full flex gap-1.5 mt-1">
                        <input
                          type="text"
                          value={noteDraft}
                          onChange={(e) => setNoteDraft(e.target.value)}
                          placeholder="관리자 코멘트 입력"
                          className="flex-1 px-2.5 py-1 text-xs rounded-lg bg-[var(--bg-subtle)] border border-[var(--border-color)] text-[var(--text-primary)]"
                        />
                        <button
                          type="button"
                          onClick={() => {
                            onUpdateStatus(item.id, item.status, noteDraft.trim() || undefined);
                            setEditingNoteId(null);
                          }}
                          className="px-2.5 py-1 rounded-lg bg-[var(--brand)] text-white text-xs font-semibold cursor-pointer"
                        >
                          저장
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

interface FeedbackDrawerProps extends FeedbackBoardProps {
  open: boolean;
  onClose: () => void;
}

export function FeedbackDrawer({ open, onClose, ...boardProps }: FeedbackDrawerProps) {
  const overlayRef = useRef<HTMLDivElement | null>(null);
  const scrollBodyRef = useRef<HTMLDivElement | null>(null);

  useBodyScrollLock(open, overlayRef, scrollBodyRef, onClose);

  if (!open) return null;

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-50 flex justify-end bg-black/50 backdrop-blur-[2px] overscroll-contain"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="RCL 개선 요청 & 칭찬하기"
        className="w-full max-w-lg h-full bg-[var(--bg-card)] border-l border-[var(--border-color)] flex flex-col shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between px-4 py-3.5 border-b border-[var(--border-color)]">
          <div>
            <h2 className="text-base font-bold text-[var(--text-primary)]">
              RCL 개선 요청 & 칭찬하기
            </h2>
            <p className="text-xs text-[var(--text-muted)]">
              개선 아이디어나 응원·칭찬 한마디를 남기고 공감으로 함께 소통해요
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="닫기"
            className="p-2 rounded-lg text-[var(--text-muted)] hover:bg-[var(--bg-subtle)] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
        <div ref={scrollBodyRef} className="flex-1 overflow-y-auto overscroll-contain p-4">
          <FeedbackBoard {...boardProps} compact />
        </div>
      </div>
    </div>
  );
}
