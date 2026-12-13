const fs = require('fs');
const path = require('path');
const express = require('express');
const cors = require('cors');
const helmet = require('helmet');
const morgan = require('morgan');
const config = require('./config');
const routes = require('./routes');
const { DIRS, useCloud } = require('./utils/storage');
const { notFound, errorHandler } = require('./middleware/error');

const app = express();

// Behind Vercel's proxy: trust X-Forwarded-For so rate limiting sees real client IPs.
if (process.env.VERCEL) app.set('trust proxy', 1);

app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // lets the React app load vehicle photos
app.use(cors({ origin: config.clientOrigin }));
app.use(express.json({ limit: '100kb' }));
app.use(express.urlencoded({ extended: false }));
if (config.env === 'development') app.use(morgan('dev'));

// Only vehicle photos are public. Documents (DL/RC) are served by an authenticated route.
if (!useCloud) app.use('/uploads/vehicles', express.static(DIRS.vehicles, { maxAge: '7d', index: false }));

app.use('/api', routes);
app.use('/api', notFound);

// In production, serve the built React app from the same server (single deployment).
const clientBuild = path.join(__dirname, '..', '..', 'build');
if (config.env === 'production' && fs.existsSync(clientBuild)) {
  app.use(express.static(clientBuild));
  app.get('*', (req, res) => res.sendFile(path.join(clientBuild, 'index.html')));
}

app.use(notFound);
app.use(errorHandler);

module.exports = app;
