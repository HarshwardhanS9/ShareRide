import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaBan, FaCheckCircle, FaIdCard, FaSearch, FaEye, FaTimes } from 'react-icons/fa';
import api, { errorMessage } from '../utils/api';
import { openDocument } from '../utils/assets';
import './Dashboard.css';
import './AdminPages.css';

const dlState = (u) => {
  if (!u.drivingLicense) return 'none';
  if (u.dlVerified) return 'verified';
  if (u.dlRejectionReason) return 'rejected';
  return 'pending';
};

export default function AdminUsers() {
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [search, setSearch] = useState('');
  const [dlFilter, setDlFilter] = useState('all');

  useEffect(() => {
    api.get('/admin/users')
      .then((r) => setUsers(r.data))
      .catch((err) => setError(errorMessage(err, 'Could not load users')))
      .finally(() => setLoading(false));
  }, []);

  const replace = (updated) => setUsers((prev) => prev.map((u) => (u._id === updated._id ? updated : u)));

  const toggleBlock = async (u) => {
    if (!window.confirm(`${u.isBlocked ? 'Unblock' : 'Block'} ${u.name}?`)) return;
    try {
      const { data } = await api.put(`/admin/users/${u._id}/block`);
      replace({ ...u, isBlocked: data.isBlocked });
      toast.success(data.message);
    } catch (err) { toast.error(errorMessage(err, 'Failed')); }
  };

  const verifyDL = async (u) => {
    try {
      const { data } = await api.put(`/admin/users/${u._id}/verify-dl`);
      replace(data.user);
      toast.success('Driving licence verified');
    } catch (err) { toast.error(errorMessage(err, 'Failed')); }
  };

  const rejectDL = async (u) => {
    const reason = window.prompt('Reason for rejecting this licence (shown to the user):', 'Image unclear or document invalid');
    if (reason === null) return;
    try {
      const { data } = await api.put(`/admin/users/${u._id}/reject-dl`, { reason });
      replace(data.user);
      toast.success('Driving licence rejected');
    } catch (err) { toast.error(errorMessage(err, 'Failed')); }
  };

  const viewDL = (u) => openDocument(u.drivingLicense).catch((err) => toast.error(errorMessage(err, 'Could not open file')));

  const q = search.toLowerCase();
  const filtered = users.filter((u) =>
    (dlFilter === 'all' || dlState(u) === dlFilter) &&
    (u.name.toLowerCase().includes(q) || u.email.toLowerCase().includes(q) || u.role.toLowerCase().includes(q))
  );

  if (loading) return <div className="loading-center"><div className="spinner"></div></div>;

  return (
    <div className="container dashboard-page">
      <div className="dash-header">
        <div><h1>Manage Users</h1><p>{users.length} registered users</p></div>
      </div>
      {error && <div className="notice notice-danger">{error}</div>}
      <div className="admin-filters">
        <div className="admin-search">
          <FaSearch />
          <input className="form-control" aria-label="Search users" placeholder="Search by name, email or role..." value={search} onChange={(e) => setSearch(e.target.value)} style={{ paddingLeft: 36 }} />
        </div>
        <select className="form-control" aria-label="Filter by licence status" value={dlFilter} onChange={(e) => setDlFilter(e.target.value)} style={{ width: 190 }}>
          <option value="all">All licences</option>
          <option value="pending">DL pending review</option>
          <option value="verified">DL verified</option>
          <option value="rejected">DL rejected</option>
          <option value="none">No DL</option>
        </select>
      </div>
      <div className="card vehicles-table-wrap">
        <table className="vehicles-table">
          <thead>
            <tr><th>User</th><th>Role</th><th>Phone</th><th>City</th><th>DL</th><th>Status</th><th>Actions</th></tr>
          </thead>
          <tbody>
            {filtered.map((u) => {
              const state = dlState(u);
              return (
                <tr key={u._id}>
                  <td>
                    <div className="table-vehicle">
                      <div className="user-avatar-sm">{u.name?.[0]?.toUpperCase()}</div>
                      <div>
                        <strong>{u.name}</strong>
                        <span>{u.email}</span>
                      </div>
                    </div>
                  </td>
                  <td><span className="badge badge-info" style={{ textTransform: 'capitalize' }}>{u.role}</span></td>
                  <td>{u.phone || '—'}</td>
                  <td>{u.city || '—'}</td>
                  <td>
                    {state === 'verified' && <span className="badge badge-success"><FaCheckCircle /> Verified</span>}
                    {state === 'pending' && <span className="badge badge-warning">Pending</span>}
                    {state === 'rejected' && <span className="badge badge-danger" title={u.dlRejectionReason}>Rejected</span>}
                    {state === 'none' && <span className="badge badge-mid">None</span>}
                  </td>
                  <td>
                    {u.isBlocked
                      ? <span className="badge badge-danger">Blocked</span>
                      : <span className="badge badge-success">Active</span>}
                  </td>
                  <td>
                    <div className="table-actions" style={{ flexWrap: 'wrap' }}>
                      {u.drivingLicense && (
                        <button className="btn btn-outline btn-sm" onClick={() => viewDL(u)} title="Open the uploaded licence"><FaEye /> DL</button>
                      )}
                      {state === 'pending' && (
                        <>
                          <button className="btn btn-success btn-sm" onClick={() => verifyDL(u)}><FaIdCard /> Verify</button>
                          <button className="btn btn-danger btn-sm" onClick={() => rejectDL(u)}><FaTimes /> Reject</button>
                        </>
                      )}
                      {u.role !== 'admin' && (
                        <button className={`btn btn-sm ${u.isBlocked ? 'btn-outline' : 'btn-danger'}`} onClick={() => toggleBlock(u)}>
                          <FaBan /> {u.isBlocked ? 'Unblock' : 'Block'}
                        </button>
                      )}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
        {filtered.length === 0 && <div className="empty-state"><h3>No users found</h3></div>}
      </div>
    </div>
  );
}
