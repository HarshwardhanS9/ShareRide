/** An error that carries an HTTP status code to the error handler. */
class ApiError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

/** Wrap async route handlers so rejected promises reach the error middleware. */
const asyncHandler = (fn) => (req, res, next) => Promise.resolve(fn(req, res, next)).catch(next);

/** Copy only whitelisted keys from `source` (prevents mass-assignment, e.g. role or isVerified). */
function pick(source, keys) {
  return keys.reduce((out, k) => {
    if (source[k] !== undefined) out[k] = source[k];
    return out;
  }, {});
}

module.exports = { ApiError, asyncHandler, pick };
