const path = require('path');
const crypto = require('crypto');
require('dotenv').config({ path: path.join(__dirname, '..', '..', '.env') });

const env = process.env.NODE_ENV || 'development';

let jwtSecret = process.env.JWT_SECRET;
if (!jwtSecret) {
  if (env === 'production') {
    throw new Error('JWT_SECRET must be set in production');
  }
  // Development/test fallback: a random secret per process. Tokens stop working after a restart.
  jwtSecret = crypto.randomBytes(32).toString('hex');
  if (env !== 'test') {
    console.warn('[config] JWT_SECRET not set - using a random secret for this run only.');
  }
}

module.exports = {
  env,
  port: Number(process.env.PORT) || 5000,
  mongoUri: process.env.MONGO_URI || '',
  jwtSecret,
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '30d',
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:3000',
  requireDlForBooking: (process.env.REQUIRE_DL_FOR_BOOKING || 'true') !== 'false',
  maxBookingDays: Number(process.env.MAX_BOOKING_DAYS) || 30,
  uploadDir: process.env.UPLOAD_DIR || path.join(__dirname, '..', '..', 'uploads'),
  maxFileSize: 5 * 1024 * 1024, // 5 MB, as stated in the requirements
};
