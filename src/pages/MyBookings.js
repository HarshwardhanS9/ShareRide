import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaCalendarAlt, FaCar, FaMapMarkerAlt, FaStar } from 'react-icons/fa';
import api, { errorMessage } from '../utils/api';
import { vehicleImage } from '../utils/assets';
import { STATUS_BADGE, formatDate, formatINR, hasStarted } from '../utils/booking';
import './Bookings.css';

function ReviewForm({ booking, onDone }) {
  const [rating, setRating] = useState(0);
  const [comment, setComment] = useState('');
  const [saving, setSaving] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    if (!rating) return toast.error('Choose a rating');
    setSaving(true);
    try {
      await api.post(`/bookings/${booking._id}/review`, { rating, comment });
      toast.success('Thanks for your review!');
      onDone();
    } catch (err) {
      toast.error(errorMessage(err, 'Could not save review'));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={submit} style={{ borderTop: '1px solid #f1f5f9', paddingTop: 10 }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
        <span style={{ fontSize: '0.85rem', color: 'var(--mid)' }}>Rate this trip:</span>
        {[1, 2, 3, 4, 5].map((n) => (
          <button type="button" key={n} className={`star-btn ${n <= rating ? 'on' : ''}`} aria-label={`${n} star`} onClick={() => setRating(n)}>
            <FaStar />
          </button>
        ))}
      </div>
      <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>
        <input className="form-control" placeholder="Optional comment" maxLength={1000} value={comment} onChange={(e) => setComment(e.target.value)} />
        <button type="submit" className="btn btn-primary btn-sm" disabled={saving}>Submit</button>
      </div>
    </form>
  );
}

export default function MyBookings() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reviewing, setReviewing] = useState(null);

  useEffect(() => {
    api.get('/bookings/my-bookings')
      .then((r) => setBookings(r.data))
      .catch((err) => setError(errorMessage(err, 'Could not load your bookings')))
      .finally(() => setLoading(false));
  }, []);

  const handleCancel = async (id) => {
    if (!window.confirm('Cancel this booking?')) return;
    try {
      await api.put(`/bookings/${id}/status`, { status: 'cancelled' });
      setBookings((prev) => prev.map((b) => (b._id === id ? { ...b, status: 'cancelled' } : b)));
      toast.success('Booking cancelled');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to cancel'));
    }
  };

  const markReviewed = (id) => {
    setBookings((prev) => prev.map((b) => (b._id === id ? { ...b, reviewed: true } : b)));
    setReviewing(null);
  };

  if (loading) return <div className="loading-center"><div className="spinner"></div></div>;

  return (
    <div className="container bookings-page">
      <div className="page-header">
        <h1>My Bookings</h1>
        <p>{bookings.length} total booking{bookings.length !== 1 ? 's' : ''}</p>
      </div>
      {error && <div className="notice notice-danger">{error}</div>}
      {bookings.length === 0 && !error ? (
        <div className="empty-state">
          <FaCar size={48} color="var(--mid)" />
          <h3>No bookings yet</h3>
          <p>Find and book your first vehicle</p>
          <Link to="/vehicles" className="btn btn-primary">Browse Vehicles</Link>
        </div>
      ) : (
        <div className="bookings-list">
          {bookings.map((b) => {
            const canCancel = b.status === 'pending' || (b.status === 'approved' && !hasStarted(b.startDate));
            const lastNote = [...(b.statusHistory || [])].reverse().find((h) => h.note)?.note;
            return (
              <div key={b._id} className="booking-item card">
                <div className="booking-vehicle-img">
                  <img src={vehicleImage(b.vehicle)} alt="" />
                </div>
                <div className="booking-details">
                  <div className="booking-top">
                    <div>
                      <h3>{b.vehicle?.brand} {b.vehicle?.model}</h3>
                      <p className="booking-vehicle-sub">{b.vehicle?.name}</p>
                    </div>
                    <span className={`badge badge-${STATUS_BADGE[b.status] || 'mid'}`} style={{ textTransform: 'capitalize', height: 'fit-content' }}>
                      {b.status}
                    </span>
                  </div>
                  <div className="booking-meta">
                    <span><FaCalendarAlt /> {formatDate(b.startDate)} → {formatDate(b.endDate)}</span>
                    <span><FaMapMarkerAlt /> {b.pickupLocation}</span>
                  </div>
                  {lastNote && b.status === 'rejected' && <div className="booking-owner">Note: {lastNote}</div>}
                  <div className="booking-footer">
                    <div className="booking-price">
                      <span>{formatINR(b.totalAmount)}</span>
                      <span className="days-label">{b.totalDays} day{b.totalDays !== 1 ? 's' : ''}</span>
                    </div>
                    <div className="booking-owner">
                      Owner: <strong>{b.owner?.name}</strong>
                      {b.owner?.phone ? ` · ${b.owner.phone}` : b.status === 'pending' ? ' · contact shared after approval' : ''}
                    </div>
                    <div className="booking-actions">
                      {b.vehicle?._id && <Link to={`/vehicles/${b.vehicle._id}`} className="btn btn-outline btn-sm">View Vehicle</Link>}
                      {canCancel && <button className="btn btn-danger btn-sm" onClick={() => handleCancel(b._id)}>Cancel</button>}
                      {b.status === 'completed' && !b.reviewed && reviewing !== b._id && (
                        <button className="btn btn-primary btn-sm" onClick={() => setReviewing(b._id)}><FaStar /> Review</button>
                      )}
                    </div>
                  </div>
                  {reviewing === b._id && <ReviewForm booking={b} onDone={() => markReviewed(b._id)} />}
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
