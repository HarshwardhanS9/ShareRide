const mongoose = require('mongoose');
const { STATUSES } = require('../utils/bookingRules');

const historySchema = new mongoose.Schema(
  {
    status: { type: String, enum: STATUSES, required: true },
    by: { type: mongoose.Schema.Types.ObjectId, ref: 'User' },
    note: { type: String, default: '' },
    at: { type: Date, default: Date.now },
  },
  { _id: false }
);

const bookingSchema = new mongoose.Schema(
  {
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true, index: true },
    renter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    // Denormalised from vehicle.owner at creation time so "owner requests" is a single indexed query.
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },

    // Date-only values stored as UTC midnight. endDate is exclusive (the return day).
    startDate: { type: Date, required: true },
    endDate: { type: Date, required: true },
    totalDays: { type: Number, required: true, min: 1 },
    pricePerDay: { type: Number, required: true }, // snapshot, so later price edits don't change old bookings
    totalAmount: { type: Number, required: true },
    pickupLocation: { type: String, default: '' }, // snapshot of the vehicle's location

    status: { type: String, enum: STATUSES, default: 'pending', index: true },
    statusHistory: { type: [historySchema], default: [] }, // audit trail of every transition
    message: { type: String, trim: true, default: '', maxlength: 500 },
    reviewed: { type: Boolean, default: false },
  },
  { timestamps: true }
);

bookingSchema.index({ vehicle: 1, status: 1, startDate: 1, endDate: 1 });

module.exports = mongoose.model('Booking', bookingSchema);
