const express = require('express');
const rateLimit = require('express-rate-limit');
const config = require('../config');
const { protect, optionalAuth, authorize } = require('../middleware/auth');
const { vehicleUpload, dlUpload } = require('../middleware/upload');
const auth = require('../controllers/authController');
const vehicles = require('../controllers/vehicleController');
const bookings = require('../controllers/bookingController');
const admin = require('../controllers/adminController');
const misc = require('../controllers/miscController');

const router = express.Router();

// Slow down password guessing on login/register.
const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 30,
  standardHeaders: 'draft-7',
  legacyHeaders: false,
  skip: () => config.env === 'test',
  message: { message: 'Too many attempts, please try again in a few minutes' },
});

const LISTERS = ['owner', 'agency', 'admin'];
const BOOKERS = ['renter', 'owner', 'agency']; // anyone except admin may rent (never their own vehicle)

// ---- Auth ----
router.post('/auth/register', authLimiter, auth.register);
router.post('/auth/login', authLimiter, auth.login);
router.get('/auth/profile', protect, auth.getProfile);
router.put('/auth/profile', protect, auth.updateProfile);
router.put('/auth/password', protect, auth.changePassword);
router.post('/auth/upload-dl', protect, dlUpload, auth.uploadDL);

// ---- Vehicles ---- (specific paths before "/:id")
router.get('/vehicles', vehicles.listVehicles);
router.get('/vehicles/owner/my-vehicles', protect, authorize(...LISTERS), vehicles.myVehicles);
router.post('/vehicles', protect, authorize(...LISTERS), vehicleUpload, vehicles.createVehicle);
router.get('/vehicles/:id', optionalAuth, vehicles.getVehicle);
router.get('/vehicles/:id/reviews', vehicles.getReviews);
router.put('/vehicles/:id', protect, authorize(...LISTERS), vehicleUpload, vehicles.updateVehicle);
router.delete('/vehicles/:id', protect, authorize(...LISTERS), vehicles.deleteVehicle);

// ---- Bookings ----
router.post('/bookings', protect, authorize(...BOOKERS), bookings.createBooking);
router.get('/bookings/my-bookings', protect, bookings.myBookings);
router.get('/bookings/owner-requests', protect, authorize(...LISTERS), bookings.ownerRequests);
router.put('/bookings/:id/status', protect, bookings.updateStatus); // actor rules enforced in bookingRules
router.post('/bookings/:id/review', protect, bookings.addReview);

// ---- Admin ---- (every route: authenticated AND admin)
const adminOnly = [protect, authorize('admin')];
router.get('/admin/dashboard', adminOnly, admin.dashboard);
router.get('/admin/users', adminOnly, admin.listUsers);
router.put('/admin/users/:id/block', adminOnly, admin.toggleBlock);
router.put('/admin/users/:id/verify-dl', adminOnly, admin.verifyDL);
router.put('/admin/users/:id/reject-dl', adminOnly, admin.rejectDL);
router.get('/admin/vehicles', adminOnly, admin.listVehicles);
router.put('/admin/vehicles/:id/verify', adminOnly, admin.verifyVehicle);
router.put('/admin/vehicles/:id/toggle', adminOnly, admin.toggleVehicle);
router.get('/admin/bookings', adminOnly, admin.listBookings);

// ---- Misc ----
router.get('/stats', misc.publicStats);
router.get('/files/documents/:filename', protect, misc.getDocumentLink);
router.get('/files/raw/:filename', misc.getRawDocument); // token-checked, no header needed
router.get('/health', (req, res) => res.json({ status: 'ok' }));

module.exports = router;
