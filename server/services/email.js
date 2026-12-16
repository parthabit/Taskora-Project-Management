import nodemailer from 'nodemailer';
import { env } from '../config/env.js';
import { ApiError } from '../utils/ApiError.js';

export function passwordResetEmailConfigured() {
  return Boolean(env.smtp.user && env.smtp.pass && env.smtp.from);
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
  } catch {
    throw new ApiError(503, 'We could not send the password reset email. Please try again later.');
  } finally {
    transporter.close();
  }
}
