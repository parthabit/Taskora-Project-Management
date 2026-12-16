import bcrypt from 'bcryptjs';
import crypto from 'node:crypto';
import User from '../models/User.js';
import Workspace from '../models/Workspace.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { pickAvatarColor } from '../utils/helpers.js';
import { issueSession, clearAuthCookie } from '../services/token.js';
import { logActivity } from '../services/activity.js';
import { env } from '../config/env.js';
import { passwordResetEmailConfigured, sendPasswordResetEmail, sendWelcomeEmail } from '../services/email.js';

const BCRYPT_COST = 12;
// Used to keep login timing similar whether or not the email exists.
const DUMMY_HASH = bcrypt.hashSync('taskora-dummy-password', BCRYPT_COST);

export const register = asyncHandler(async (req, res) => {
  const { name, email, password } = req.valid.body;

  if (await User.exists({ email })) {
    throw new ApiError(409, 'An account with this email already exists.', { email: 'This email is already registered.' });
  }

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  let user;
  try {
    user = await User.create({ name, email, passwordHash, avatarColor: pickAvatarColor() });
  } catch (err) {
    if (err.code === 11000) {
      throw new ApiError(409, 'An account with this email already exists.', { email: 'This email is already registered.' });
    }
    throw err;
  }

  // Every new account starts with a personal workspace.
  const workspace = await Workspace.create({
    name: `${name.split(' ')[0]}'s Workspace`,
    owner: user._id,
    members: [{ user: user._id, role: 'owner' }],
  });
  await logActivity({ workspace: workspace._id, user: user._id, action: 'created the workspace', entityType: 'workspace' });

  // Welcome email is best-effort: an email provider outage must not undo registration.
  try {
    await sendWelcomeEmail({ to: user.email, name: user.name });
  } catch {
    console.warn('Welcome email could not be sent for a newly registered account.');
  }

  const csrfToken = issueSession(res, user._id);
  res.status(201).json({ success: true, data: { user, csrfToken } });
});

export const login = asyncHandler(async (req, res) => {
  const { email, password } = req.valid.body;
  const user = await User.findOne({ email }).select('+passwordHash +tokenVersion');
  const ok = await bcrypt.compare(password, user ? user.passwordHash : DUMMY_HASH);
  if (!user || !ok) throw new ApiError(401, 'Incorrect email or password.');

  const csrfToken = issueSession(res, user._id, user.tokenVersion);
  res.json({ success: true, data: { user, csrfToken } });
});

export const forgotPassword = asyncHandler(async (req, res) => {
  if (!passwordResetEmailConfigured()) {
    throw new ApiError(503, 'Password reset email is not configured. Please contact support.');
  }

  const { email } = req.valid.body;
  const user = await User.findOne({ email }).select('+passwordResetTokenHash +passwordResetExpires');
  if (user) {
    const token = crypto.randomBytes(32).toString('hex');
    user.passwordResetTokenHash = crypto.createHash('sha256').update(token).digest('hex');
    user.passwordResetExpires = new Date(Date.now() + 60 * 60 * 1000);
    await user.save();

    const resetUrl = new URL('/reset-password', env.clientUrls[0]);
    resetUrl.searchParams.set('token', token);
    try {
      await sendPasswordResetEmail({ to: user.email, resetUrl: resetUrl.href });
    } catch (err) {
      user.passwordResetTokenHash = undefined;
      user.passwordResetExpires = undefined;
      await user.save();
      throw err;
    }
  }

  res.json({ success: true, data: { message: 'If an account exists for that email, a password reset link has been sent.' } });
});

export const resetPassword = asyncHandler(async (req, res) => {
  const { token, password } = req.valid.body;
  const tokenHash = crypto.createHash('sha256').update(token).digest('hex');
  const resetFilter = {
    passwordResetTokenHash: tokenHash,
    passwordResetExpires: { $gt: new Date() },
  };
  const user = await User.findOne(resetFilter).select('_id');

  if (!user) throw new ApiError(400, 'This reset link is invalid or has expired.');

  const passwordHash = await bcrypt.hash(password, BCRYPT_COST);
  const updated = await User.findOneAndUpdate(
    { ...resetFilter, passwordResetExpires: { $gt: new Date() } },
    {
      $set: { passwordHash },
      $unset: { passwordResetTokenHash: '', passwordResetExpires: '' },
      $inc: { tokenVersion: 1 },
    }
  );
  if (!updated) throw new ApiError(400, 'This reset link is invalid or has expired.');

  res.json({ success: true, data: { message: 'Password reset successfully. Please sign in with your new password.' } });
});

export const logout = asyncHandler(async (_req, res) => {
  clearAuthCookie(res);
  res.json({ success: true, data: { message: 'Signed out.' } });
});

export const me = asyncHandler(async (req, res) => {
  res.json({ success: true, data: { user: req.user, csrfToken: req.csrfToken } });
});

export const updateProfile = asyncHandler(async (req, res) => {
  const { name, profile, preferences } = req.valid.body;
  const user = req.user;
  if (name !== undefined) user.name = name;
  if (profile) for (const [k, v] of Object.entries(profile)) user.profile[k] = v;
  if (preferences) {
    if (preferences.theme) user.preferences.theme = preferences.theme;
    if (preferences.notifications) {
      for (const [k, v] of Object.entries(preferences.notifications)) user.preferences.notifications[k] = v;
    }
  }
  await user.save();
  res.json({ success: true, data: { user } });
});

export const changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.valid.body;
  const user = await User.findById(req.user._id).select('+passwordHash +tokenVersion');

  if (!(await bcrypt.compare(currentPassword, user.passwordHash))) {
    throw new ApiError(400, 'Your current password is incorrect.', { currentPassword: 'Your current password is incorrect.' });
  }
  if (currentPassword === newPassword) {
    throw new ApiError(400, 'Choose a password you have not used just now.', { newPassword: 'The new password must be different.' });
  }

  user.passwordHash = await bcrypt.hash(newPassword, BCRYPT_COST);
  // Bumping the version signs out every other session; the new one issued below stays valid.
  user.tokenVersion = (user.tokenVersion || 0) + 1;
  await user.save();

  const csrfToken = issueSession(res, user._id, user.tokenVersion);
  res.json({ success: true, data: { user, csrfToken, message: 'Password updated. Other devices have been signed out.' } });
});
