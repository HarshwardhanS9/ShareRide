const mongoose = require('mongoose');

const CATEGORIES_BY_TYPE = {
  'two-wheeler': ['bike', 'scooter'],
  'four-wheeler': ['car', 'suv', 'van'],
};
const TYPES = Object.keys(CATEGORIES_BY_TYPE);
const ALL_CATEGORIES = Object.values(CATEGORIES_BY_TYPE).flat();

const vehicleSchema = new mongoose.Schema(
  {
    owner: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, index: true },
    name: { type: String, required: [true, 'Title is required'], trim: true, maxlength: 80 },
    brand: { type: String, required: [true, 'Brand is required'], trim: true, maxlength: 40 },
    model: { type: String, required: [true, 'Model is required'], trim: true, maxlength: 40 },
    year: {
      type: Number,
      required: true,
      min: [2000, 'Year must be 2000 or later'],
      validate: {
        validator: (v) => v <= new Date().getFullYear() + 1,
        message: 'Year cannot be in the future',
      },
    },
    type: { type: String, enum: TYPES, required: true },
    category: {
      type: String,
      enum: ALL_CATEGORIES,
      required: true,
      // Enforced server-side too: the form couples these, but a direct API call could not.
      validate: {
        validator(v) {
          return (CATEGORIES_BY_TYPE[this.type] || []).includes(v);
        },
        message: (props) => `Category "${props.value}" does not match the vehicle type`,
      },
    },
    fuelType: { type: String, enum: ['petrol', 'diesel', 'electric', 'cng'], default: 'petrol' },
    transmission: { type: String, enum: ['manual', 'automatic'], default: 'manual' },
    seats: { type: Number, min: 1, max: 12, default: 4 },
    pricePerDay: { type: Number, required: [true, 'Price is required'], min: [1, 'Price must be positive'], max: 100000 },
    location: { type: String, required: [true, 'Pickup location is required'], trim: true, maxlength: 200 },
    city: { type: String, required: [true, 'City is required'], trim: true, maxlength: 60, index: true },
    description: { type: String, trim: true, default: '', maxlength: 2000 },
    features: { type: [String], default: [] },
    images: { type: [String], default: [] }, // public paths, e.g. "/uploads/vehicles/abc.jpg"
    rcDocument: { type: String, default: '' }, // private path, e.g. "documents/abc.pdf"

    isAvailable: { type: Boolean, default: true }, // owner's switch: accepting new requests or not
    isVerified: { type: Boolean, default: false }, // admin has checked the RC
    isActive: { type: Boolean, default: true }, // admin moderation switch
    isDeleted: { type: Boolean, default: false }, // soft delete keeps booking history intact

    rating: { type: Number, default: 0 },
    totalRatings: { type: Number, default: 0 },
  },
  { timestamps: true }
);

vehicleSchema.index({ name: 'text', brand: 'text', model: 'text', city: 'text' });

// For updates through findOneAndUpdate the validator's `this` is not the document,
// so controllers update via doc.save() to keep the type/category check working.

const Vehicle = mongoose.model('Vehicle', vehicleSchema);
module.exports = Vehicle;
module.exports.CATEGORIES_BY_TYPE = CATEGORIES_BY_TYPE;
module.exports.TYPES = TYPES;
