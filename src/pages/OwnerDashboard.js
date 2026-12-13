import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaPlus, FaEdit, FaTrash, FaToggleOn, FaToggleOff, FaCar, FaStar } from 'react-icons/fa';
import api, { errorMessage } from '../utils/api';
import { assetUrl } from '../utils/assets';
import { formatINR } from '../utils/booking';
import './Dashboard.css';

export default function OwnerDashboard() {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState(null);

  useEffect(() => {
    api.get('/vehicles/owner/my-vehicles')
      .then((r) => setVehicles(r.data))
      .catch((err) => setError(errorMessage(err, 'Could not load your vehicles')))
      .finally(() => setLoading(false));
  }, []);

  // Optimistic update: flip the switch immediately, roll back if the server refuses.
  const toggleAvailability = async (id, current) => {
    setBusyId(id);
    setVehicles((prev) => prev.map((v) => (v._id === id ? { ...v, isAvailable: !current } : v)));
    try {
      await api.put(`/vehicles/${id}`, { isAvailable: !current });
      toast.success(`Now ${!current ? 'accepting' : 'not accepting'} new bookings`);
    } catch (err) {
      setVehicles((prev) => prev.map((v) => (v._id === id ? { ...v, isAvailable: current } : v)));
      toast.error(errorMessage(err, 'Failed to update'));
    } finally {
      setBusyId(null);
    }
  };

  const deleteVehicle = async (v) => {
    if (!window.confirm(`Delete ${v.brand} ${v.model}? Pending requests for it will be rejected.`)) return;
    try {
      await api.delete(`/vehicles/${v._id}`);
      setVehicles((prev) => prev.filter((x) => x._id !== v._id));
      toast.success('Vehicle deleted');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to delete')); // e.g. 409 when it has upcoming approved bookings
    }
  };

  if (loading) return <div className="loading-center"><div className="spinner"></div></div>;

  const pendingTotal = vehicles.reduce((n, v) => n + (v.pendingRequests || 0), 0);

  return (
    <div className="container dashboard-page">
      <div className="dash-header">
        <div><h1>My Fleet</h1><p>{vehicles.length} vehicle{vehicles.length !== 1 ? 's' : ''} listed</p></div>
        <Link to="/owner/add-vehicle" className="btn btn-primary"><FaPlus /> Add Vehicle</Link>
      </div>

      {error && <div className="notice notice-danger">{error}</div>}
      {pendingTotal > 0 && (
        <div className="notice notice-info">
          You have {pendingTotal} pending booking request{pendingTotal > 1 ? 's' : ''}. <Link to="/owner/requests">Review them</Link>.
        </div>
      )}

      {vehicles.length === 0 && !error ? (
        <div className="empty-state">
          <FaCar size={48} color="var(--mid)" />
          <h3>No vehicles listed yet</h3>
          <p>Start earning by listing your vehicle</p>
          <Link to="/owner/add-vehicle" className="btn btn-primary"><FaPlus /> Add Your First Vehicle</Link>
        </div>
      ) : (
        <div className="vehicles-table-wrap card">
          <table className="vehicles-table">
            <thead>
              <tr>
                <th>Vehicle</th>
                <th>Type</th>
                <th>Price/Day</th>
                <th>City</th>
                <th>Rating</th>
                <th>Status</th>
                <th>Bookings</th>
                <th>Actions</th>
              </tr>
            </thead>
            <tbody>
              {vehicles.map((v) => (
                <tr key={v._id}>
                  <td>
                    <div className="table-vehicle">
                      <div className="tv-img">
                        {v.images?.[0] ? <img src={assetUrl(v.images[0])} alt="" /> : <FaCar />}
                      </div>
                      <div>
                        <strong>{v.brand} {v.model}</strong>
                        <span>{v.year}{v.pendingRequests > 0 ? ` · ${v.pendingRequests} pending` : ''}</span>
                      </div>
                    </div>
                  </td>
                  <td><span className="badge badge-info" style={{ textTransform: 'capitalize' }}>{v.category}</span></td>
                  <td><strong style={{ color: 'var(--primary)' }}>{formatINR(v.pricePerDay)}</strong></td>
                  <td>{v.city}</td>
                  <td>{v.totalRatings > 0 ? <><FaStar color="#f59e0b" /> {v.rating.toFixed(1)}</> : '—'}</td>
                  <td>
                    {!v.isActive
                      ? <span className="badge badge-danger" title="Deactivated by admin">Deactivated</span>
                      : v.isVerified
                        ? <span className="badge badge-success">Verified</span>
                        : <span className="badge badge-warning" title="Hidden from renters until an admin verifies the RC">Pending verification</span>}
                  </td>
                  <td>
                    <button className={`toggle-btn ${v.isAvailable ? 'on' : 'off'}`} disabled={busyId === v._id}
                      onClick={() => toggleAvailability(v._id, v.isAvailable)}>
                      {v.isAvailable ? <><FaToggleOn /> Open</> : <><FaToggleOff /> Paused</>}
                    </button>
                  </td>
                  <td>
                    <div className="table-actions">
                      <Link to={`/vehicles/${v._id}`} className="btn btn-outline btn-sm">View</Link>
                      <Link to={`/owner/edit-vehicle/${v._id}`} className="btn btn-outline btn-sm" aria-label="Edit"><FaEdit /></Link>
                      <button className="btn btn-danger btn-sm" aria-label="Delete" onClick={() => deleteVehicle(v)}><FaTrash /></button>
                    </div>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <div className="quick-links">
        <Link to="/owner/requests" className="qlink-card card">
          <h3>Booking Requests</h3>
          <p>View and manage rental requests from renters</p>
          <span className="btn btn-outline btn-sm" style={{ marginTop: 12 }}>View Requests →</span>
        </Link>
        <Link to="/owner/add-vehicle" className="qlink-card card">
          <h3>Add Vehicle</h3>
          <p>List a new vehicle and start earning</p>
          <span className="btn btn-primary btn-sm" style={{ marginTop: 12 }}>Add Vehicle →</span>
        </Link>
      </div>
    </div>
  );
}
