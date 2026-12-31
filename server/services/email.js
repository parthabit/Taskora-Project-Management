import { readFile } from 'node:fs/promises';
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

function appUrl(pathname) {
  return new URL(pathname, env.clientUrls[0]).href;
}

function notificationTemplate({ eyebrow, title, greeting, paragraphs, details, ctaLabel, ctaUrl, footerNote }) {
  const logoUrl = escapeHtml(appUrl('/taskora-mark.png'));
  const ctaUrlHtml = escapeHtml(ctaUrl);
  const detailRows = (details || []).map(([label, value]) =>
    `<tr><td style="padding:7px 10px 7px 0;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:13px;white-space:nowrap;vertical-align:top;">${escapeHtml(label)}</td><td style="padding:7px 0;color:#171D43;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:600;line-height:20px;">${escapeHtml(value)}</td></tr>`
  ).join('');
  const paragraphHtml = (paragraphs || []).map((paragraph) =>
    `<p style="margin:0 0 14px;color:#333B52;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:25px;">${escapeHtml(paragraph)}</p>`
  ).join('');
  const textDetails = (details || []).map(([label, value]) => `${label}: ${value}`).join('\n');
  const textParagraphs = (paragraphs || []).join('\n\n');

  const textContent = `Taskora
Plan Smarter. Work Better. Achieve More.

${title}

${greeting}

${textParagraphs}${textDetails ? `\n\n${textDetails}` : ''}

${ctaLabel}: ${ctaUrl}
${footerNote ? `\n${footerNote}` : ''}

Taskora
© 2027 Taskora. All rights reserved.`;

  const htmlContent = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>${escapeHtml(title)}</title></head>
<body style="margin:0;padding:0;background-color:#F3F1FF;">
  <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#F3F1FF" style="width:100%;background-color:#F3F1FF;">
    <tr><td align="center" style="padding:36px 14px;">
      <table role="presentation" width="600" border="0" cellpadding="0" cellspacing="0" bgcolor="#FFFFFF" style="width:100%;max-width:600px;background-color:#FFFFFF;border-radius:18px;overflow:hidden;">
        <tr><td bgcolor="#171D43" style="padding:18px 24px 20px;background-color:#171D43;">
          <table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0"><tr>
            <td align="center">
              <table role="presentation" align="center" border="0" cellpadding="0" cellspacing="0"><tr>
                <td width="40" height="40" valign="middle" style="width:40px;height:40px;padding:0 11px 0 0;"><img src="${logoUrl}" width="40" height="40" alt="Taskora logo" style="display:block;width:40px;height:40px;border:0;"></td>
                <td valign="middle" style="color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:24px;font-weight:bold;">Taskora</td>
              </tr></table>
            </td>
          </tr><tr><td align="center" style="padding-top:8px;color:#D9DCEF;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:19px;">Plan Smarter. Work Better. <span style="color:#B9A8FF;font-weight:bold;">Achieve More.</span></td></tr></table>
        </td></tr>
        <tr><td style="padding:36px 32px 24px;">
          <p style="margin:0 0 10px;color:#7047F5;font-family:Arial,Helvetica,sans-serif;font-size:12px;font-weight:bold;letter-spacing:1.2px;text-transform:uppercase;">${escapeHtml(eyebrow)}</p>
          <h1 style="margin:0 0 24px;color:#171D43;font-family:Arial,Helvetica,sans-serif;font-size:28px;line-height:36px;">${escapeHtml(title)}</h1>
          <p style="margin:0 0 16px;color:#333B52;font-family:Arial,Helvetica,sans-serif;font-size:16px;line-height:25px;">${escapeHtml(greeting)}</p>
          ${paragraphHtml}
          ${detailRows ? `<table role="presentation" width="100%" border="0" cellpadding="0" cellspacing="0" bgcolor="#F3F1FF" style="width:100%;background-color:#F3F1FF;border-left:4px solid #7047F5;border-radius:8px;margin:20px 0 26px;"><tr><td style="padding:12px 16px;"><table role="presentation" border="0" cellpadding="0" cellspacing="0" width="100%">${detailRows}</table></td></tr></table>` : ''}
          <table role="presentation" border="0" cellpadding="0" cellspacing="0" style="margin:0 0 24px;"><tr><td align="center" bgcolor="#7047F5" style="border-radius:9px;background-color:#7047F5;"><a href="${ctaUrlHtml}" style="display:inline-block;padding:14px 24px;border:1px solid #7047F5;border-radius:9px;color:#FFFFFF;font-family:Arial,Helvetica,sans-serif;font-size:15px;font-weight:bold;line-height:20px;text-decoration:none;">${escapeHtml(ctaLabel)}</a></td></tr></table>
          ${footerNote ? `<p style="margin:0;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:13px;line-height:21px;">${escapeHtml(footerNote)}</p>` : ''}
        </td></tr>
        <tr><td align="center" style="padding:20px 24px 28px;border-top:1px solid #ECEEF4;background-color:#FFFFFF;">
          <p style="margin:0 0 5px;color:#171D43;font-family:Arial,Helvetica,sans-serif;font-size:14px;font-weight:bold;">Taskora</p>
          <p style="margin:0 0 10px;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:13px;">Plan Smarter. Work Better. Achieve More.</p>
          <p style="margin:0;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:12px;">&copy; 2027 Taskora. All rights reserved.</p>
        </td></tr>
      </table>
    </td></tr>
  </table>
</body>
</html>`;
  return { textContent, htmlContent };
}

async function sendNotificationEmail({ to, subject, template, attachments = [] }) {
  if (!passwordResetEmailConfigured()) {
    console.error('Taskora email delivery skipped: BREVO_API_KEY or SMTP_FROM is not configured.', {
      brevoApiKeyConfigured: Boolean(env.brevoApiKey),
      senderConfigured: Boolean(env.emailFrom),
    });
    return false;
  }
  const { textContent, htmlContent } = template;
  const secrets = [env.brevoApiKey, env.emailFrom, to];
  try {
    const response = await fetch(BREVO_EMAIL_API_URL, {
      method: 'POST',
      redirect: 'error',
      headers: { accept: 'application/json', 'api-key': env.brevoApiKey, 'content-type': 'application/json' },
      body: JSON.stringify({
        sender: { name: 'Taskora', email: env.emailFrom },
        to: [{ email: to }],
        subject,
        htmlContent,
        textContent,
        ...(attachments.length ? { attachment: attachments } : {}),
      }),
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    });
    if (!response.ok) {
      const errorBody = await response.json().catch(() => ({}));
      console.error('Brevo notification email API returned an error:', {
        status: response.status,
        code: redact(errorBody?.code, secrets),
        message: redact(errorBody?.message, secrets),
      });
      return false;
    }
    return true;
  } catch (error) {
    console.error('Brevo notification email API request failed:', {
      name: redact(error?.name, secrets),
      message: redact(error?.message, secrets),
      code: redact(error?.code, secrets),
      causeCode: redact(error?.cause?.code, secrets),
    });
    return false;
  }
}

export function sendEmailBestEffort(label, promise) {
  void Promise.resolve(promise).catch((error) => {
    console.error(`Taskora ${label} email delivery failed:`, {
      name: redact(error?.name, [env.brevoApiKey, env.emailFrom]),
      message: redact(error?.message, [env.brevoApiKey, env.emailFrom]),
    });
  });
}

export async function sendWelcomeEmail({ to, name }) {
  const safeName = String(name || '').trim();
  const handbook = await readFile(new URL('../assets/Taskora_New_User_Handbook.pdf', import.meta.url));
  return sendNotificationEmail({
    to,
    subject: 'Welcome to Taskora',
    template: notificationTemplate({
      eyebrow: 'Welcome',
      title: 'Your workspace is ready',
      greeting: `Hello${safeName ? ` ${safeName}` : ''},`,
      paragraphs: ['Welcome to Taskora. Plan projects, organize tasks, track bugs and keep your team moving from one calm workspace.'],
      ctaLabel: 'Open Taskora',
      ctaUrl: appUrl('/'),
    }),
    attachments: [{
      name: 'Taskora_New_User_Handbook.pdf',
      content: handbook.toString('base64'),
    }],
  });
}

export async function sendProjectInvitationEmail({ to, inviterName, projectName, role, projectUrl, registerUrl }) {
  const ctaUrl = registerUrl || projectUrl;
  const roleLabel = role ? `${String(role).charAt(0).toUpperCase()}${String(role).slice(1)}` : '';
  return sendNotificationEmail({
    to,
    subject: `Invitation to ${projectName} on Taskora`,
    template: notificationTemplate({
      eyebrow: 'Project invitation',
      title: `Join ${projectName}`,
      greeting: 'Hello,',
      paragraphs: [`You have been invited to join the project: ${projectName}.`, `${inviterName} invited you to collaborate in Taskora.`],
      details: [['Project', projectName], ...(roleLabel ? [['Project role', roleLabel]] : [])],
      ctaLabel: registerUrl ? 'Create Account & Accept' : 'View Project',
      ctaUrl,
      footerNote: 'This invitation expires in 7 days. It can only be accepted by the invited email address.',
    }),
  });
}

export async function sendProjectInvitationAcceptedEmail({ to, inviteeName, inviteeEmail, projectName, projectUrl }) {
  return sendNotificationEmail({
    to,
    subject: `${inviteeName} joined ${projectName} on Taskora`,
    template: notificationTemplate({
      eyebrow: 'Project invitation accepted',
      title: `${inviteeName} joined ${projectName}`,
      greeting: 'Hello,',
      paragraphs: [`${inviteeName} (${inviteeEmail}) accepted your invitation and joined the project.`],
      details: [['Project', projectName], ['New member', inviteeName], ['Email', inviteeEmail]],
      ctaLabel: 'View Project',
      ctaUrl: projectUrl,
    }),
  });
}

export async function sendWorkspaceMemberEmail({ to, inviterName, workspaceName, role, workspaceUrl }) {
  return sendNotificationEmail({
    to,
    subject: `You were added to ${workspaceName} on Taskora`,
    template: notificationTemplate({
      eyebrow: 'Workspace membership',
      title: `Welcome to ${workspaceName}`,
      greeting: 'Hello,',
      paragraphs: [`${inviterName} added you to the "${workspaceName}" workspace in Taskora.`],
      details: [['Workspace role', role === 'admin' ? 'Admin' : 'Member']],
      ctaLabel: 'Open Workspace',
      ctaUrl: workspaceUrl,
      footerNote: 'You can now access the projects and work assigned to you in this workspace.',
    }),
  });
}

export async function sendBugNotificationEmail({ to, bugNumber, bugTitle, bugDescription, projectName, severity, reporterName, bugUrl }) {
  return sendNotificationEmail({
    to,
    subject: `BUG-${bugNumber}: ${bugTitle} — ${projectName}`,
    template: notificationTemplate({
      eyebrow: 'New bug report',
      title: `BUG-${bugNumber} — ${bugTitle}`,
      greeting: 'Hello,',
      paragraphs: [`A new bug was reported in your project: ${projectName}.`, bugDescription || 'Please review the bug details and take the appropriate action.', `Reported by ${reporterName}.`],
      details: [['Project', projectName], ['Bug ID', `BUG-${bugNumber}`], ['Severity', severity || 'Medium'], ['Reporter', reporterName]],
      ctaLabel: 'View Bug',
      ctaUrl: bugUrl,
    }),
  });
}

export async function sendTaskAssignmentEmail({ to, taskTitle, taskDescription, projectName, assignerName, priority, dueDate, taskUrl }) {
  const details = [['Project', projectName], ['Priority', priority || 'Medium']];
  if (dueDate) details.push(['Due date', dueDate]);
  return sendNotificationEmail({
    to,
    subject: `Task assigned: ${taskTitle} — ${projectName}`,
    template: notificationTemplate({
      eyebrow: 'Task assignment',
      title: taskTitle,
      greeting: 'Hello,',
      paragraphs: [`You have been assigned a new task in the project: ${projectName}.`, taskDescription || 'Please review the task details.', `Assigned by ${assignerName}.`],
      details,
      ctaLabel: 'View Task',
      ctaUrl: taskUrl,
    }),
  });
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

© 2027 Taskora. All rights reserved.`;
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
              <p style="margin:0;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:12px;line-height:18px;">&copy; 2027 Taskora. All rights reserved.</p>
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

export async function sendLegacyWelcomeEmail({ to, name = '' }) {
  if (!welcomeEmailConfigured()) {
    throw new ApiError(503, 'Welcome email is not configured.');
  }

  const safeName = typeof name === 'string' ? name.trim().replace(/[\r\n\t]+/g, ' ') : '';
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
          <p style="margin:0;color:#737B90;font-family:Arial,Helvetica,sans-serif;font-size:12px;">&copy; 2027 Taskora. All rights reserved.</p>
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
