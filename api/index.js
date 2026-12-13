/**
 * Vercel serverless entry point. vercel.json rewrites every /api/* request here and the
 * same Express app used locally handles the routing.
 */
const app = require('../server/src/app');
const { connectDb } = require('../server/src/db');

module.exports = async (req, res) => {
  try {
    await connectDb();
  } catch (err) {
    console.error('[db]', err.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ message: 'Database unavailable, please try again shortly' }));
    return;
  }
  app(req, res);
};
