# ShareRide: Peer-to-Peer Vehicle Rental Platform

A MERN-stack web application where vehicle owners and rental agencies list two- and four-wheelers, renters request bookings for date ranges, and an admin verifies documents (driving licences and RCs) before anyone can transact.

**Stack:** React 18 · React Router v6 · Context API · Axios · Node.js · Express 4 · MongoDB / Mongoose 8 · JWT · bcrypt · Multer · Jest · Supertest

---

## Quick start (no database install needed)

Requires Node.js 18 or later.

```bash
npm run setup      # installs client and server dependencies
npm run dev        # starts the API on :5000 and React on :3000
```

Open http://localhost:3000. Without a `MONGO_URI`, the API starts a throw-away **in-memory MongoDB** and seeds demo data. The data resets every restart. The first run downloads a MongoDB binary (about 100 MB).

| Role   | Email                       | Password    |
|--------|-----------------------------|-------------|
| Admin  | `admin@shareride.test`      | `Demo@1234` |
| Owner  | `owner@shareride.test`      | `Demo@1234` |
| Agency | `agency@shareride.test`     | `Demo@1234` |
| Renter (DL verified) | `renter@shareride.test` | `Demo@1234` |
| Renter (no DL)       | `newrenter@shareride.test` | `Demo@1234` |

### Using a real database

```bash
cp server/.env.example server/.env
# set MONGO_URI (local MongoDB or MongoDB Atlas) and a long random JWT_SECRET
npm --prefix server run seed   # optional: WIPES the database and loads demo data
npm run dev
```

### Tests

```bash
npm run test:all          # server (70 tests) + client (12 tests)
npm --prefix server test  # API integration + booking-rule unit tests
npm run test:ci           # React tests
```

---

## Features

| Area | What it does |
|---|---|
| Auth | Register as renter / owner / agency (never admin), JWT (30-day), bcrypt (12 rounds), rate-limited login, change password |
| Roles | Route guards in React (UX) **and** `protect` + `authorize` middleware on every API route (security). Blocked users are rejected on their next request, even with a valid token. |
| Listings | Create / edit / soft-delete, up to 5 photos, mandatory RC upload, type ↔ category validated on the server too |
| Verification | Listings are hidden until an admin views the RC and verifies it. Renters need an admin-verified DL to book. Admin can reject a DL with a reason. |
| Discovery | Search, city, type, category, price range, sort (newest / price / rating), server-side pagination, URL-synced filters |
| Booking | Server-computed price, **date-conflict detection**, explicit state machine, auto-decline of overlapping requests on approval, audit trail (`statusHistory`) |
| Reviews | Only after a completed booking, one per booking; vehicle rating is aggregated |
| Privacy | DL/RC files are served only to their owner or an admin; owner phone shown to a renter only after approval |
| Uploads | 5 MB limit, JPEG/PNG/PDF allow-list, **magic-byte check** (rejects a renamed `.exe`), random filenames |

### Booking state machine

```
pending ──approve (owner)──▶ approved ──complete (owner, on/after start)──▶ completed
   │                            │
   ├─reject (owner)──▶ rejected └─cancel (renter before start | owner | admin)──▶ cancelled
   └─cancel (renter | admin)──▶ cancelled
```

Dates are date-only and the end date is exclusive. A booking for 10–12 Dec is 2 days, and another booking may start on 12 Dec. Rules live in [server/src/utils/bookingRules.js](server/src/utils/bookingRules.js) as pure functions with unit tests.

---

## Architecture

```
React SPA (:3000) ──/api proxy──▶ Express REST API (:5000) ──Mongoose──▶ MongoDB
                                   ├─ routes/index.js      (routing + role checks)
                                   ├─ middleware/          (auth, upload, errors)
                                   ├─ controllers/         (request handling)
                                   ├─ utils/bookingRules   (pure domain logic)
                                   └─ models/              (User, Vehicle, Booking, Review)
```

In production (`NODE_ENV=production`), Express can also serve the React `build/` folder from a single server. On Vercel, the React build is served as static files and Express runs as one serverless function ([api/index.js](api/index.js)).

### API

| Method | Endpoint | Access |
|---|---|---|
| POST | `/api/auth/register`, `/api/auth/login` | Public |
| GET/PUT | `/api/auth/profile` | Signed in |
| PUT | `/api/auth/password` | Signed in |
| POST | `/api/auth/upload-dl` | Signed in |
| GET | `/api/vehicles` (paginated), `/api/vehicles/:id`, `/api/vehicles/:id/reviews` | Public |
| POST | `/api/vehicles` | Owner / Agency / Admin |
| PUT/DELETE | `/api/vehicles/:id` | Vehicle's owner or Admin |
| GET | `/api/vehicles/owner/my-vehicles` | Owner / Agency / Admin |
| POST | `/api/bookings` | Renter / Owner / Agency (not their own vehicle) |
| GET | `/api/bookings/my-bookings` | Signed in |
| GET | `/api/bookings/owner-requests` | Owner / Agency / Admin |
| PUT | `/api/bookings/:id/status` | Booking's renter / owner, or Admin (rules per transition) |
| POST | `/api/bookings/:id/review` | Booking's renter, after completion |
| GET | `/api/admin/dashboard`, `/users`, `/vehicles`, `/bookings` | Admin |
| PUT | `/api/admin/users/:id/block`, `/verify-dl`, `/reject-dl` | Admin |
| PUT | `/api/admin/vehicles/:id/verify`, `/toggle` | Admin |
| GET | `/api/files/documents/:file` | Document owner or Admin |
| GET | `/api/stats` | Public |

---

## Deploying to Vercel

1. **Database.** Create a free MongoDB Atlas cluster and a database user. Under *Network Access*, allow `0.0.0.0/0`: Vercel has no fixed IPs. Copy the connection string.
2. **File storage.** Create a free Cloudinary account and copy the *API environment variable* (`cloudinary://...`). Vercel's filesystem is read-only, so uploads go to Cloudinary. Driving licences and RCs are stored as `authenticated` assets, reachable only through 5-minute signed links that the API issues after checking permissions.
3. **Import the GitHub repo in Vercel** (Framework preset: *Create React App*; [vercel.json](vercel.json) sets the rest) and add these environment variables:

   | Name | Value |
   |---|---|
   | `MONGO_URI` | Atlas connection string |
   | `JWT_SECRET` | `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
   | `CLOUDINARY_URL` | `cloudinary://<key>:<secret>@<cloud>` |
   | `CLIENT_ORIGIN` | your Vercel URL, e.g. `https://shareride.vercel.app` |

4. **Demo data (optional).** Put the same `MONGO_URI` and `CLOUDINARY_URL` in `server/.env` locally and run `npm --prefix server run seed`. This **wipes** that database first.

## Known limitations

- **No payments.** Out of scope; bookings are requests, and payment is settled offline.
- **Concurrent approvals.** Each booking's transition is atomic, and a double click or a renter cancelling while the owner approves is handled. Two *different* overlapping bookings approved in the same millisecond could both succeed. A MongoDB transaction (which needs a replica set) or a per-vehicle lock would close this.
- **No email or in-app notifications.** Users see status changes when they open the app.
- **Tokens in `localStorage`** are readable by any XSS on the page. An httpOnly cookie with CSRF protection is the stronger option.
- **Upload size on Vercel.** Vercel rejects request bodies over 4.5 MB, so photos are resized in the browser and PDFs are capped at 2 MB. Direct browser-to-Cloudinary signed uploads would remove this limit.
- **Text search** uses regex (substring match), which is fine at this scale but not indexed for large datasets.
