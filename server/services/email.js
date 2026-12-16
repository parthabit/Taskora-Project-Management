import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const BREVO_EMAIL_API_URL = 'https://api.brevo.com/v3/smtp/email';
const REQUEST_TIMEOUT_MS = 10000;
const escapeHtml = (value) =>
  String(value).replace(/[&<>"']/g, (character) => ({
    '&': '&amp;',
    '<': '&lt;',
    '>': '&gt;',
    '"': '&quot;',
    "'": '&#39;',
  })[character]);

const redact = (value, secrets) => {
  if (typeof value === 'number') return value;
  if (typeof value !== 'string') return undefined;

  let safeValue = value;
  for (const secret of secrets) {
    if (secret) safeValue = safeValue.split(secret).join('[REDACTED]');
  }

  return safeValue
    .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
    .replace(/\b[a-f\d]{64}\b/gi, '[REDACTED_TOKEN]')
    .replace(/https?:\/\/\S+/gi, '[REDACTED_URL]')
    .slice(0, 1000);
};

export function passwordResetEmailConfigured() {
  return Boolean(env.brevoApiKey && env.emailFrom);
}

export async function sendPasswordResetEmail({ to, resetUrl, name = '' }) {
  if (!passwordResetEmailConfigured()) {
    throw new ApiError(503, 'Password reset email is not configured. Please contact support.');
  }

  const safeName = typeof name === 'string' ? name.trim().replace(/[\r\n\t]+/g, ' ') : '';
  const greeting = safeName ? `Hello ${safeName},` : 'Hello';
  const resetUrlHtml = escapeHtml(resetUrl);
  const logoUrlHtml = escapeHtml(new URL('/taskora-mark.png', env.clientUrls[0]).href);
  const securityLines = [
    'Your password reset link expires in 1 hour.',
    'The link is single-use.',
    'If you did not request this password reset, you can safely ignore this email.',
    'Your existing password will remain unchanged unless a successful reset is completed.',
  ];
  const securityHtml = securityLines
    .map((line) => `<tr><td valign="top" style="padding:0 10px 9px 0;color:#7047F5;font-size:16px;line-height:22px;">&#8226;</td><td style="padding:0 0 9px;color:#333B52;font-family:Arial,Helvetica,sans-serif;font-size:14px;line-height:22px;">${escapeHtml(line)}</td></tr>`)
    .join('');
  const securityText = securityLines.map((line) => `- ${line}`).join('\n');
  const textContent = `Taskora
Plan Smarter.
Work Better.
Achieve More.

Reset Your Password

${greeting}

We received a request to reset the password associated with your Taskora account.

No worries! You can securely create a new password using the button below.

Reset My Password: ${resetUrl}

SECURITY NOTICE
${securityText}

If the button does not work, open this reset link:
${resetUrl}

Taskora
Plan Smarter. Work Better. Achieve More.

© 2026 Taskora. All rights reserved.`;
  const htmlContent = `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Reset Your Taskora Password</title>
</head>
<body style="margin:0;padding:0;background-color:#F3F1FF;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Securely reset your Taskora password.</div>
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#F3F1FF" style="width:100%;background-color:#F3F1FF;">
    <tr>
      <td align="center" style="padding:36px 14px;">
        <table role="presentation" width="600" border="0" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="width:100%;max-width:600px;background-color:#FFFFFF;border-radius:18px;overflow:hidden;">
          <tr>
            <td bgcolor="#171D43" style="padding:18px 24px 20px;background-color:#171D43;">
              <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" style="width:100%;">
                <tr>
                  <td align="center">
                    <table role="presentation" align="center" border="0" cellpadding="0" cellspacing="0">
                      <tr>
                        <td width="40" height="40" valign="middle" style="width:40px;height:40px;padding:0 11px 0 0;">
                          <img src="${logoUrlHtml}" width="40" height="40" alt="Taskora logo" style="display:block;width:40px;height:40px;border:0;outline:none;text-decoration:none;">
                        </td>
                        <td valign="middle" style="color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:bold;letter-spacing:-0.4px;">Taskora</td>
                      </tr>
                    </table>
                  </td>
                </tr>
                <tr>
                  <td align="center" style="padding-top:8px;color:#D9DCEF;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;">
                    Plan Smarter. Work Better. <span style="color:#B9A8FF;font-weight:bold;">Achieve More.</span>
                  </td>
                </tr>
              </table>
            </td>
          </tr>
          <tr>
            <td style="padding:36px 32px 24px;">
              <p style="margin:0 0 10px;color:#7047F5;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase;">Account security</p>
              <h1 style="margin:0 0 24px;color:#171D43;font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:36px;font-weight:700;">Reset Your Password</h1>
              <p style="margin:0 0 16px;color:#333B52;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;">${escapeHtml(greeting)}</p>
              <p style="margin:0 0 14px;color:#333B52;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:25px;">We received a request to reset the password associated with your Taskora account.</p>
              <p style="margin:0 0 26px;color:#333B52;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:25px;">No worries! You can securely create a new password using the button below.</p>
              <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:0 0 28px;">
                <tr>
                  <td align="center" bgcolor="#7047F5" style="border-radius:9px;background-color:#7047F5;">
                    <a href="${resetUrlHtml}" style="display:inline-block;padding:14px 24px;border:1px solid #7047F5;border-radius:9px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;line-height:20px;text-align:center;text-decoration:none;">Reset My Password</a>
                  </td>
                </tr>
              </table>
              <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#F3F1FF" style="width:100%;background-color:#F3F1FF;border-left:4px solid #7047F5;border-radius:8px;">
                <tr>
                  <td style="padding:18px 18px 12px;">
                    <p style="margin:0 0 12px;color:#171D43;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;line-height:20px;">Security notice</p>
                    <table role="presentation" border="0" cellpadding="0" cellspacing="0">${securityHtml}</table>
                  </td>
                </tr>
              </table>
              <p style="margin:24px 0 8px;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:21px;">If the button does not work, use this link:</p>
              <p style="margin:0;overflow-wrap:anywhere;word-break:break-all;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:21px;"><a href="${resetUrlHtml}" style="color:#7047F5;text-decoration:underline;overflow-wrap:anywhere;word-break:break-all;">${resetUrlHtml}</a></p>
            </td>
          </tr>
          <tr>
            <td align="center" bgcolor="#FFFFFF" style="padding:20px 24px 28px;border-top:1px solid #ECEEF4;background-color:#FFFFFF;">
              <p style="margin:0 0 5px;color:#171D43;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;line-height:21px;">Taskora</p>
              <p style="margin:0 0 10px;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:20px;">Plan Smarter. Work Better. Achieve More.</p>
              <p style="margin:0;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;">&copy; 2026 Taskora. All rights reserved.</p>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
  const secrets = [env.brevoApiKey, env.emailFrom, to, name, resetUrl];

  try {
    const response = await fetch(BREVO_EMAIL_API_URL, {
      method: 'POST',
      redirect: 'error',
      headers: {
        accept: 'application/json',
        'api-key': env.brevoApiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Taskora', email: env.emailFrom },
        to: [{ email: to }],
        subject: 'Reset Your Taskora Password',
        htmlContent,
        textContent,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      console.error('Brevo transactional email API returned an error:', {
        status: response.status,
        code: redact(errorBody?.code, secrets),
        message: redact(errorBody?.message, secrets),
      });
      throw new ApiError(503, 'We could not send the password reset email. Please try again later.');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;

    console.error('Brevo transactional email API request failed:', {
      name: redact(error?.name, secrets),
      message: redact(error?.message, secrets),
      code: redact(error?.code, secrets),
      causeCode: redact(error?.cause?.code, secrets),
    });
    throw new ApiError(503, 'We could not send the password reset email. Please try again later.');
  }
}


export function welcomeEmailConfigured() {
  return Boolean(env.brevoApiKey && env.emailFrom);
}

export async function sendWelcomeEmail({ to, name = '' }) {
  if (!welcomeEmailConfigured()) {
    throw new ApiError(503, 'Welcome email is not configured.');
  }

  const safeName = typeof name === 'string' ? name.trim().replace(/[\\r\\n\\t]+/g, ' ') : '';
  const greeting = safeName ? `Hello ${safeName},` : 'Hello';
  const logoUrlHtml = escapeHtml(new URL('/taskora-mark.png', env.clientUrls[0]).href);
  const htmlContent = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Welcome to Taskora</title></head>
<body style="margin:0;padding:0;background-color:#F3F1FF;">
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;">Your workspace is ready. Welcome to Taskora!</div>
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#F3F1FF" style="width:100%;background-color:#F3F1FF;">
    <tr><td align="center" style="padding:36px 14px;">
      <table role="presentation" width="600" border="0" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="width:100%;max-width:600px;background-color:#FFFFFF;border-radius:18px;overflow:hidden;">
        <tr><td bgcolor="#171D43" style="padding:18px 24px 20px;background-color:#171D43;">
          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0">
            <tr><td align="center"><table role="presentation" align="center" border="0" cellpadding="0" cellspacing="0"><tr>
              <td width="40" height="40" valign="middle" style="width:40px;height:40px;padding:0 11px 0 0;"><img src="${logoUrlHtml}" width="40" height="40" alt="Taskora logo" style="display:block;width:40px;height:40px;border:0;"></td>
              <td valign="middle" style="color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:bold;">Taskora</td>
            </tr></table></td></tr>
            <tr><td align="center" style="padding-top:8px;color:#D9DCEF;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;">Plan Smarter. Work Better. <span style="color:#B9A8FF;font-weight:bold;">Achieve More.</span></td></tr>
          </table>
        </td></tr>
        <tr><td style="padding:36px 32px 32px;">
          <p style="margin:0 0 10px;color:#7047F5;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase;">Welcome aboard</p>
          <h1 style="margin:0 0 22px;color:#171D43;font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:36px;">Welcome to Taskora!</h1>
          <p style="margin:0 0 16px;color:#333B52;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;">${escapeHtml(greeting)}</p>
          <p style="margin:0 0 16px;color:#333B52;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:25px;">Your account has been created successfully, and your personal workspace is ready.</p>
          <p style="margin:0 0 26px;color:#333B52;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:25px;">You can now organize projects, manage tasks, and keep your work moving in one place.</p>
          <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr><td align="center" bgcolor="#7047F5" style="border-radius:9px;background-color:#7047F5;">
            <a href="${escapeHtml(env.clientUrls[0])}" style="display:inline-block;padding:14px 24px;border:1px solid #7047F5;border-radius:9px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;line-height:20px;text-decoration:none;">Open Taskora</a>
          </td></tr></table>
          <p style="margin:0;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:21px;">Thanks for choosing Taskora. We’re glad to have you here!</p>
        </td></tr>
        <tr><td align="center" bgcolor="#FFFFFF" style="padding:20px 24px 28px;border-top:1px solid #ECEEF4;">
          <p style="margin:0 0 5px;color:#171D43;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;">Taskora</p>
          <p style="margin:0 0 10px;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:13px;">Plan Smarter. Work Better. Achieve More.</p>
          <p style="margin:0;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:12px;">&copy; 2026 Taskora. All rights reserved.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body></html>`;
  const textContent = `Taskora
Plan Smarter. Work Better. Achieve More.

Welcome to Taskora!

${greeting}

Your account has been created successfully, and your personal workspace is ready.
You can now organize projects, manage tasks, and keep your work moving in one place.

Open Taskora: ${env.clientUrls[0]}

Thanks for choosing Taskora. We’re glad to have you here!`;

  const secrets = [env.brevoApiKey, env.emailFrom, to, name];
  try {
    const response = await fetch(BREVO_EMAIL_API_URL, {
      method: 'POST',
      redirect: 'error',
      headers: {
        accept: 'application/json',
        'api-key': env.brevoApiKey,
        'content-type': 'application/json',
      },
      body: JSON.stringify({
        sender: { name: 'Taskora', email: env.emailFrom },
        to: [{ email: to }],
        subject: 'Welcome to Taskora!',
        htmlContent,
        textContent,
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });

    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      console.error('Brevo welcome email API returned an error:', {
        status: response.status,
        code: redact(errorBody?.code, secrets),
        message: redact(errorBody?.message, secrets),
      });
      throw new ApiError(503, 'We could not send the welcome email.');
    }
  } catch (error) {
    if (error instanceof ApiError) throw error;
    console.error('Brevo welcome email API request failed:', {
      name: redact(error?.name, secrets),
      message: redact(error?.message, secrets),
      code: redact(error?.code, secrets),
      causeCode: redact(error?.cause?.code, secrets),
    });
    throw new ApiError(503, 'We could not send the welcome email.');
  }
}
