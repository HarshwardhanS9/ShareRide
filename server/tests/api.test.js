/**
 * Integration tests: real Express app + real (in-memory) MongoDB, driven over HTTP with supertest.
 * Covers the access-control matrix, uploads, and the booking workflow end to end.
 */
const os = require('os');
const fs = require('fs');
const path = require('path');

process.env.UPLOAD_DIR = fs.mkdtempSync(path.join(os.tmpdir(), 'shareride-test-'));
process.env.REQUIRE_DL_FOR_BOOKING = 'true';

const request = require('supertest');
const mongoose = require('mongoose');
const { MongoMemoryServer } = require('mongodb-memory-server');
const app = require('../src/app');
const User = require('../src/models/User');
const { todayUTC } = require('../src/utils/bookingRules');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const PDF = Buffer.from('%PDF-1.4\n% test file\n');
const FAKE_PNG = Buffer.from('this is not really an image');
const PASSWORD = 'Passw0rd!';

const iso = (offsetDays) => new Date(todayUTC().getTime() + offsetDays * 86400000).toISOString().slice(0, 10);
const auth = (token) => ({ Authorization: `Bearer ${token}` });

let mem;
const tokens = {};
const ids = {};

async function register(key, role, extra = {}) {
  const res = await request(app)
    .post('/api/auth/register')
    .send({ name: `${key} user`, email: `${key}@test.dev`, password: PASSWORD, role, ...extra });
  expect(res.status).toBe(201);
  tokens[key] = res.body.token;
  ids[key] = res.body._id;
  return res;
}

function createVehicle(token, overrides = {}, { withRc = true, image = PNG, imageName = 'car.png' } = {}) {
  const fields = {
    name: 'Test car', brand: 'Maruti', model: 'Swift', year: 2022, type: 'four-wheeler', category: 'car',
    pricePerDay: 1000, city: 'Dehradun', location: 'Rajpur Road', features: 'AC, GPS', ...overrides,
  };
  let req = request(app).post('/api/vehicles').set(auth(token));
  Object.entries(fields).forEach(([k, v]) => { req = req.field(k, String(v)); });
  if (image) req = req.attach('images', image, imageName);
  if (withRc) req = req.attach('rcDocument', PDF, 'rc.pdf');
  return req;
}

beforeAll(async () => {
  mem = await MongoMemoryServer.create();
  await mongoose.connect(mem.getUri());
  await User.create({ name: 'Admin', email: 'admin@test.dev', password: PASSWORD, role: 'admin' });
  const res = await request(app).post('/api/auth/login').send({ email: 'admin@test.dev', password: PASSWORD });
  tokens.admin = res.body.token;
  await register('owner', 'owner');
  await register('owner2', 'agency');
  await register('renter', 'renter');
  await register('renter2', 'renter');
});

afterAll(async () => {
  await mongoose.disconnect();
  await mem.stop();
  fs.rmSync(process.env.UPLOAD_DIR, { recursive: true, force: true });
});

describe('Authentication', () => {
  test('register returns a token and never the password hash', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'New', email: 'new@test.dev', password: PASSWORD });
    expect(res.status).toBe(201);
    expect(res.body.token).toBeDefined();
    expect(res.body.role).toBe('renter');
    expect(res.body.password).toBeUndefined();
  });

  test('cannot self-register as admin', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'Sneaky', email: 'sneaky@test.dev', password: PASSWORD, role: 'admin' });
    expect(res.status).toBe(400);
  });

  test('duplicate email is rejected with 400', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'Dup', email: 'RENTER@test.dev', password: PASSWORD });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/already exists/);
  });

  test('short password is rejected', async () => {
    const res = await request(app).post('/api/auth/register')
      .send({ name: 'Short', email: 'short@test.dev', password: '123' });
    expect(res.status).toBe(400);
  });

  test('wrong password gives a generic 401', async () => {
    const res = await request(app).post('/api/auth/login').send({ email: 'renter@test.dev', password: 'wrong-pass' });
    expect(res.status).toBe(401);
    expect(res.body.message).toBe('Invalid email or password');
  });

  test('profile update ignores protected fields (no mass assignment)', async () => {
    const res = await request(app).put('/api/auth/profile').set(auth(tokens.renter2))
      .send({ city: 'Delhi', role: 'admin', dlVerified: true });
    expect(res.status).toBe(200);
    expect(res.body.user.city).toBe('Delhi');
    expect(res.body.user.role).toBe('renter');
    expect(res.body.user.dlVerified).toBe(false);
  });
});

