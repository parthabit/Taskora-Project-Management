import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function passwordResetEmailConfigured() {
  return Boolean(env.smtp.user.trim() && env.smtp.pass.trim() && env.smtp.from.trim());
}

export async function sendPasswordResetEmail({ to, resetUrl }) {
  if (!passwordResetEmailConfigured()) {
    throw new ApiError(503, 'Password reset email is not configured. Please contact support.');
  }

  const transporter = nodemailer.createTransport({
    host: env.smtp.host,
    port: env.smtp.port,
    secure: env.smtp.port === 465,
    auth: { user: env.smtp.user, pass: env.smtp.pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
  });
  const safeResetUrl = resetUrl.replace(/&/g, '&amp;').replace(/"/g, '&quot;');

  try {
    await transporter.sendMail({
      from: env.smtp.from,
      to,
      subject: 'Reset your Taskora password',
      text: `Use this link within one hour to reset your Taskora password:\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
      html: `<p>Use this link within one hour to reset your Taskora password:</p><p><a href="${safeResetUrl}">Reset your password</a></p><p>If you did not request this, you can ignore this email.</p>`,
    });
  } catch (error) {
    const redact = (value) => {
      if (typeof value === 'number') return value;
      if (typeof value !== 'string') return undefined;

      let safeValue = value;
      for (const secret of [env.smtp.user, env.smtp.pass, env.smtp.from, to, resetUrl]) {
        if (secret) safeValue = safeValue.split(secret).join('[REDACTED]');
      }

      return safeValue
        .replace(/[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}/gi, '[REDACTED_EMAIL]')
        .replace(/\b[a-f\d]{64}\b/gi, '[REDACTED_TOKEN]')
        .slice(0, 1000);
    };

    console.error('Password reset email delivery failed:', {
      message: redact(error?.message),
      code: redact(error?.code),
      response: redact(error?.response),
      responseCode: redact(error?.responseCode),
      command: redact(error?.command),
    });
    throw new ApiError(503, 'We could not send the password reset email. Please try again later.');
  } finally {
    transporter.close();
  }
}
