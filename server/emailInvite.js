import nodemailer from 'nodemailer';

/**
 * Transactional invite/verification code email sender via Gmail SMTP (App Password).
 * Requires GMAIL_USER and GMAIL_APP_PASSWORD (mounted from Secret Manager).
 */
export async function sendCrewInviteEmail({ toEmail, code, appUrl, expiresMinutes = 30 }) {
  const gmailUser = String(process.env.GMAIL_USER || '').trim();
  const gmailPass = String(process.env.GMAIL_APP_PASSWORD || '').replace(/\s+/g, '');

  const subject = `[RCL · RideCrew League] 초대 코드 안내 (${code})`;
  const textBody = [
    `안녕하세요! RideCrew League (RCL) 가입 초대 코드입니다.`,
    ``,
    `■ 1회용 초대 코드: ${code}`,
    `■ 유효 시간: 발급 후 ${expiresMinutes}분`,
    `■ 접속 링크: ${appUrl}`,
    ``,
    `[가입 절차]`,
    `1. RCL 화면에 위 초대 코드를 입력하고 가입 신청을 제출해 주세요.`,
    `2. 크루장 승인 완료 후 바로 대시보드와 Strava 연동을 이용하실 수 있습니다.`,
  ].join('\n');

  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; color: #0f172a;">
      <div style="display: inline-block; background: #FC4C02; color: #ffffff; font-weight: 900; font-size: 14px; padding: 6px 12px; border-radius: 8px; letter-spacing: 0.05em;">RCL</div>
      <h2 style="margin: 14px 0 8px; font-size: 20px; font-weight: 800;">RideCrew League 초대 코드</h2>
      <p style="margin: 0 0 18px; font-size: 14px; color: #475569; line-height: 1.6;">
        아래 1회용 초대 코드를 RCL 가입 화면에 입력해 주세요.<br/>
        코드 확인 후 <strong>크루장의 승인</strong>이 완료되면 바로 입장하실 수 있습니다.
      </p>
      <div style="background: #fff7ed; border: 1px solid #fdba74; border-radius: 12px; padding: 16px; text-align: center; margin-bottom: 18px;">
        <div style="font-size: 11px; color: #9a3412; font-weight: 700; margin-bottom: 4px;">1회용 초대 코드 (${expiresMinutes}분 유효)</div>
        <div style="font-family: monospace; font-size: 26px; font-weight: 900; letter-spacing: 0.12em; color: #FC4C02;">${code}</div>
      </div>
      <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
        접속 주소: <a href="${appUrl}" style="color: #FC4C02; font-weight: 700;">${appUrl}</a><br/>
        본인이 요청하지 않은 메일이라면 무시하셔도 됩니다.
      </p>
    </div>
  `;

  if (!gmailUser || !gmailPass) {
    return {
      delivered: false,
      provider: 'gmail_smtp',
      reason: '메일 발송 설정(GMAIL_USER / GMAIL_APP_PASSWORD)이 아직 서버에 등록되지 않았습니다.',
      previewText: textBody,
    };
  }

  try {
    const transporter = nodemailer.createTransport({
      service: 'gmail',
      auth: {
        user: gmailUser,
        pass: gmailPass,
      },
    });
    await transporter.sendMail({
      from: `RideCrew League <${gmailUser}>`,
      to: toEmail,
      subject,
      text: textBody,
      html: htmlBody,
    });
    return {
      delivered: true,
      provider: 'gmail_smtp',
      previewText: textBody,
    };
  } catch (err) {
    return {
      delivered: false,
      provider: 'gmail_smtp',
      reason: err instanceof Error ? err.message : String(err),
      previewText: textBody,
    };
  }
}
