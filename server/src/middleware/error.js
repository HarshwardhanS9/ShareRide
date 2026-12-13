const multer = require('multer');
const config = require('../config');

function notFound(req, res) {
  res.status(404).json({ message: `Route not found: ${req.method} ${req.originalUrl}` });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  let status = err.status || 500;
  let { message } = err;

  if (err instanceof multer.MulterError) {
    status = 400;
    if (err.code === 'LIMIT_FILE_SIZE') message = 'File too large - maximum size is 5 MB';
    else if (err.code === 'LIMIT_UNEXPECTED_FILE') message = `Too many files or unexpected field "${err.field}"`;
  } else if (err.name === 'ValidationError') {
    status = 400;
    message = Object.values(err.errors).map((e) => e.message).join('. ');
  } else if (err.name === 'CastError') {
    status = 404;
    message = 'Resource not found';
  } else if (err.code === 11000) {
    status = 400;
    message = Object.keys(err.keyValue || {}).includes('email')
      ? 'An account with this email already exists'
      : 'Duplicate value';
  } else if (err.type === 'entity.parse.failed') {
    status = 400;
    message = 'Malformed JSON body';
  }

  if (status >= 500) {
    console.error(err);
    // Hide internals of unexpected crashes; keep deliberate messages (errors that set a status).
    if (config.env === 'production' && !err.status) message = 'Something went wrong';
  }
  res.status(status).json({ message });
}

module.exports = { notFound, errorHandler };
