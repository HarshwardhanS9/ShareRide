/**
 * Demo data for development and viva demonstrations. All names and numbers are fictional.
 *   npm run seed         (uses MONGO_URI from .env; WIPES users, vehicles, bookings, reviews)
 * The in-memory dev database calls seed() automatically.
 */
const mongoose = require('mongoose');
const config = require('./config');
const storage = require('./utils/storage');
const User = require('./models/User');
const Vehicle = require('./models/Vehicle');
const Booking = require('./models/Booking');
const Review = require('./models/Review');
const { todayUTC } = require('./utils/bookingRules');

const DEMO_PASSWORD = 'Demo@1234';

const day = (offset) => new Date(todayUTC().getTime() + offset * 86400000);

// A one-page placeholder PDF so "View DL" / "View RC" work for demo accounts.
function writeDemoDocuments() {
  const content = 'BT /F1 18 Tf 30 70 Td (DEMO DOCUMENT - NOT REAL) Tj ET';
  const pdf = [
    '%PDF-1.4',
    '1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj',
    '2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj',
    '3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 400 144]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj',
    `4 0 obj<</Length ${content.length}>>stream`,
    content,
    'endstream endobj',
    '5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj',
    'trailer<</Root 1 0 R>>',
    '%%EOF',
  ].join('\n');
  // Stored through the same storage layer as real uploads (local disk or Cloudinary).
  const file = { buffer: Buffer.from(pdf), mimetype: 'application/pdf' };
  return Promise.all([storage.saveFile('documents', file), storage.saveFile('documents', file)]);
}

