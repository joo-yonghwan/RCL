/**
 * Transactional invite email sender (Resend API when RESEND_API_KEY is configured,
 * with clean preview/copy fallback when email credentials are not yet configured).
 */

export async function sendCrewInviteEmail({ toEmail, code, inviterName, appUrl, expiresAt }) {
  const subject = `[RCL · RideCrew League] ${inviterName}님이 2027 라이딩 리그에 초대했습니다`;
  const textBody = [
    `안녕하세요! ${inviterName}님이 RCL (RideCrew League 2027) 크루에 초대했습니다.`,
    ``,
    `1. 접속 링크: ${appUrl}`,
    `2. Google 계정(${toEmail})으로 로그인`,
    `3. 아래 1회용 초대 코드 입력:`,
    `   초대 코드: ${code}`,
    `   유효 기간: ${expiresAt} 까지`,
    ``,
    `초대 승인 후 Strava 계정을 연결하면 2027 시즌 크루 비교 대시보드에 바로 합류할 수 있습니다.`,
  ].join('\n');

  const apiKey = process.env.RESEND_API_KEY;
  const fromEmail = process.env.MAIL_FROM || 'RCL Invite <onboarding@resend.dev>';

  if (!apiKey) {
    return {
      delivered: false,
      provider: 'preview',
      reason: 'RESEND_API_KEY 미설정 (초대 코드를 복사해 직접 전달할 수 있습니다)',
      previewText: textBody,
    };
  }

  try {
    const resp = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: fromEmail,
        to: [toEmail],
        subject,
        text: textBody,
      }),
    });
    if (!resp.ok) {
      const errText = await resp.text();
      return {
        delivered: false,
        provider: 'resend',
        reason: `메일 발송 실패 (${resp.status}): ${errText.slice(0, 140)}`,
        previewText: textBody,
      };
    }
    return {
      delivered: true,
      provider: 'resend',
      previewText: textBody,
    };
  } catch (err) {
    return {
      delivered: false,
      provider: 'resend',
      reason: err instanceof Error ? err.message : String(err),
      previewText: textBody,
    };
  }
}
