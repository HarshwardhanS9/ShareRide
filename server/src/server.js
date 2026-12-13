const mongoose = require('mongoose');
const config = require('./config');
const app = require('./app');

async function connect() {
  if (config.mongoUri) {
    await mongoose.connect(config.mongoUri);
    console.log('[db] Connected to MongoDB');
    return;
  }
  if (config.env === 'production') throw new Error('MONGO_URI must be set in production');

  // Development convenience: no database installed -> run an in-memory MongoDB with demo data.
  // Data is lost when the server stops. Use a real MONGO_URI for anything you want to keep.
  // eslint-disable-next-line global-require
  const { MongoMemoryServer } = require('mongodb-memory-server');
  const mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri());
  console.log('[db] MONGO_URI not set - using an in-memory MongoDB (data resets on restart)');
  // eslint-disable-next-line global-require
  await require('./seed').seed();
}

connect()
  .then(() => {
    app.listen(config.port, () => console.log(`[api] ShareRide API listening on http://localhost:${config.port}`));
  })
  .catch((err) => {
    console.error('[startup] Failed to start:', err.message);
    process.exit(1);
  });
