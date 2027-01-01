import nodemailer from 'nodemailer';

function createGmailTransporter() {
  const gmailUser = String(process.env.GMAIL_USER || '').trim();
  const gmailPass = String(process.env.GMAIL_APP_PASSWORD || '').replace(/[\s-]+/g, '');
  if (!gmailUser || !gmailPass) {
    return { ok: false, gmailUser, transporter: null };
  }
  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: gmailUser,
      pass: gmailPass,
    },
  });
  return { ok: true, gmailUser, transporter };
}

function escapeHtml(val) {
  return String(val ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function formatSmtpError(err) {
  const raw = err instanceof Error ? err.message : String(err);
  if (raw.includes('534-5.7.9') || raw.includes('InvalidSecondFactor')) {
    return 'Gmail 앱 비밀번호(16자리) 설정이 필요합니다. 크루장에게 문의해 주세요.';
  }
  if (raw.includes('535-5.7.8') || raw.includes('BadCredentials')) {
    return 'Gmail SMTP 인증에 실패했습니다. 크루장에게 문의해 주세요.';
  }
  return raw;
}

/**
 * Transactional invite/verification code email sender via Gmail SMTP (App Password).
 * Requires GMAIL_USER and GMAIL_APP_PASSWORD (mounted from Secret Manager).
 */
export async function sendCrewInviteEmail({ toEmail, code, appUrl, expiresMinutes = 30 }) {
  const { ok, gmailUser, transporter } = createGmailTransporter();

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

  const safeCode = escapeHtml(code);
  const safeAppUrl = escapeHtml(appUrl);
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
        <div style="font-family: monospace; font-size: 26px; font-weight: 900; letter-spacing: 0.12em; color: #FC4C02;">${safeCode}</div>
      </div>
      <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
        접속 주소: <a href="${safeAppUrl}" style="color: #FC4C02; font-weight: 700;">${safeAppUrl}</a><br/>
        본인이 요청하지 않은 메일이라면 무시하셔도 됩니다.
      </p>
    </div>
  `;

  if (!ok || !transporter) {
    console.error('sendCrewInviteEmail skipped: GMAIL_USER or GMAIL_APP_PASSWORD missing');
    return {
      delivered: false,
      provider: 'gmail_smtp',
      reason: '메일 발송 설정(GMAIL_USER / GMAIL_APP_PASSWORD)이 아직 서버에 등록되지 않았습니다.',
      previewText: textBody,
    };
  }

  try {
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
    console.error('sendCrewInviteEmail failed:', {
      toEmail,
      code: err?.code,
      responseCode: err?.responseCode,
      message: err instanceof Error ? err.message : String(err),
    });
    return {
      delivered: false,
      provider: 'gmail_smtp',
      reason: formatSmtpError(err),
      previewText: textBody,
    };
  }
}

/**
 * Sends a dedicated notification copy to crew admin(s) (e.g. krcoba@gmail.com)
 * whenever an invite code email is successfully issued to a new applicant.
 */
export async function sendAdminInviteNoticeEmail({
  adminEmails,
  applicantEmail,
  applicantName,
  code,
  appUrl,
  expiresMinutes = 30,
}) {
  const { ok, gmailUser, transporter } = createGmailTransporter();
  if (!ok || !transporter) return { delivered: false, reason: 'mail_not_configured' };

  const recipients = Array.from(
    new Set(
      (Array.isArray(adminEmails) ? adminEmails : [])
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e && e.includes('@'))
    )
  );
  if (recipients.length === 0) return { delivered: false, reason: 'no_admin_recipients' };

  const issuedKst = new Date(Date.now() + 9 * 3600 * 1000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
  const safeName = String(applicantName || applicantEmail.split('@')[0] || '신규 신청자');
  const subject = `[RCL 관리자 알림] 신규 초대 코드 발송 · ${safeName} (${applicantEmail})`;
  const textBody = [
    `RCL 신규 가입자에게 초대 코드가 발송되었습니다.`,
    ``,
    `■ 신청자 이름: ${safeName}`,
    `■ 신청자 이메일: ${applicantEmail}`,
    `■ 발급된 초대 코드: ${code} (유효 ${expiresMinutes}분)`,
    `■ 발송 시각 (KST): ${issuedKst}`,
    `■ 승인 페이지: ${appUrl}/?tab=myride`,
    ``,
    `신청자가 초대 코드를 입력하면 설정 > 크루장 전용 관리 > 가입 승인 대기 목록에 표시됩니다.`,
  ].join('\n');

  const safeNameHtml = escapeHtml(safeName);
  const safeEmailHtml = escapeHtml(applicantEmail);
  const safeCodeHtml = escapeHtml(code);
  const safeAppUrlHtml = escapeHtml(appUrl);
  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; color: #0f172a;">
      <div style="display: inline-block; background: #0f172a; color: #ffffff; font-weight: 800; font-size: 12px; padding: 5px 10px; border-radius: 8px;">RCL 관리자 알림</div>
      <h2 style="margin: 14px 0 8px; font-size: 18px; font-weight: 800;">신규 초대 코드가 발송되었습니다</h2>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; font-size: 13px; line-height: 1.7; margin-bottom: 16px;">
        <div><strong>신청자:</strong> ${safeNameHtml}</div>
        <div><strong>이메일:</strong> ${safeEmailHtml}</div>
        <div><strong>발급 코드:</strong> <span style="font-family: monospace; font-weight: 900; color: #FC4C02;">${safeCodeHtml}</span> (${expiresMinutes}분 유효)</div>
        <div><strong>발송 시각:</strong> ${issuedKst} (KST)</div>
      </div>
      <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
        신청자가 코드를 입력하면 <a href="${safeAppUrlHtml}/?tab=myride" style="color: #FC4C02; font-weight: 700;">RCL 설정 &gt; 크루원 가입 승인</a>에서 바로 승인하실 수 있습니다.
      </p>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `RideCrew League <${gmailUser}>`,
      to: recipients.join(', '),
      subject,
      text: textBody,
      html: htmlBody,
    });
    return { delivered: true, recipients };
  } catch (err) {
    console.error('sendAdminInviteNoticeEmail failed:', {
      recipients,
      message: err instanceof Error ? err.message : String(err),
    });
    return { delivered: false, reason: err instanceof Error ? err.message : String(err) };
  }
}

/**
 * Sends a notification email to crew admin(s) when a user completes invite code
 * verification and enters `pending_approval`.
 */
export async function sendAdminApprovalRequestEmail({
  adminEmails,
  applicantEmail,
  applicantName,
  code,
  appUrl,
}) {
  const { ok, gmailUser, transporter } = createGmailTransporter();
  if (!ok || !transporter) return { delivered: false, reason: 'mail_not_configured' };

  const recipients = Array.from(
    new Set(
      (Array.isArray(adminEmails) ? adminEmails : [])
        .map((e) => String(e || '').trim().toLowerCase())
        .filter((e) => e && e.includes('@'))
    )
  );
  if (recipients.length === 0) return { delivered: false, reason: 'no_admin_recipients' };

  const verifiedKst = new Date(Date.now() + 9 * 3600 * 1000)
    .toISOString()
    .slice(0, 16)
    .replace('T', ' ');
  const safeName = String(applicantName || applicantEmail.split('@')[0] || '신규 신청자');
  const subject = `[RCL 승인 요청] 초대 코드 인증 완료 · ${safeName} (${applicantEmail})`;
  const textBody = [
    `신규 가입 신청자가 초대 코드 인증을 완료했습니다. 승인 대기 목록에서 확인해 주세요.`,
    ``,
    `■ 신청자 이름: ${safeName}`,
    `■ 신청자 이메일: ${applicantEmail}`,
    `■ 인증한 초대 코드: ${code}`,
    `■ 인증 완료 시각 (KST): ${verifiedKst}`,
    `■ 승인 페이지: ${appUrl}/?tab=myride`,
    ``,
    `설정 > 크루장 전용 관리 > 가입 승인 대기 목록에서 승인 또는 보류를 처리하실 수 있습니다.`,
  ].join('\n');

  const safeNameHtml = escapeHtml(safeName);
  const safeEmailHtml = escapeHtml(applicantEmail);
  const safeCodeHtml = escapeHtml(code);
  const safeAppUrlHtml = escapeHtml(appUrl);
  const htmlBody = `
    <div style="font-family: -apple-system, BlinkMacSystemFont, 'Apple SD Gothic Neo', 'Noto Sans KR', sans-serif; max-width: 480px; margin: 0 auto; padding: 24px; background: #ffffff; border: 1px solid #e2e8f0; border-radius: 16px; color: #0f172a;">
      <div style="display: inline-block; background: #FC4C02; color: #ffffff; font-weight: 800; font-size: 12px; padding: 5px 10px; border-radius: 8px;">RCL 승인 요청</div>
      <h2 style="margin: 14px 0 8px; font-size: 18px; font-weight: 800;">초대 코드 인증이 완료되었습니다</h2>
      <div style="background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 12px; padding: 14px; font-size: 13px; line-height: 1.7; margin-bottom: 16px;">
        <div><strong>신청자:</strong> ${safeNameHtml}</div>
        <div><strong>이메일:</strong> ${safeEmailHtml}</div>
        <div><strong>인증 코드:</strong> <span style="font-family: monospace; font-weight: 900; color: #FC4C02;">${safeCodeHtml}</span></div>
        <div><strong>인증 완료 시각:</strong> ${verifiedKst} (KST)</div>
      </div>
      <p style="margin: 0; font-size: 12px; color: #64748b; line-height: 1.5;">
        <a href="${safeAppUrlHtml}/?tab=myride" style="color: #FC4C02; font-weight: 700;">설정 &gt; 크루장 전용 관리 &gt; 가입 승인 대기 목록</a>에서 바로 승인해 주세요.
      </p>
    </div>
  `;

  try {
    await transporter.sendMail({
      from: `RideCrew League <${gmailUser}>`,
      to: recipients.join(', '),
      subject,
      text: textBody,
      html: htmlBody,
    });
    return { delivered: true, recipients };
  } catch (err) {
    console.error('sendAdminApprovalRequestEmail failed:', {
      recipients,
      message: err instanceof Error ? err.message : String(err),
    });
    return { delivered: false, reason: err instanceof Error ? err.message : String(err) };
  }
}
