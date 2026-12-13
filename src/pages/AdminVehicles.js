import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaCheckCircle, FaBan, FaSearch, FaEye, FaCar } from 'react-icons/fa';
import api, { errorMessage } from '../utils/api';
import { assetUrl, openDocument } from '../utils/assets';
import { formatINR } from '../utils/booking';
import './Dashboard.css';
import './AdminPages.css';

export default function AdminVehicles() {
  const [vehicles, setVehicles] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [onlyPending, setOnlyPending] = useState(false);

  useEffect(() => {
    api.get('/admin/vehicles')
      .then((r) => setVehicles(r.data))
      .catch((err) => setError(errorMessage(err, 'Could not load vehicles')))
      .finally(() => setLoading(false));
  }, []);

  const verifyVehicle = async (id) => {
    try {
      await api.put(`/admin/vehicles/${id}/verify`);
      setVehicles((prev) => prev.map((v) => (v._id === id ? { ...v, isVerified: true } : v)));
      toast.success('Vehicle verified - now visible to renters');
    } catch (err) { toast.error(errorMessage(err, 'Failed')); }
  };

  const toggleVehicle = async (id) => {
    try {
      const { data } = await api.put(`/admin/vehicles/${id}/toggle`);
      setVehicles((prev) => prev.map((v) => (v._id === id ? { ...v, isActive: data.isActive } : v)));
      toast.success(data.message);
    } catch (err) { toast.error(errorMessage(err, 'Failed')); }
  };

  const viewRC = (v) => openDocument(v.rcDocument).catch((err) => toast.error(errorMessage(err, 'Could not open file')));

  const q = search.toLowerCase();
  const filtered = vehicles.filter((v) =>
    (!onlyPending || !v.isVerified) &&
    [v.name, v.brand, v.model, v.city, v.owner?.name].some((f) => f?.toLowerCase().includes(q))
  );

  if (loading) return <div className="loading-center"><div className="spinner"></div></div>;

  return (
    <div className="container dashboard-page">
      <div className="dash-header">
        <div><h1>Manage Vehicles</h1><p>{vehicles.length} total · {vehicles.filter((v) => !v.isVerified).length} awaiting verification</p></div>
      </div>
      {error && <div className="notice notice-danger">{error}</div>}
      <div className="admin-filters">
        <div className="admin-search">
          <FaSearch />
          <input className="form-control" aria-label="Search vehicles" placeholder="Search by name, brand, city, owner..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ paddingLeft: 36 }} />
        </div>
        <label style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: '0.9rem', whiteSpace: 'nowrap' }}>
          <input type="checkbox" checked={onlyPending} onChange={(e) => setOnlyPending(e.target.checked)} /> Awaiting verification only
        </label>
      </div>
      <div className="card vehicles-table-wrap">
        <table className="vehicles-table">
          <thead>
            <tr><th>Vehicle</th><th>Owner</th><th>Type</th><th>City</th><th>Price</th><th>Verified</th><th>Active</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {filtered.map((v) => (
              <tr key={v._id}>
                <td>
                  <div className="table-vehicle">
                    <div className="tv-img">
                      {v.images?.[0] ? <img src={assetUrl(v.images[0])} alt="" /> : <FaCar />}
                    </div>
                    <div>
                      <Link to={`/vehicles/${v._id}`}><strong>{v.brand} {v.model}</strong></Link>
                      <span>{v.year}</span>
                    </div>
                  </div>
                </td>
                <td>{v.owner?.name}<br /><small style={{ color: 'var(--mid)' }}>{v.owner?.email}</small></td>
                <td><span className="badge badge-mid" style={{ textTransform: 'capitalize', fontSize: '0.75rem' }}>{v.category}</span></td>
                <td>{v.city}</td>
                <td><strong style={{ color: 'var(--primary)' }}>{formatINR(v.pricePerDay)}</strong></td>
                <td>
                  {v.isVerified
                    ? <span className="badge badge-success"><FaCheckCircle /> Yes</span>
                    : <span className="badge badge-warning">No</span>}
                </td>
                <td>
                  {v.isActive
                    ? <span className="badge badge-success">Active</span>
                    : <span className="badge badge-danger">Inactive</span>}
                </td>
                <td>
                  <div className="table-actions" style={{ flexWrap: 'wrap' }}>
                    {v.rcDocument
                      ? <button className="btn btn-outline btn-sm" onClick={() => viewRC(v)} title="Open the RC document"><FaEye /> RC</button>
                      : <span className="badge badge-danger">No RC</span>}
                    {!v.isVerified && v.rcDocument && (
                      <button className="btn btn-success btn-sm" onClick={() => verifyVehicle(v._id)}>
                        <FaCheckCircle /> Verify
                      </button>
                    )}
                    <button className={`btn btn-sm ${v.isActive ? 'btn-danger' : 'btn-outline'}`} onClick={() => toggleVehicle(v._id)}>
                      <FaBan /> {v.isActive ? 'Deactivate' : 'Activate'}
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="empty-state"><h3>No vehicles found</h3></div>}
      </div>
    </div>
  );
}
