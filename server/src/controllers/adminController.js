const User = require('../models/User');
const Vehicle = require('../models/Vehicle');
const Booking = require('../models/Booking');
const { ApiError, asyncHandler } = require('../utils/http');

// GET /api/admin/dashboard
exports.dashboard = asyncHandler(async (req, res) => {
  const [users, vehicles, bookings, pendingDL, pendingVehicles, byStatus, recentBookings] = await Promise.all([
    User.countDocuments(),
    Vehicle.countDocuments({ isDeleted: false }),
    Booking.countDocuments(),
    User.countDocuments({ drivingLicense: { $ne: '' }, dlVerified: false, dlRejectionReason: '' }),
    Vehicle.countDocuments({ isDeleted: false, isVerified: false }),
    Booking.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
    Booking.find().sort({ createdAt: -1 }).limit(8).populate('vehicle', 'brand model').populate('renter', 'name'),
  ]);
  res.json({
    users,
    vehicles,
    bookings,
    pendingDL,
    pendingVehicles,
    bookingsByStatus: Object.fromEntries(byStatus.map((s) => [s._id, s.count])),
    recentBookings,
  });
});

// GET /api/admin/users
exports.listUsers = asyncHandler(async (req, res) => {
  const users = await User.find().sort({ createdAt: -1 });
  res.json(users.map((u) => u.toPublicJSON()));
});

// PUT /api/admin/users/:id/block  (toggles)
exports.toggleBlock = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (user.role === 'admin') throw new ApiError(400, 'Admin accounts cannot be blocked');
  user.isBlocked = !user.isBlocked;
  await user.save();
  res.json({ isBlocked: user.isBlocked, message: user.isBlocked ? 'User blocked' : 'User unblocked' });
});

// PUT /api/admin/users/:id/verify-dl
exports.verifyDL = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (!user.drivingLicense) throw new ApiError(400, 'This user has not uploaded a driving licence');
  user.dlVerified = true;
  user.isVerified = true;
  user.dlRejectionReason = '';
  await user.save();
  res.json({ message: 'Driving licence verified', user: user.toPublicJSON() });
});

// PUT /api/admin/users/:id/reject-dl  { reason }
exports.rejectDL = asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new ApiError(404, 'User not found');
  if (!user.drivingLicense) throw new ApiError(400, 'This user has not uploaded a driving licence');
  user.dlVerified = false;
  user.isVerified = false;
  user.dlRejectionReason = String(req.body.reason || 'Document unclear or invalid').slice(0, 200);
  await user.save();
  res.json({ message: 'Driving licence rejected', user: user.toPublicJSON() });
});

// GET /api/admin/vehicles
exports.listVehicles = asyncHandler(async (req, res) => {
  const vehicles = await Vehicle.find({ isDeleted: false }).sort({ createdAt: -1 }).populate('owner', 'name email');
  res.json(vehicles);
});

// PUT /api/admin/vehicles/:id/verify
exports.verifyVehicle = asyncHandler(async (req, res) => {
  const vehicle = await Vehicle.findById(req.params.id);
  if (!vehicle || vehicle.isDeleted) throw new ApiError(404, 'Vehicle not found');
  if (!vehicle.rcDocument) throw new ApiError(400, 'No RC document uploaded - cannot verify this listing');
  vehicle.isVerified = true;
  await vehicle.save();
  res.json({ message: 'Vehicle verified', isVerified: true });
});

// PUT /api/admin/vehicles/:id/toggle  (activate / deactivate a listing)
exports.toggleVehicle = asyncHandler(async (req, res) => {
  const vehicle = await Vehicle.findById(req.params.id);
  if (!vehicle || vehicle.isDeleted) throw new ApiError(404, 'Vehicle not found');
  vehicle.isActive = !vehicle.isActive;
  await vehicle.save();
  res.json({ isActive: vehicle.isActive, message: vehicle.isActive ? 'Listing activated' : 'Listing deactivated' });
});

// GET /api/admin/bookings
exports.listBookings = asyncHandler(async (req, res) => {
  const bookings = await Booking.find()
    .sort({ createdAt: -1 })
    .populate('vehicle', 'brand model')
    .populate('renter', 'name email')
    .populate('owner', 'name');
  res.json(bookings);
});
