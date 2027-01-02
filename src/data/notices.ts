export interface NoticeEntry {
  id: string;
  date: string; // YYYY-MM-DD
  dateLabel: string;
  title: string;
  paragraphs: string[];
  signature: string;
}

/**
 * RCL Notices (newest first).
 * Adding a new entry at index 0 automatically:
 * 1) Shows the new notice in the layer popup even for users who dismissed previous notices.
 * 2) Expands the newest notice by default in Settings while collapsing older notices.
 */
export const RCL_NOTICES: NoticeEntry[] = [
  {
    id: 'notice-20270101',
    date: '2027-01-01',
    dateLabel: '2027년 1월 1일',
    title: '환영합니다!!',
    paragraphs: [
      'RCL(RideCrew League)는 라이딩하면서 쌓인 데이터를 바탕으로 다양한 인사이트를 보여드리고자 만든 무료 서비스입니다.',
      '이용을 위해서는 스트라바(Strava)에 라이딩 기록이 누적되어 있어야 하며, 계정 연동 및 동기화가 필수입니다.',
      '현재는 스트라바 개발자 API 정원 제한으로 최대 10명까지만 이용하실 수 있으며, 향후 스트라바 개발자 센터 심사를 거쳐 인원을 증설할 예정입니다.',
      '지금 접속하신 분들은 소중한 베타테스터로 초대해 드린 분들입니다. 정식 공개가 가능한 수준으로 다듬어지면 별도의 승인 절차 없이 누구나 이용하실 수 있도록 오픈할 계획입니다.',
      '아직 비공개 베타 서비스인 만큼, 사용하시며 느끼신 점은 「RCL 개선 요청 & 칭찬하기」 게시판에 편하게 의견 부탁드릴게요. 게시판은 설정(⚙️) 화면의 「RCL 개선 요청 & 칭찬하기」에서 바로 이용하실 수 있습니다. (PC에서는 화면 상단 {FEEDBACK_ICON} 아이콘으로도 열 수 있습니다.)',
      '많은 관심과 응원 부탁드립니다. ^^',
      '항상 고맙고 사랑합니다. ㅎㅎ',
    ],
    signature: 'yh.joo',
  },
];

/** Token inside notice paragraphs that renders the header feedback icon inline. */
export const NOTICE_FEEDBACK_ICON_TOKEN = '{FEEDBACK_ICON}';

export const LATEST_NOTICE: NoticeEntry | null = RCL_NOTICES[0] ?? null;

const HIDE_DATE_PREFIX = 'rcl.notice.hideDate.';
const HIDE_FOREVER_PREFIX = 'rcl.notice.hideForever.';

/**
 * Returns local calendar date key (YYYY-MM-DD) in the visitor's timezone,
 * so "오늘 하루 안보기" hides until local midnight (next day 00:00).
 */
export function getLocalDateKey(now: Date = new Date()): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function getNoticeDismissState(
  noticeId: string,
  now: Date = new Date()
): 'visible' | 'today' | 'forever' {
  try {
    if (localStorage.getItem(`${HIDE_FOREVER_PREFIX}${noticeId}`) === '1') {
      return 'forever';
    }
    const hiddenDate = localStorage.getItem(`${HIDE_DATE_PREFIX}${noticeId}`);
    if (hiddenDate && hiddenDate === getLocalDateKey(now)) {
      return 'today';
    }
  } catch {
    // ignore storage failures
  }
  return 'visible';
}

export function shouldShowNoticePopup(noticeId: string, now: Date = new Date()): boolean {
  return getNoticeDismissState(noticeId, now) === 'visible';
}

export function dismissNoticeForToday(noticeId: string, now: Date = new Date()): void {
  try {
    localStorage.setItem(`${HIDE_DATE_PREFIX}${noticeId}`, getLocalDateKey(now));
  } catch {
    // ignore
  }
}

export function dismissNoticeForever(noticeId: string): void {
  try {
    localStorage.setItem(`${HIDE_FOREVER_PREFIX}${noticeId}`, '1');
  } catch {
    // ignore
  }
}

export function resetNoticeDismissal(noticeId: string): void {
  try {
    localStorage.removeItem(`${HIDE_DATE_PREFIX}${noticeId}`);
    localStorage.removeItem(`${HIDE_FOREVER_PREFIX}${noticeId}`);
  } catch {
    // ignore
  }
}
