const mongoose = require('mongoose');
const config = require('./config');

let connecting = null;

/**
 * Connect once and reuse the connection. Serverless instances (Vercel) are reused between
 * requests, so this avoids opening a new MongoDB connection on every call.
 */
function connectDb(uri = config.mongoUri) {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connecting) {
    if (!uri) return Promise.reject(new Error('MONGO_URI is not set'));
    connecting = mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 }).catch((err) => {
      connecting = null; // let the next request retry
      throw err;
    });
  }
  return connecting;
}

module.exports = { connectDb };
