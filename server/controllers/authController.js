import bcrypt from 'bcryptjs';
import User from '../models/User.js';
import Workspace from '../models/Workspace.js';
import { ApiError } from '../utils/ApiError.js';
import { asyncHandler } from '../utils/asyncHandler.js';
import { pickAvatarColor } from '../utils/helpers.js';
import { issueSession, clearAuthCookie } from '../services/token.js';
import { logActivity } from '../services/activity.js';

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
