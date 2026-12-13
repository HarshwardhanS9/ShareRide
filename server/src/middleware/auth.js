const jwt = require('jsonwebtoken');
const config = require('../config');
const User = require('../models/User');
const { ApiError, asyncHandler } = require('../utils/http');

function signToken(user) {
  return jwt.sign({ id: user._id, role: user.role }, config.jwtSecret, { expiresIn: config.jwtExpiresIn });
}

function readToken(req) {
  const header = req.headers.authorization || '';
  return header.startsWith('Bearer ') ? header.slice(7) : null;
}

async function loadUser(token) {
  let payload;
  try {
    payload = jwt.verify(token, config.jwtSecret);
  } catch {
    throw new ApiError(401, 'Session expired or invalid - please log in again');
  }
  // The user is re-read from the database on every request (one indexed lookup) so that
  // blocking a user or changing their role takes effect immediately, not when the 30-day token expires.
  const user = await User.findById(payload.id);
  if (!user) throw new ApiError(401, 'Account no longer exists');
  if (user.isBlocked) throw new ApiError(403, 'Your account has been blocked. Contact support.');
  return user;
}

/** Require a valid token. Sets req.user. */
const protect = asyncHandler(async (req, res, next) => {
  const token = readToken(req);
  if (!token) throw new ApiError(401, 'Not authenticated');
  req.user = await loadUser(token);
  next();
});

/** Attach req.user if a valid token is present, but allow anonymous access. */
const optionalAuth = asyncHandler(async (req, res, next) => {
  const token = readToken(req);
  if (token) {
    try {
      req.user = await loadUser(token);
    } catch {
      req.user = undefined;
    }
  }
  next();
});

/** Role check. Must run after protect. This is the real security boundary; frontend checks are UX only. */
const authorize = (...roles) => (req, res, next) => {
  if (!req.user || !roles.includes(req.user.role)) {
    return next(new ApiError(403, 'You do not have permission to perform this action'));
  }
  return next();
};

module.exports = { protect, optionalAuth, authorize, signToken };
