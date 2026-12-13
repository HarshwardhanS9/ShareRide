const Vehicle = require('../models/Vehicle');
const Booking = require('../models/Booking');
const Review = require('../models/Review');
const User = require('../models/User');
const { discardUploads } = require('../middleware/upload');
const { deleteFile } = require('../utils/storage');
const { ApiError, asyncHandler, pick } = require('../utils/http');
const { todayUTC } = require('../utils/bookingRules');

const EDITABLE_FIELDS = [
  'name', 'brand', 'model', 'year', 'type', 'category', 'fuelType', 'transmission',
  'seats', 'pricePerDay', 'location', 'city', 'description',
];
// Changing any of these means the admin's earlier RC check no longer applies.
const IDENTITY_FIELDS = ['brand', 'model', 'year', 'type'];
const MAX_IMAGES = 5;
const SORTS = {
  newest: { createdAt: -1 },
  price_asc: { pricePerDay: 1 },
  price_desc: { pricePerDay: -1 },
  rating: { rating: -1, totalRatings: -1 },
};

const escapeRegex = (s) => String(s).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

function parseFeatures(raw) {
  if (raw === undefined) return undefined;
  const list = Array.isArray(raw) ? raw : String(raw).split(',');
  return [...new Set(list.map((f) => String(f).trim()).filter(Boolean))].slice(0, 20);
}

function parseBool(v) {
  if (v === undefined) return undefined;
  return v === true || v === 'true';
}

// Works whether vehicle.owner is an ObjectId or a populated user document.
const ownerId = (vehicle) => String(vehicle.owner?._id || vehicle.owner);
const isOwnerOrAdmin = (vehicle, user) =>
  Boolean(user) && (user.role === 'admin' || ownerId(vehicle) === String(user._id));

async function publicFilter() {
  const blockedOwners = await User.find({ isBlocked: true }).distinct('_id');
  return { isVerified: true, isActive: true, isDeleted: false, owner: { $nin: blockedOwners } };
}

function uploadedPaths(req) {
  return { images: req.uploads?.images || [], rc: req.uploads?.rcDocument || null };
}

// GET /api/vehicles?search=&type=&category=&city=&minPrice=&maxPrice=&sort=&page=&limit=
exports.listVehicles = asyncHandler(async (req, res) => {
  const { search, type, category, city, minPrice, maxPrice, sort = 'newest' } = req.query;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = Math.min(50, Math.max(1, parseInt(req.query.limit, 10) || 12));

  const filter = await publicFilter();
  if (type) filter.type = type;
  if (category) filter.category = category;
  if (city) filter.city = new RegExp(escapeRegex(city.trim()), 'i');
  if (minPrice || maxPrice) {
    filter.pricePerDay = {};
    if (minPrice) filter.pricePerDay.$gte = Number(minPrice);
    if (maxPrice) filter.pricePerDay.$lte = Number(maxPrice);
  }
  if (search) {
    // Substring match (regex) rather than $text, because users type partial words like "acti" for Activa.
    // Fine at this scale; at many thousands of listings a text/Atlas Search index would be needed.
    const rx = new RegExp(escapeRegex(search.trim()), 'i');
    filter.$or = [{ name: rx }, { brand: rx }, { model: rx }, { city: rx }];
  }

  const [vehicles, total] = await Promise.all([
    Vehicle.find(filter)
      .sort(SORTS[sort] || SORTS.newest)
      .skip((page - 1) * limit)
      .limit(limit)
      .select('-rcDocument')
      .populate('owner', 'name city isVerified'),
    Vehicle.countDocuments(filter),
  ]);

  res.json({ vehicles, total, page, pages: Math.max(1, Math.ceil(total / limit)) });
});

// GET /api/vehicles/:id
exports.getVehicle = asyncHandler(async (req, res) => {
  const vehicle = await Vehicle.findById(req.params.id).populate('owner', 'name city isVerified phone isBlocked');
  if (!vehicle || vehicle.isDeleted) throw new ApiError(404, 'Vehicle not found');

  const privileged = isOwnerOrAdmin(vehicle, req.user);
  const publiclyVisible = vehicle.isVerified && vehicle.isActive && !vehicle.owner.isBlocked;
  if (!publiclyVisible && !privileged) throw new ApiError(404, 'Vehicle not found');

  const bookedRanges = await Booking.find({
    vehicle: vehicle._id,
    status: 'approved',
    endDate: { $gt: todayUTC() },
  })
    .sort({ startDate: 1 })
    .select('startDate endDate -_id');

  const data = vehicle.toObject();
  if (!privileged) delete data.rcDocument;
  delete data.owner.isBlocked;
  if (!req.user) delete data.owner.phone; // contact details only for signed-in users
  res.json({ ...data, bookedRanges });
});