describe('Access control matrix (backend enforcement)', () => {
  test.each([
    ['get', '/api/auth/profile'],
    ['get', '/api/bookings/my-bookings'],
    ['get', '/api/admin/users'],
    ['get', '/api/vehicles/owner/my-vehicles'],
  ])('%s %s without a token -> 401', async (method, url) => {
    expect((await request(app)[method](url)).status).toBe(401);
  });

  test('renter and owner are forbidden from admin endpoints', async () => {
    for (const who of ['renter', 'owner']) {
      for (const url of ['/api/admin/dashboard', '/api/admin/users', '/api/admin/vehicles', '/api/admin/bookings']) {
        // eslint-disable-next-line no-await-in-loop
        const res = await request(app).get(url).set(auth(tokens[who]));
        expect(res.status).toBe(403);
      }
    }
  });

  test('admin can reach admin endpoints', async () => {
    const res = await request(app).get('/api/admin/dashboard').set(auth(tokens.admin));
    expect(res.status).toBe(200);
    expect(res.body).toHaveProperty('users');
  });

  test('renter cannot create vehicle listings', async () => {
    expect((await createVehicle(tokens.renter)).status).toBe(403);
  });

  test('a forged token is rejected', async () => {
    const res = await request(app).get('/api/auth/profile').set(auth(`${tokens.renter}x`));
    expect(res.status).toBe(401);
  });
});

describe('Vehicle listings and uploads', () => {
  test('owner creates a listing; it is hidden until an admin verifies the RC', async () => {
    const res = await createVehicle(tokens.owner);
    expect(res.status).toBe(201);
    expect(res.body.isVerified).toBe(false);
    expect(res.body.features).toEqual(['AC', 'GPS']);
    expect(res.body.images[0]).toMatch(/^\/uploads\/vehicles\/.+\.png$/);
    ids.vehicle = res.body._id;
    ids.rc = res.body.rcDocument;

    let list = await request(app).get('/api/vehicles');
    expect(list.body.vehicles.map((v) => v._id)).not.toContain(ids.vehicle);
    expect((await request(app).get(`/api/vehicles/${ids.vehicle}`)).status).toBe(404);

    expect((await request(app).put(`/api/admin/vehicles/${ids.vehicle}/verify`).set(auth(tokens.admin))).status).toBe(200);
    list = await request(app).get('/api/vehicles');
    expect(list.body.vehicles.map((v) => v._id)).toContain(ids.vehicle);
    expect(list.body).toMatchObject({ total: 1, page: 1, pages: 1 });
  });

  test('public vehicle detail does not expose the RC path or owner phone', async () => {
    const res = await request(app).get(`/api/vehicles/${ids.vehicle}`);
    expect(res.status).toBe(200);
    expect(res.body.rcDocument).toBeUndefined();
    expect(res.body.owner.phone).toBeUndefined();
    expect(res.body.bookedRanges).toEqual([]);
  });

  test('listing without an RC is rejected', async () => {
    expect((await createVehicle(tokens.owner, {}, { withRc: false })).status).toBe(400);
  });

  test('type/category mismatch is rejected server-side', async () => {
    const res = await createVehicle(tokens.owner, { type: 'two-wheeler', category: 'car' });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/does not match/);
  });

  test('a text file renamed to .png is rejected by the magic-byte check', async () => {
    const res = await createVehicle(tokens.owner, {}, { image: FAKE_PNG });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/not a valid/);
  });

  test('disallowed file types are rejected', async () => {
    const res = await createVehicle(tokens.owner, {}, { image: Buffer.from('GIF89a'), imageName: 'x.gif' });
    expect(res.status).toBe(400);
  });

  test('files over 5 MB are rejected', async () => {
    const big = Buffer.concat([PNG, Buffer.alloc(5 * 1024 * 1024 + 10)]);
    const res = await createVehicle(tokens.owner, {}, { image: big });
    expect(res.status).toBe(400);
    expect(res.body.message).toMatch(/5 MB/);
  });

  test('another owner cannot edit or delete the listing', async () => {
    expect((await request(app).put(`/api/vehicles/${ids.vehicle}`).set(auth(tokens.owner2)).send({ pricePerDay: 1 })).status).toBe(403);
    expect((await request(app).delete(`/api/vehicles/${ids.vehicle}`).set(auth(tokens.owner2))).status).toBe(403);
  });

  test('changing price keeps verification; changing the model resets it', async () => {
    let res = await request(app).put(`/api/vehicles/${ids.vehicle}`).set(auth(tokens.owner)).send({ pricePerDay: 1200 });
    expect(res.body.isVerified).toBe(true);
    res = await request(app).put(`/api/vehicles/${ids.vehicle}`).set(auth(tokens.owner)).send({ model: 'Dzire' });
    expect(res.body.isVerified).toBe(false);
    await request(app).put(`/api/admin/vehicles/${ids.vehicle}/verify`).set(auth(tokens.admin));
  });

  test('RC document is private: owner and admin only, via a link that expires', async () => {
    const url = `/api/files/${ids.rc}`;
    expect((await request(app).get(url)).status).toBe(401);
    expect((await request(app).get(url).set(auth(tokens.renter))).status).toBe(403);
    expect((await request(app).get(url).set(auth(tokens.admin))).status).toBe(200);
    const link = await request(app).get(url).set(auth(tokens.owner));
    expect(link.status).toBe(200);
    expect(link.body.url).toMatch(/^\/api\/files\/raw\/.+\?token=/);
    const file = await request(app).get(link.body.url);
    expect(file.status).toBe(200);
    expect(file.headers['content-type']).toMatch(/pdf/);
  });

  test('a download link cannot be reused for another file or without its token', async () => {
    const link = await request(app).get(`/api/files/${ids.rc}`).set(auth(tokens.owner));
    const token = link.body.url.split('token=')[1];
    expect((await request(app).get(link.body.url.split('?')[0])).status).toBe(403);
    expect((await request(app).get(`/api/files/raw/other-file.pdf?token=${token}`)).status).toBe(403);
  });

  test('path traversal in document names is refused', async () => {
    const res = await request(app).get('/api/files/documents/..%2F..%2Fpackage.json').set(auth(tokens.admin));
    expect([400, 404]).toContain(res.status);
  });
});

