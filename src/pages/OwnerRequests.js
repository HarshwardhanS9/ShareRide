import React, { useCallback, useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaCalendarAlt, FaUser, FaCheckCircle, FaTimes, FaIdCard } from 'react-icons/fa';
import api, { errorMessage } from '../utils/api';
import { vehicleImage } from '../utils/assets';
import { BOOKING_STATUSES, STATUS_BADGE, formatDate, formatINR, hasStarted } from '../utils/booking';
import './Bookings.css';
import './OwnerRequests.css';

const CONFIRM = {
  approved: 'Approve this booking? Other pending requests for overlapping dates will be declined automatically.',
  rejected: 'Decline this booking request?',
  cancelled: 'Cancel this approved booking? The renter will see it as cancelled.',
  completed: 'Mark this rental as completed (vehicle returned)?',
};

export default function OwnerRequests() {
  const [bookings, setBookings] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [filter, setFilter] = useState('pending');
  const [busyId, setBusyId] = useState(null);

  const load = useCallback(() => {
    return api.get('/bookings/owner-requests')
      .then((r) => { setBookings(r.data); setError(''); })
      .catch((err) => setError(errorMessage(err, 'Could not load requests')))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => { load(); }, [load]);

  const updateStatus = async (id, status) => {
    if (!window.confirm(CONFIRM[status])) return;
    setBusyId(id);
    try {
      const { data } = await api.put(`/bookings/${id}/status`, { status });
      toast.success(`Booking ${status}${data.autoRejected ? ` · ${data.autoRejected} overlapping request(s) declined` : ''}`);
      // Approval can change other bookings too, so reload rather than patching one row.
      await load();
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to update'));
      load();
    } finally {
      setBusyId(null);
    }
  };

  const count = (s) => bookings.filter((b) => b.status === s).length;
  const filtered = filter === 'all' ? bookings : bookings.filter((b) => b.status === filter);

  if (loading) return <div className="loading-center"><div className="spinner"></div></div>;

  return (
    <div className="container bookings-page">
      <div className="page-header">
        <h1>Booking Requests</h1>
        <p>{bookings.length} total request{bookings.length !== 1 ? 's' : ''}</p>
      </div>

      {error && <div className="notice notice-danger">{error}</div>}

      <div className="filter-tabs">
        {['all', ...BOOKING_STATUSES].map((f) => (
          <button key={f} className={`filter-tab ${filter === f ? 'active' : ''}`} onClick={() => setFilter(f)}>
            {f.charAt(0).toUpperCase() + f.slice(1)}
            {f !== 'all' && count(f) > 0 && <span className="tab-count">{count(f)}</span>}
          </button>
        ))}
      </div>

      {filtered.length === 0 ? (
        <div className="empty-state">
          <h3>No {filter !== 'all' ? filter : ''} requests</h3>
          <p>Booking requests from renters will appear here</p>
        </div>
      ) : (
        <div className="bookings-list">
          {filtered.map((b) => {
            const started = hasStarted(b.startDate);
            const busy = busyId === b._id;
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

                  <div className="renter-info">
                    <FaUser />
                    <strong>{b.renter?.name}</strong>
                    <span>{b.renter?.email}</span>
                    {b.renter?.phone && <span>{b.renter.phone}</span>}
                    {b.renter?.dlVerified
                      ? <span className="badge badge-success" style={{ fontSize: '0.72rem' }}><FaIdCard /> DL Verified</span>
                      : b.renter?.hasDrivingLicense
                        ? <span className="badge badge-warning" style={{ fontSize: '0.72rem' }}>DL Pending</span>
                        : <span className="badge badge-danger" style={{ fontSize: '0.72rem' }}>No DL</span>}
                  </div>

                  <div className="booking-meta">
                    <span><FaCalendarAlt /> {formatDate(b.startDate)} → {formatDate(b.endDate)}</span>
                    <span>{b.totalDays} day{b.totalDays !== 1 ? 's' : ''}</span>
                    <span>Requested {formatDate(b.createdAt)}</span>
                  </div>

                  {b.message && <div className="renter-message">"{b.message}"</div>}

                  <div className="booking-footer">
                    <div className="booking-price">
                      <span>{formatINR(b.totalAmount)}</span>
                      <span className="days-label">{formatINR(b.pricePerDay)}/day</span>
                    </div>
                    {b.status === 'pending' && (
                      <div className="booking-actions">
                        <button className="btn btn-success btn-sm" disabled={busy} onClick={() => updateStatus(b._id, 'approved')}>
                          <FaCheckCircle /> Approve
                        </button>
                        <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => updateStatus(b._id, 'rejected')}>
                          <FaTimes /> Decline
                        </button>
                      </div>
                    )}
                    {b.status === 'approved' && (
                      <div className="booking-actions">
                        <button className="btn btn-outline btn-sm" disabled={busy || !started}
                          title={started ? '' : 'Available once the rental has started'}
                          onClick={() => updateStatus(b._id, 'completed')}>
                          Mark Completed
                        </button>
                        <button className="btn btn-danger btn-sm" disabled={busy} onClick={() => updateStatus(b._id, 'cancelled')}>
                          Cancel
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