// GET /api/vehicles/:id/reviews
exports.getReviews = asyncHandler(async (req, res) => {
  const reviews = await Review.find({ vehicle: req.params.id })
    .sort({ createdAt: -1 })
    .limit(50)
    .populate('renter', 'name');
  res.json(reviews);
});

// GET /api/vehicles/owner/my-vehicles
exports.myVehicles = asyncHandler(async (req, res) => {
  const vehicles = await Vehicle.find({ owner: req.user._id, isDeleted: false }).sort({ createdAt: -1 });
  const pending = await Booking.aggregate([
    { $match: { owner: req.user._id, status: 'pending' } },
    { $group: { _id: '$vehicle', count: { $sum: 1 } } },
  ]);
  const pendingMap = Object.fromEntries(pending.map((p) => [String(p._id), p.count]));
  res.json(vehicles.map((v) => ({ ...v.toObject(), pendingRequests: pendingMap[String(v._id)] || 0 })));
});

// POST /api/vehicles  (multipart: fields + images[] (max 5) + rcDocument)
exports.createVehicle = asyncHandler(async (req, res) => {
  const { images, rc } = uploadedPaths(req);
  try {
    if (!rc) throw new ApiError(400, 'Upload the registration certificate (RC) so the listing can be verified');
    const vehicle = await Vehicle.create({
      ...pick(req.body, EDITABLE_FIELDS),
      features: parseFeatures(req.body.features) || [],
      owner: req.user._id,
      images,
      rcDocument: rc,
      isVerified: false,
    });
    res.status(201).json(vehicle);
  } catch (err) {
    discardUploads(req); // don't leave orphaned files when validation fails
    throw err;
  }
});

// PUT /api/vehicles/:id  (JSON or multipart)
exports.updateVehicle = asyncHandler(async (req, res) => {
  const vehicle = await Vehicle.findById(req.params.id);
  if (!vehicle || vehicle.isDeleted) {
    discardUploads(req);
    throw new ApiError(404, 'Vehicle not found');
  }
  if (!isOwnerOrAdmin(vehicle, req.user)) {
    discardUploads(req);
    throw new ApiError(403, 'You can only edit your own vehicles');
  }

  const { images: newImages, rc } = uploadedPaths(req);
  const toDelete = [];
  try {
    const updates = pick(req.body, EDITABLE_FIELDS);
    const identityChanged = IDENTITY_FIELDS.some(
      (f) => updates[f] !== undefined && String(updates[f]) !== String(vehicle[f])
    );
    Object.assign(vehicle, updates);

    const features = parseFeatures(req.body.features);
    if (features) vehicle.features = features;

    const isAvailable = parseBool(req.body.isAvailable);
    if (isAvailable !== undefined) vehicle.isAvailable = isAvailable;

    // Images: drop the ones the owner removed, then append new uploads.
    let removeImages = req.body.removeImages || [];
    if (typeof removeImages === 'string') removeImages = removeImages.split(',').filter(Boolean);
    const kept = vehicle.images.filter((img) => !removeImages.includes(img));
    toDelete.push(...vehicle.images.filter((img) => removeImages.includes(img)));
    if (kept.length + newImages.length > MAX_IMAGES) {
      throw new ApiError(400, `A vehicle can have at most ${MAX_IMAGES} photos`);
    }
    vehicle.images = [...kept, ...newImages];

    if (rc) {
      if (vehicle.rcDocument) toDelete.push(vehicle.rcDocument);
      vehicle.rcDocument = rc;
    }
    if ((identityChanged || rc) && req.user.role !== 'admin') vehicle.isVerified = false;

    await vehicle.save();
  } catch (err) {
    discardUploads(req);
    throw err;
  }
  toDelete.forEach((p) => deleteFile(p));
  res.json(vehicle);
});

// DELETE /api/vehicles/:id  (soft delete)
exports.deleteVehicle = asyncHandler(async (req, res) => {
  const vehicle = await Vehicle.findById(req.params.id);
  if (!vehicle || vehicle.isDeleted) throw new ApiError(404, 'Vehicle not found');
  if (!isOwnerOrAdmin(vehicle, req.user)) throw new ApiError(403, 'You can only delete your own vehicles');

  const upcoming = await Booking.countDocuments({
    vehicle: vehicle._id,
    status: 'approved',
    endDate: { $gt: todayUTC() },
  });
  if (upcoming > 0) {
    throw new ApiError(409, `This vehicle has ${upcoming} approved upcoming booking(s). Complete or cancel them first.`);
  }

  await Booking.updateMany(
    { vehicle: vehicle._id, status: 'pending' },
    { $set: { status: 'rejected' }, $push: { statusHistory: { status: 'rejected', by: req.user._id, note: 'Listing removed by owner' } } }
  );
  // Soft delete: past bookings still reference this vehicle, so the document is kept but hidden.
  vehicle.isDeleted = true;
  vehicle.isAvailable = false;
  await vehicle.save();
  res.json({ message: 'Vehicle deleted' });
});
