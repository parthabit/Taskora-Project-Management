import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

const BREVO_EMAIL_API_URL = 'https://api.brevo.com/v3/smtp/email';
const REQUEST_TIMEOUT_MS = 10000;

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

export async function sendPasswordResetEmail({ to, resetUrl }) {
  if (!passwordResetEmailConfigured()) {
    throw new ApiError(503, 'Password reset email is not configured. Please contact support.');
  }

  const safeResetUrl = resetUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
  const textContent = `Use this link within one hour to reset your Taskora password:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`;
  const htmlContent = `<p>Use this link within one hour to reset your Taskora password:</p><p><a href="${safeResetUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`;
  const secrets = [env.brevoApiKey, env.emailFrom, to, resetUrl];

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
        subject: 'Reset your Taskora password',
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
