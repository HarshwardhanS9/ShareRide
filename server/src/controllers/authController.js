const User = require('../models/User');
const { signToken } = require('../middleware/auth');
const { deleteFile } = require('../utils/storage');
const { ApiError, asyncHandler, pick } = require('../utils/http');

const authResponse = (user) => ({ ...user.toPublicJSON(), token: signToken(user) });

// POST /api/auth/register
exports.register = asyncHandler(async (req, res) => {
  const { name, email, password, phone, role = 'renter' } = req.body;
  if (!User.SELF_REGISTER_ROLES.includes(role)) {
    throw new ApiError(400, 'Invalid role'); // blocks registering as "admin" via a crafted request
  }
  const user = await User.create({ name, email, password, phone, role });
  res.status(201).json(authResponse(user));
});

// POST /api/auth/login
exports.login = asyncHandler(async (req, res) => {
  const { email, password } = req.body;
  if (!email || !password) throw new ApiError(400, 'Email and password are required');

  const user = await User.findOne({ email: String(email).toLowerCase().trim() }).select('+password');
  // Same message for unknown email and wrong password, so the endpoint can't be used to discover accounts.
  if (!user || !(await user.matchPassword(password))) throw new ApiError(401, 'Invalid email or password');
  if (user.isBlocked) throw new ApiError(403, 'Your account has been blocked. Contact support.');

  res.json(authResponse(user));
});

// GET /api/auth/profile
exports.getProfile = asyncHandler(async (req, res) => {
  res.json(req.user.toPublicJSON());
});

// PUT /api/auth/profile
exports.updateProfile = asyncHandler(async (req, res) => {
  Object.assign(req.user, pick(req.body, ['name', 'phone', 'address', 'city']));
  await req.user.save();
  res.json({ message: 'Profile updated', user: req.user.toPublicJSON() });
});

// PUT /api/auth/password
exports.changePassword = asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body;
  const user = await User.findById(req.user._id).select('+password');
  if (!currentPassword || !(await user.matchPassword(currentPassword))) {
    throw new ApiError(400, 'Current password is incorrect');
  }
  user.password = newPassword;
  await user.save();
  res.json({ message: 'Password changed' });
});

// POST /api/auth/upload-dl  (multipart, field "dl")
exports.uploadDL = asyncHandler(async (req, res) => {
  if (!req.uploads?.dl) throw new ApiError(400, 'Choose a driving licence file to upload');
  const previous = req.user.drivingLicense;

  req.user.drivingLicense = req.uploads.dl;
  // A new document must be re-checked by an admin.
  req.user.dlVerified = false;
  req.user.isVerified = false;
  req.user.dlRejectionReason = '';
  await req.user.save();

  if (previous) deleteFile(previous);
  res.json({ message: 'Driving licence uploaded - pending admin verification', user: req.user.toPublicJSON() });
});