async function seed() {
  const [demoDl, demoRc] = await writeDemoDocuments();
  await Promise.all([User.deleteMany({}), Vehicle.deleteMany({}), Booking.deleteMany({}), Review.deleteMany({})]);

  // User.create runs the bcrypt pre-save hook for each user.
  const [admin, owner, agency, renter, newRenter] = await User.create([
    { name: 'Platform Admin', email: 'admin@shareride.test', password: DEMO_PASSWORD, role: 'admin', isVerified: true },
    { name: 'Aarav Mehta', email: 'owner@shareride.test', password: DEMO_PASSWORD, role: 'owner', phone: '9876500001', city: 'Dehradun', isVerified: true },
    { name: 'Doon Wheels Rentals', email: 'agency@shareride.test', password: DEMO_PASSWORD, role: 'agency', phone: '9876500002', city: 'Delhi', isVerified: true },
    {
      name: 'Riya Sharma', email: 'renter@shareride.test', password: DEMO_PASSWORD, role: 'renter', phone: '9876500003', city: 'Dehradun',
      drivingLicense: demoDl, dlVerified: true, isVerified: true,
    },
    { name: 'Kabir Rawat', email: 'newrenter@shareride.test', password: DEMO_PASSWORD, role: 'renter', phone: '9876500004', city: 'Delhi' },
  ]);

  const base = { isVerified: true, rcDocument: demoRc };
  const vehicles = await Vehicle.insertMany([
    { ...base, owner: owner._id, name: 'City commuter', brand: 'Honda', model: 'Activa 6G', year: 2023, type: 'two-wheeler', category: 'scooter', fuelType: 'petrol', transmission: 'automatic', seats: 2, pricePerDay: 450, city: 'Dehradun', location: 'Rajpur Road', description: 'Well maintained scooter, two helmets included.', features: ['Helmet x2', 'Mobile holder'] },
    { ...base, owner: owner._id, name: 'Hill-ready SUV', brand: 'Mahindra', model: 'Thar', year: 2022, type: 'four-wheeler', category: 'suv', fuelType: 'diesel', transmission: 'manual', seats: 4, pricePerDay: 3200, city: 'Dehradun', location: 'Clock Tower', description: '4x4, ideal for Mussoorie and Chakrata trips.', features: ['4x4', 'AC', 'Bluetooth'] },
    { ...base, owner: owner._id, name: 'Weekend cruiser', brand: 'Royal Enfield', model: 'Classic 350', year: 2021, type: 'two-wheeler', category: 'bike', fuelType: 'petrol', transmission: 'manual', seats: 2, pricePerDay: 900, city: 'Rishikesh', location: 'Tapovan', features: ['Saddle bags'] },
    { ...base, owner: agency._id, name: 'Family hatchback', brand: 'Maruti Suzuki', model: 'Swift', year: 2023, type: 'four-wheeler', category: 'car', fuelType: 'petrol', transmission: 'manual', seats: 5, pricePerDay: 1500, city: 'Delhi', location: 'Karol Bagh', features: ['AC', 'Music system'] },
    { ...base, owner: agency._id, name: 'Automatic sedan', brand: 'Honda', model: 'City', year: 2022, type: 'four-wheeler', category: 'car', fuelType: 'petrol', transmission: 'automatic', seats: 5, pricePerDay: 2200, city: 'Delhi', location: 'Saket', features: ['AC', 'Cruise control', 'Reverse camera'] },
    { ...base, owner: agency._id, name: 'Group travel van', brand: 'Force', model: 'Traveller', year: 2020, type: 'four-wheeler', category: 'van', fuelType: 'diesel', transmission: 'manual', seats: 12, pricePerDay: 4500, city: 'Delhi', location: 'Dwarka', features: ['AC', 'Pushback seats'] },
    { ...base, owner: agency._id, name: 'Electric scooter', brand: 'Ather', model: '450X', year: 2024, type: 'two-wheeler', category: 'scooter', fuelType: 'electric', transmission: 'automatic', seats: 2, pricePerDay: 550, city: 'Delhi', location: 'Connaught Place', features: ['Fast charging', 'Navigation'] },
    // Awaiting admin verification - visible to its owner and the admin only.
    { owner: owner._id, rcDocument: demoRc, isVerified: false, name: 'New listing', brand: 'TVS', model: 'Jupiter', year: 2024, type: 'two-wheeler', category: 'scooter', pricePerDay: 400, city: 'Dehradun', location: 'Prem Nagar' },
  ]);
  const [activa, thar, , swift] = vehicles;

  const make = (vehicle, from, to, status, extra = {}) => {
    const startDate = day(from);
    const endDate = day(to);
    const totalDays = to - from;
    const history = [{ status: 'pending', by: renter._id, at: day(from - 5) }];
    if (status !== 'pending') history.push({ status: status === 'completed' ? 'approved' : status, by: vehicle.owner, at: day(from - 4) });
    if (status === 'completed') history.push({ status: 'completed', by: vehicle.owner, at: day(to) });
    return {
      vehicle: vehicle._id, renter: renter._id, owner: vehicle.owner, startDate, endDate, totalDays,
      pricePerDay: vehicle.pricePerDay, totalAmount: totalDays * vehicle.pricePerDay,
      pickupLocation: `${vehicle.location}, ${vehicle.city}`, status, statusHistory: history, ...extra,
    };
  };

  const [completed] = await Booking.insertMany([
    make(activa, -10, -7, 'completed', { reviewed: true }),
    make(thar, 5, 8, 'approved', { message: 'Planning a trip to Chakrata.' }),
    make(swift, 12, 14, 'pending', { message: 'Need it for a family function.' }),
  ]);
  await Review.create({ booking: completed._id, vehicle: activa._id, renter: renter._id, rating: 5, comment: 'Smooth ride and a very responsive owner.' });
  await Review.recalculate(activa._id);

  console.log(`[seed] Demo data ready. Accounts (password "${DEMO_PASSWORD}"):`);
  [admin, owner, agency, renter, newRenter].forEach((u) => console.log(`        ${u.role.padEnd(7)} ${u.email}`));
}

module.exports = { seed, DEMO_PASSWORD };

if (require.main === module) {
  if (config.env === 'production') {
    console.error('Refusing to seed (wipe) a production database.');
    process.exit(1);
  }
  if (!config.mongoUri) {
    console.error('Set MONGO_URI in server/.env first (the in-memory dev database seeds itself).');
    process.exit(1);
  }
  mongoose
    .connect(config.mongoUri)
    .then(seed)
    .then(() => mongoose.disconnect())
    .catch((err) => {
      console.error(err);
      process.exit(1);
    });
}
