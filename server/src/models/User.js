const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');

const ROLES = ['renter', 'owner', 'agency', 'admin'];
const SELF_REGISTER_ROLES = ['renter', 'owner', 'agency']; // admin can never be self-assigned
const BCRYPT_SALT_ROUNDS = 12;

const userSchema = new mongoose.Schema(
  {
    name: { type: String, required: [true, 'Name is required'], trim: true, maxlength: 80 },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^[^\s@]+@[^\s@]+\.[^\s@]+$/, 'Enter a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      select: false, // never returned unless explicitly requested
    },
    phone: {
      type: String,
      trim: true,
      default: '',
      validate: {
        validator: (v) => !v || /^[6-9]\d{9}$/.test(v),
        message: 'Enter a valid 10-digit Indian mobile number',
      },
    },
    address: { type: String, trim: true, default: '', maxlength: 200 },
    city: { type: String, trim: true, default: '', maxlength: 60 },
    role: { type: String, enum: ROLES, default: 'renter' },

    // Identity verification: set when an admin verifies the user's driving licence.
    isVerified: { type: Boolean, default: false },
    drivingLicense: { type: String, default: '' }, // private path, e.g. "documents/abc.pdf"
    dlVerified: { type: Boolean, default: false },
    dlRejectionReason: { type: String, default: '' },

    isBlocked: { type: Boolean, default: false },
  },
  { timestamps: true }
);

userSchema.pre('save', async function hashPassword(next) {
  if (!this.isModified('password')) return next();
  this.password = await bcrypt.hash(this.password, BCRYPT_SALT_ROUNDS);
  return next();
});

userSchema.methods.matchPassword = function matchPassword(candidate) {
  return bcrypt.compare(candidate, this.password);
};

// Shape sent to the client. Never includes the password hash.
userSchema.methods.toPublicJSON = function toPublicJSON() {
  return {
    _id: this._id,
    name: this.name,
    email: this.email,
    phone: this.phone,
    address: this.address,
    city: this.city,
    role: this.role,
    isVerified: this.isVerified,
    drivingLicense: this.drivingLicense,
    dlVerified: this.dlVerified,
    dlRejectionReason: this.dlRejectionReason,
    isBlocked: this.isBlocked,
    createdAt: this.createdAt,
  };
};

const User = mongoose.model('User', userSchema);
module.exports = User;
module.exports.ROLES = ROLES;
module.exports.SELF_REGISTER_ROLES = SELF_REGISTER_ROLES;
