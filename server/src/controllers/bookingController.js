const Booking = require('../models/Booking');
const Vehicle = require('../models/Vehicle');
const Review = require('../models/Review');
const config = require('../config');
const { ApiError, asyncHandler } = require('../utils/http');
const { parseDateOnly, validateRange, calcDays, canTransition, BLOCKING_STATUSES } = require('../utils/bookingRules');

/** Mongo query for bookings on `vehicleId` whose [startDate, endDate) overlaps [start, end). */
const overlapQuery = (vehicleId, start, end, statuses) => ({
  vehicle: vehicleId,
  status: { $in: statuses },
  startDate: { $lt: end },
  endDate: { $gt: start },
});

const fmt = (d) => d.toISOString().slice(0, 10);

// Owner phone is only revealed to the renter once the owner has accepted.
function hideOwnerPhoneUnlessApproved(booking) {
  const b = booking.toObject();
  if (b.owner && !['approved', 'completed'].includes(b.status)) delete b.owner.phone;
  return b;
}

// POST /api/bookings  { vehicleId, startDate, endDate, message }
exports.createBooking = asyncHandler(async (req, res) => {
  const { vehicleId, message } = req.body;
  const start = parseDateOnly(req.body.startDate);
  const end = parseDateOnly(req.body.endDate);

  const vehicle = await Vehicle.findById(vehicleId).populate('owner', 'isBlocked');
  if (!vehicle || vehicle.isDeleted || !vehicle.isActive || !vehicle.isVerified || vehicle.owner.isBlocked) {
    throw new ApiError(404, 'Vehicle not found');
  }
  if (vehicle.owner._id.equals(req.user._id)) throw new ApiError(400, "You can't book your own vehicle");
  if (!vehicle.isAvailable) throw new ApiError(400, 'This vehicle is not accepting bookings right now');
  if (config.requireDlForBooking && !req.user.dlVerified) {
    throw new ApiError(403, 'Upload your driving licence on your profile and wait for verification before booking');
  }

  const rangeError = validateRange(start, end, { maxDays: config.maxBookingDays });
  if (rangeError) throw new ApiError(400, rangeError);

  const clash = await Booking.findOne(overlapQuery(vehicle._id, start, end, BLOCKING_STATUSES)).select('startDate endDate');
  if (clash) {
    throw new ApiError(409, `Vehicle is already booked from ${fmt(clash.startDate)} to ${fmt(clash.endDate)}`);
  }
  const duplicate = await Booking.exists({ ...overlapQuery(vehicle._id, start, end, ['pending']), renter: req.user._id });
  if (duplicate) throw new ApiError(409, 'You already have a pending request for these dates');

  // Price is always computed on the server; the amount shown in the browser is only a preview.
  const totalDays = calcDays(start, end);
  const booking = await Booking.create({
    vehicle: vehicle._id,
    renter: req.user._id,
    owner: vehicle.owner._id,
    startDate: start,
    endDate: end,
    totalDays,
    pricePerDay: vehicle.pricePerDay,
    totalAmount: totalDays * vehicle.pricePerDay,
    pickupLocation: `${vehicle.location}, ${vehicle.city}`,
    message,
    statusHistory: [{ status: 'pending', by: req.user._id }],
  });
  res.status(201).json(booking);
});

// GET /api/bookings/my-bookings
exports.myBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ renter: req.user._id })
    .sort({ createdAt: -1 })
    .populate('vehicle', 'name brand model images city')
    .populate('owner', 'name phone');
  res.json(bookings.map(hideOwnerPhoneUnlessApproved));
});

// GET /api/bookings/owner-requests
exports.ownerRequests = asyncHandler(async (req, res) => {
  const bookings = await Booking.find({ owner: req.user._id })
    .sort({ createdAt: -1 })
    .populate('vehicle', 'name brand model images')
    .populate('renter', 'name email phone dlVerified drivingLicense');
  // Owners see whether a licence exists and is verified, not the document itself.
  res.json(
    bookings.map((b) => {
      const o = b.toObject();
      if (o.renter) {
        o.renter.hasDrivingLicense = Boolean(o.renter.drivingLicense);
        delete o.renter.drivingLicense;
      }
      return o;
    })
  );
});

// PUT /api/bookings/:id/status  { status, note }
exports.updateStatus = asyncHandler(async (req, res) => {
  const { status: to, note = '' } = req.body;
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found');

  let actor;
  if (booking.owner.equals(req.user._id)) actor = 'owner';
  else if (booking.renter.equals(req.user._id)) actor = 'renter';
  else if (req.user.role === 'admin') actor = 'admin';
  else throw new ApiError(403, 'You are not part of this booking');

  const from = booking.status;
  const check = canTransition({ from, to, actor, startDate: booking.startDate });
  if (!check.ok) throw new ApiError(400, check.reason);

  if (to === 'approved') {
    const clash = await Booking.findOne({
      ...overlapQuery(booking.vehicle, booking.startDate, booking.endDate, BLOCKING_STATUSES),
      _id: { $ne: booking._id },
    });
    if (clash) throw new ApiError(409, 'These dates overlap a booking you already approved');
  }

  // Conditional update on the current status: if two requests race (e.g. a double click,
  // or renter cancels while owner approves) only the first one wins.
  const updated = await Booking.findOneAndUpdate(
    { _id: booking._id, status: from },
    { $set: { status: to }, $push: { statusHistory: { status: to, by: req.user._id, note } } },
    { new: true }
  );
  if (!updated) throw new ApiError(409, 'This booking was just changed by someone else. Refresh and try again.');

  let autoRejected = 0;
  if (to === 'approved') {
    // Other pending requests for the same dates can no longer be honoured.
    const result = await Booking.updateMany(
      { ...overlapQuery(booking.vehicle, booking.startDate, booking.endDate, ['pending']), _id: { $ne: booking._id } },
      {
        $set: { status: 'rejected' },
        $push: { statusHistory: { status: 'rejected', by: req.user._id, note: 'Dates were booked by another renter' } },
      }
    );
    autoRejected = result.modifiedCount;
  }

  res.json({ booking: updated, autoRejected });
});

// POST /api/bookings/:id/review  { rating, comment }
exports.addReview = asyncHandler(async (req, res) => {
  const booking = await Booking.findById(req.params.id);
  if (!booking) throw new ApiError(404, 'Booking not found');
  if (!booking.renter.equals(req.user._id)) throw new ApiError(403, 'Only the renter can review this booking');
  if (booking.status !== 'completed') throw new ApiError(400, 'You can review a booking once it is completed');
  if (booking.reviewed) throw new ApiError(400, 'You have already reviewed this booking');

  const review = await Review.create({
    booking: booking._id,
    vehicle: booking.vehicle,
    renter: req.user._id,
    rating: Number(req.body.rating),
    comment: req.body.comment,
  });
  booking.reviewed = true;
  await booking.save();
  await Review.recalculate(booking.vehicle);
  res.status(201).json(review);
});
