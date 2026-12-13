import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaMapMarkerAlt, FaGasPump, FaCog, FaCheckCircle, FaCalendarAlt, FaUser, FaPhone, FaStar } from 'react-icons/fa';
import { useAuth } from '../context/AuthContext';
import api, { errorMessage } from '../utils/api';
import { vehicleImage } from '../utils/assets';
import { calcDays, overlapsAny, todayISO, formatDate, formatINR } from '../utils/booking';
import './VehicleDetail.css';

const MAX_DAYS = 30;

function Stars({ value }) {
  return (
    <span className="stars" aria-label={`${value} out of 5`}>
      {[1, 2, 3, 4, 5].map((n) => <FaStar key={n} style={{ opacity: n <= Math.round(value) ? 1 : 0.25 }} />)}
    </span>
  );
}

export default function VehicleDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const [vehicle, setVehicle] = useState(null);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState({ startDate: '', endDate: '', message: '' });
  const [bookingLoading, setBookingLoading] = useState(false);
  const [activeImg, setActiveImg] = useState(0);

  useEffect(() => {
    setLoading(true);
    api.get(`/vehicles/${id}`)
      .then((r) => setVehicle(r.data))
      .catch(() => setVehicle(null))
      .finally(() => setLoading(false));
    api.get(`/vehicles/${id}/reviews`).then((r) => setReviews(r.data)).catch(() => {});
  }, [id]);

  if (loading) return <div className="loading-center"><div className="spinner"></div></div>;
  if (!vehicle) {
    return (
      <div className="container empty-state">
        <h3>Vehicle not found</h3>
        <p>It may have been removed or is awaiting verification.</p>
        <Link to="/vehicles" className="btn btn-primary">Browse vehicles</Link>
      </div>
    );
  }

  const isOwner = user && vehicle.owner?._id === user._id;
  const days = calcDays(booking.startDate, booking.endDate);
  const clash = overlapsAny(booking.startDate, booking.endDate, vehicle.bookedRanges);
  const today = todayISO();

  // Why the user can't book (if they can't). Mirrors the server's checks for a clear message upfront.
  let blocker = null;
  if (!vehicle.isVerified) blocker = 'This listing is awaiting admin verification.';
  else if (!vehicle.isAvailable) blocker = 'The owner is not accepting bookings for this vehicle right now.';
  else if (isOwner) blocker = 'This is your vehicle - you cannot book it.';
  else if (user?.role === 'admin') blocker = 'Admin accounts cannot make bookings.';

  const handleBook = async (e) => {
    e.preventDefault();
    if (!user) {
      navigate('/login', { state: { from: location.pathname } });
      return;
    }
    if (days < 1) return toast.error('End date must be after the start date');
    if (days > MAX_DAYS) return toast.error(`A booking can be at most ${MAX_DAYS} days`);
    if (clash) return toast.error('Those dates overlap an existing booking');
    setBookingLoading(true);
    try {
      await api.post('/bookings', { vehicleId: id, ...booking });
      toast.success('Booking request sent to the owner');
      navigate('/my-bookings');
    } catch (err) {
      toast.error(errorMessage(err, 'Booking failed'));
    } finally {
      setBookingLoading(false);
    }
  };

  const imgCount = Math.max(1, vehicle.images?.length || 0);

  return (
    <div className="vdetail-page container">
      <div className="vdetail-grid">
        <div className="vdetail-left">
          <div className="vdetail-gallery">
            <img src={vehicleImage(vehicle, activeImg)} alt={`${vehicle.brand} ${vehicle.model}`} className="vdetail-main-img" />
            {imgCount > 1 && (
              <div className="vdetail-thumbs">
                {vehicle.images.map((img, i) => (
                  <img key={img} src={vehicleImage(vehicle, i)} alt={`${vehicle.brand} ${vehicle.model}, view ${i + 1}`}
                    className={`vdetail-thumb ${i === activeImg ? 'active' : ''}`} onClick={() => setActiveImg(i)} />
                ))}
              </div>
            )}
          </div>

          <div className="vdetail-info">
            <div className="vdetail-title-row">
              <div>
                <h1 className="vdetail-title">{vehicle.brand} {vehicle.model}</h1>
                <p className="vdetail-sub">{vehicle.name} · {vehicle.year}</p>
                {vehicle.totalRatings > 0 && (
                  <p className="vdetail-sub"><Stars value={vehicle.rating} /> {vehicle.rating.toFixed(1)} ({vehicle.totalRatings} review{vehicle.totalRatings > 1 ? 's' : ''})</p>
                )}
              </div>
              <div className="vdetail-price">
                <span className="vd-price-amt">{formatINR(vehicle.pricePerDay)}</span>
                <span className="vd-price-label">/day</span>
              </div>
            </div>

            <div className="vdetail-badges">
              <span className="badge badge-info">{vehicle.type}</span>
              <span className="badge badge-mid">{vehicle.category}</span>
              {vehicle.isVerified
                ? <span className="badge badge-success"><FaCheckCircle /> Verified</span>
                : <span className="badge badge-warning">Pending verification</span>}
              {vehicle.isAvailable ? <span className="badge badge-success">Accepting bookings</span> : <span className="badge badge-danger">Not available</span>}
            </div>

            <div className="vdetail-specs">
              <div className="spec-item"><FaMapMarkerAlt /><div><span>Location</span><strong>{vehicle.location}, {vehicle.city}</strong></div></div>
              <div className="spec-item"><FaGasPump /><div><span>Fuel</span><strong>{vehicle.fuelType}</strong></div></div>
              <div className="spec-item"><FaCog /><div><span>Transmission</span><strong>{vehicle.transmission}</strong></div></div>
              <div className="spec-item"><FaUser /><div><span>Seats</span><strong>{vehicle.seats}</strong></div></div>
            </div>

            {vehicle.description && (
              <div className="vdetail-desc">
                <h3>About this vehicle</h3>
                <p>{vehicle.description}</p>
              </div>
            )}

            {vehicle.features?.length > 0 && (
              <div className="vdetail-features">
                <h3>Features</h3>
                <div className="features-list">
                  {vehicle.features.map((f) => <span key={f} className="feature-tag"><FaCheckCircle />{f}</span>)}
                </div>
              </div>
            )}

            <div className="owner-card">
              <div className="owner-avatar">{vehicle.owner?.name?.[0]?.toUpperCase()}</div>
              <div>
                <strong>{vehicle.owner?.name}</strong>
                <p>{vehicle.owner?.city}</p>
                {vehicle.owner?.isVerified && <span className="badge badge-success" style={{ fontSize: '0.7rem' }}><FaCheckCircle /> Verified Owner</span>}
              </div>
              {vehicle.owner?.phone && !isOwner && (
                <a href={`tel:${vehicle.owner.phone}`} className="btn btn-outline btn-sm" style={{ marginLeft: 'auto' }}>
                  <FaPhone /> Call
                </a>
              )}
            </div>

            <div className="vdetail-desc" style={{ marginTop: 24 }}>
              <h3>Reviews</h3>
              {reviews.length === 0 ? (
                <p>No reviews yet. Only renters who complete a trip can leave one.</p>
              ) : (
                reviews.map((r) => (
                  <div key={r._id} style={{ borderTop: '1px solid #f1f5f9', padding: '12px 0' }}>
                    <strong style={{ fontSize: '0.9rem' }}>{r.renter?.name}</strong> <Stars value={r.rating} />
                    <span style={{ color: 'var(--mid)', fontSize: '0.78rem', marginLeft: 8 }}>{formatDate(r.createdAt)}</span>
                    {r.comment && <p style={{ margin: '4px 0 0' }}>{r.comment}</p>}
                  </div>
                ))
              )}
            </div>
          </div>
        </div>

        <div className="vdetail-right">
          <div className="booking-card card">
            <h3 className="booking-title">Book This Vehicle</h3>

            {vehicle.bookedRanges?.length > 0 && (
              <div className="notice notice-info">
                <strong>Already booked:</strong>
                {vehicle.bookedRanges.map((r) => (
                  <div key={r.startDate}>{formatDate(r.startDate)} → {formatDate(r.endDate)} (return day free)</div>
                ))}
              </div>
            )}

            {blocker ? (
              <div className="not-avail">{blocker}</div>
            ) : (
              <form onSubmit={handleBook}>
                {user && !user.dlVerified && (
                  <div className="notice notice-warning">
                    {user.drivingLicense
                      ? 'Your driving licence is awaiting admin verification. You can book once it is verified.'
                      : <>You need a verified driving licence to book. <Link to="/profile">Upload it on your profile</Link>.</>}
                  </div>
                )}
                <div className="form-group">
                  <label htmlFor="start"><FaCalendarAlt /> Pick-up date</label>
                  <input id="start" type="date" className="form-control" min={today}
                    value={booking.startDate}
                    onChange={(e) => setBooking({ ...booking, startDate: e.target.value, endDate: booking.endDate && booking.endDate <= e.target.value ? '' : booking.endDate })}
                    required />
                </div>
                <div className="form-group">
                  <label htmlFor="end"><FaCalendarAlt /> Return date</label>
                  <input id="end" type="date" className="form-control" min={booking.startDate || today}
                    value={booking.endDate} onChange={(e) => setBooking({ ...booking, endDate: e.target.value })} required />
                </div>
                {clash && <div className="notice notice-danger">These dates overlap a booking from {formatDate(clash.startDate)} to {formatDate(clash.endDate)}.</div>}
                {days > MAX_DAYS && <div className="notice notice-danger">Maximum booking length is {MAX_DAYS} days.</div>}
                {days > 0 && (
                  <div className="price-summary">
                    <div className="price-row"><span>{formatINR(vehicle.pricePerDay)} × {days} day{days > 1 ? 's' : ''}</span><span>{formatINR(vehicle.pricePerDay * days)}</span></div>
                    <div className="price-row total"><span>Total</span><span>{formatINR(vehicle.pricePerDay * days)}</span></div>
                  </div>
                )}
                <div className="form-group">
                  <label htmlFor="msg">Message to Owner (optional)</label>
                  <textarea id="msg" className="form-control" rows={3} maxLength={500} placeholder="Any specific requirements..."
                    value={booking.message} onChange={(e) => setBooking({ ...booking, message: e.target.value })} />
                </div>
                <button type="submit" className="btn btn-primary btn-block btn-lg"
                  disabled={bookingLoading || Boolean(clash) || (user && !user.dlVerified)}>
                  {bookingLoading ? 'Sending Request...' : user ? 'Request to Book' : 'Login to Book'}
                </button>
                <p className="book-login-hint">No payment is taken now. The owner approves or declines your request.</p>
              </form>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
