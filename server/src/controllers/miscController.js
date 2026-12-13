const fs = require('fs');
const Vehicle = require('../models/Vehicle');
const Booking = require('../models/Booking');
const { documentLink, resolveRawLink, useCloud } = require('../utils/storage');
const { ApiError, asyncHandler } = require('../utils/http');

// GET /api/stats  - real numbers for the home page (replaces hard-coded "500+ vehicles" etc.)
exports.publicStats = asyncHandler(async (req, res) => {
  const listed = { isVerified: true, isActive: true, isDeleted: false };
  const [vehicles, cities, owners, completedTrips] = await Promise.all([
    Vehicle.countDocuments(listed),
    Vehicle.distinct('city', listed),
    Vehicle.distinct('owner', listed),
    Booking.countDocuments({ status: 'completed' }),
  ]);
  const uniqueCities = new Set(cities.map((c) => c.trim().toLowerCase()));
  res.json({ vehicles, cities: uniqueCities.size, owners: owners.length, completedTrips });
});

const SAFE_NAME = /^[\w-]+\.(pdf|png|jpg)$/;

/**
 * GET /api/files/documents/:filename  -> { url }
 * Checks who is asking, then returns a link that expires in 5 minutes. The document itself
 * never has a permanent public URL.
 */
exports.getDocumentLink = asyncHandler(async (req, res) => {
  const { filename } = req.params;
  if (!SAFE_NAME.test(filename)) throw new ApiError(400, 'Invalid file name');
  const stored = `documents/${filename}`;

  const { user } = req;
  const allowed =
    user.role === 'admin' ||
    user.drivingLicense === stored ||
    Boolean(await Vehicle.exists({ rcDocument: stored, owner: user._id }));
  if (!allowed) throw new ApiError(403, 'You do not have access to this document');

  res.set('Cache-Control', 'private, no-store');
  res.json({ url: documentLink(stored) });
});

// GET /api/files/raw/:filename?token=...  (local disk mode only; the token comes from the route above)
exports.getRawDocument = (req, res, next) => {
  const { filename } = req.params;
  if (useCloud || !SAFE_NAME.test(filename)) return next(new ApiError(404, 'File not found'));
  const abs = resolveRawLink(filename, req.query.token);
  if (!abs) return next(new ApiError(403, 'This link has expired - open the document again'));
  if (!fs.existsSync(abs)) return next(new ApiError(404, 'File not found'));
  res.set('Cache-Control', 'private, no-store');
  return res.sendFile(abs);
};
