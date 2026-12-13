const mongoose = require('mongoose');

const reviewSchema = new mongoose.Schema(
  {
    booking: { type: mongoose.Schema.Types.ObjectId, ref: 'Booking', required: true, unique: true },
    vehicle: { type: mongoose.Schema.Types.ObjectId, ref: 'Vehicle', required: true, index: true },
    renter: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    rating: { type: Number, required: true, min: 1, max: 5 },
    comment: { type: String, trim: true, default: '', maxlength: 1000 },
  },
  { timestamps: true }
);

// Recompute the vehicle's average whenever a review is added.
reviewSchema.statics.recalculate = async function recalculate(vehicleId) {
  const [agg] = await this.aggregate([
    { $match: { vehicle: vehicleId } },
    { $group: { _id: '$vehicle', avg: { $avg: '$rating' }, count: { $sum: 1 } } },
  ]);
  await mongoose.model('Vehicle').findByIdAndUpdate(vehicleId, {
    rating: agg ? Math.round(agg.avg * 10) / 10 : 0,
    totalRatings: agg ? agg.count : 0,
  });
};

module.exports = mongoose.model('Review', reviewSchema);