describe('Booking workflow', () => {
  test('renter without a verified licence cannot book', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tokens.renter))
      .send({ vehicleId: ids.vehicle, startDate: iso(2), endDate: iso(4) });
    expect(res.status).toBe(403);
  });

  test('renter uploads a DL and an admin verifies it', async () => {
    const up = await request(app).post('/api/auth/upload-dl').set(auth(tokens.renter)).attach('dl', PDF, 'dl.pdf');
    expect(up.status).toBe(200);
    expect(up.body.user.dlVerified).toBe(false);
    const link = await request(app).get(`/api/files/${up.body.user.drivingLicense}`).set(auth(tokens.renter));
    expect(link.status).toBe(200);
    expect((await request(app).get(link.body.url)).status).toBe(200);
    expect((await request(app).get(`/api/files/${up.body.user.drivingLicense}`).set(auth(tokens.owner))).status).toBe(403);

    expect((await request(app).put(`/api/admin/users/${ids.renter}/verify-dl`).set(auth(tokens.admin))).status).toBe(200);
    await User.updateOne({ _id: ids.renter2 }, { drivingLicense: 'documents/x.pdf', dlVerified: true });
  });

  test('price is computed by the server, not taken from the client', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tokens.renter))
      .send({ vehicleId: ids.vehicle, startDate: iso(0), endDate: iso(3), totalAmount: 1, message: 'hi' });
    expect(res.status).toBe(201);
    expect(res.body.totalDays).toBe(3);
    expect(res.body.totalAmount).toBe(3 * 1200);
    expect(res.body.status).toBe('pending');
    ids.booking = res.body._id;
  });

  test('owner cannot book their own vehicle', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tokens.owner))
      .send({ vehicleId: ids.vehicle, startDate: iso(10), endDate: iso(12) });
    expect([400, 403]).toContain(res.status);
  });

  test('invalid date ranges are rejected', async () => {
    const past = await request(app).post('/api/bookings').set(auth(tokens.renter))
      .send({ vehicleId: ids.vehicle, startDate: iso(-2), endDate: iso(1) });
    expect(past.status).toBe(400);
    const reversed = await request(app).post('/api/bookings').set(auth(tokens.renter))
      .send({ vehicleId: ids.vehicle, startDate: iso(5), endDate: iso(5) });
    expect(reversed.status).toBe(400);
  });

  test('duplicate pending request for the same dates is rejected', async () => {
    const res = await request(app).post('/api/bookings').set(auth(tokens.renter))
      .send({ vehicleId: ids.vehicle, startDate: iso(1), endDate: iso(2) });
    expect(res.status).toBe(409);
  });

  test('renter cannot approve their own request', async () => {
    const res = await request(app).put(`/api/bookings/${ids.booking}/status`).set(auth(tokens.renter)).send({ status: 'approved' });
    expect(res.status).toBe(400);
  });

  test('unrelated users cannot touch the booking', async () => {
    const res = await request(app).put(`/api/bookings/${ids.booking}/status`).set(auth(tokens.owner2)).send({ status: 'rejected' });
    expect(res.status).toBe(403);
  });

  test('approval auto-rejects overlapping pending requests and blocks new ones', async () => {
    const competing = await request(app).post('/api/bookings').set(auth(tokens.renter2))
      .send({ vehicleId: ids.vehicle, startDate: iso(2), endDate: iso(5) });
    expect(competing.status).toBe(201);

    const approve = await request(app).put(`/api/bookings/${ids.booking}/status`).set(auth(tokens.owner)).send({ status: 'approved' });
    expect(approve.status).toBe(200);
    expect(approve.body.booking.status).toBe('approved');
    expect(approve.body.autoRejected).toBe(1);

    const mine = await request(app).get('/api/bookings/my-bookings').set(auth(tokens.renter2));
    expect(mine.body.find((b) => b._id === competing.body._id).status).toBe('rejected');

    const clash = await request(app).post('/api/bookings').set(auth(tokens.renter2))
      .send({ vehicleId: ids.vehicle, startDate: iso(1), endDate: iso(2) });
    expect(clash.status).toBe(409);

    // Back-to-back is fine: return day = next pickup day.
    const adjacent = await request(app).post('/api/bookings').set(auth(tokens.renter2))
      .send({ vehicleId: ids.vehicle, startDate: iso(3), endDate: iso(4) });
    expect(adjacent.status).toBe(201);

    const detail = await request(app).get(`/api/vehicles/${ids.vehicle}`);
    expect(detail.body.bookedRanges).toHaveLength(1);
  });

  test('owner phone is revealed to the renter only after approval', async () => {
    await request(app).put('/api/auth/profile').set(auth(tokens.owner)).send({ phone: '9876543210' });
    const mine = await request(app).get('/api/bookings/my-bookings').set(auth(tokens.renter));
    expect(mine.body[0].owner.phone).toBe('9876543210');
    const other = await request(app).get('/api/bookings/my-bookings').set(auth(tokens.renter2));
    const pending = other.body.find((b) => b.status === 'pending');
    expect(pending.owner.phone).toBeUndefined();
  });

  test('cannot review before completion; can review once after', async () => {
    let res = await request(app).post(`/api/bookings/${ids.booking}/review`).set(auth(tokens.renter)).send({ rating: 5 });
    expect(res.status).toBe(400);

    res = await request(app).put(`/api/bookings/${ids.booking}/status`).set(auth(tokens.owner)).send({ status: 'completed' });
    expect(res.status).toBe(200);

    res = await request(app).post(`/api/bookings/${ids.booking}/review`).set(auth(tokens.renter)).send({ rating: 4, comment: 'Good' });
    expect(res.status).toBe(201);
    res = await request(app).post(`/api/bookings/${ids.booking}/review`).set(auth(tokens.renter)).send({ rating: 1 });
    expect(res.status).toBe(400);

    const v = await request(app).get(`/api/vehicles/${ids.vehicle}`);
    expect(v.body.rating).toBe(4);
    expect(v.body.totalRatings).toBe(1);
  });

  test('completed bookings are terminal', async () => {
    const res = await request(app).put(`/api/bookings/${ids.booking}/status`).set(auth(tokens.renter)).send({ status: 'cancelled' });
    expect(res.status).toBe(400);
  });

  test('deleting a vehicle rejects its pending requests and hides it', async () => {
    const res = await request(app).delete(`/api/vehicles/${ids.vehicle}`).set(auth(tokens.owner));
    expect(res.status).toBe(200);
    const mine = await request(app).get('/api/bookings/my-bookings').set(auth(tokens.renter2));
    expect(mine.body.every((b) => b.status !== 'pending')).toBe(true);
    expect((await request(app).get(`/api/vehicles/${ids.vehicle}`)).status).toBe(404);
  });
});

describe('Blocking', () => {
  test('a blocked user is locked out immediately, even with an unexpired token', async () => {
    expect((await request(app).get('/api/auth/profile').set(auth(tokens.renter2))).status).toBe(200);
    const block = await request(app).put(`/api/admin/users/${ids.renter2}/block`).set(auth(tokens.admin));
    expect(block.body.isBlocked).toBe(true);
    expect((await request(app).get('/api/auth/profile').set(auth(tokens.renter2))).status).toBe(403);
    const login = await request(app).post('/api/auth/login').send({ email: 'renter2@test.dev', password: PASSWORD });
    expect(login.status).toBe(403);
  });

  test('admins cannot be blocked', async () => {
    const admin = await User.findOne({ role: 'admin' });
    expect((await request(app).put(`/api/admin/users/${admin._id}/block`).set(auth(tokens.admin))).status).toBe(400);
  });
});
