import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FaUsers, FaCar, FaCalendarCheck } from 'react-icons/fa';
import api, { errorMessage } from '../utils/api';
import { BOOKING_STATUSES, STATUS_BADGE, formatDate, formatINR } from '../utils/booking';
import './Dashboard.css';
import './AdminDashboard.css';

export default function AdminDashboard() {
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get('/admin/dashboard')
      .then((r) => setStats(r.data))
      .catch((err) => setError(errorMessage(err, 'Failed to load dashboard')))
      .finally(() => setLoading(false));
  }, []);

  if (loading) return <div className="loading-center"><div className="spinner"></div></div>;
  if (!stats) return <div className="container empty-state"><h3>{error}</h3></div>;

  const statCards = [
    { icon: '👥', label: 'Total Users', value: stats.users, color: '#3b82f6', to: '/admin/users' },
    { icon: '🚗', label: 'Total Vehicles', value: stats.vehicles, color: '#f97316', to: '/admin/vehicles' },
    { icon: '📅', label: 'Total Bookings', value: stats.bookings, color: '#22c55e', to: '/admin/bookings' },
    { icon: '🪪', label: 'DLs Awaiting Review', value: stats.pendingDL, color: '#f59e0b', to: '/admin/users' },
    { icon: '📄', label: 'Listings Awaiting Review', value: stats.pendingVehicles, color: '#a855f7', to: '/admin/vehicles' },
  ];

  return (
    <div className="container dashboard-page">
      <div className="dash-header">
        <div><h1>Admin Dashboard</h1><p>Verification queue and platform activity</p></div>
      </div>

      <div className="stats-grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))' }}>
        {statCards.map((s) => (
          <Link to={s.to} className="stat-card" key={s.label}>
            <div className="stat-icon">{s.icon}</div>
            <div className="stat-value" style={{ color: s.color }}>{s.value}</div>
            <div className="stat-label">{s.label}</div>
          </Link>
        ))}
      </div>

      <div className="card" style={{ padding: '16px 24px', marginBottom: 28, display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'center' }}>
        <strong style={{ fontSize: '0.9rem' }}>Bookings by status:</strong>
        {BOOKING_STATUSES.map((s) => (
          <span key={s} className={`badge badge-${STATUS_BADGE[s]}`} style={{ textTransform: 'capitalize' }}>
            {s}: {stats.bookingsByStatus?.[s] || 0}
          </span>
        ))}
      </div>

      <div className="admin-nav-grid">
        {[
          { to: '/admin/users', icon: <FaUsers />, title: 'Manage Users', desc: 'Review driving licences, verify or reject them, block/unblock users' },
          { to: '/admin/vehicles', icon: <FaCar />, title: 'Manage Vehicles', desc: 'Check RC documents, verify listings, deactivate problem listings' },
          { to: '/admin/bookings', icon: <FaCalendarCheck />, title: 'All Bookings', desc: 'Monitor all rental transactions and booking statuses' },
        ].map((item) => (
          <Link to={item.to} key={item.to} className="admin-nav-card card">
            <div className="admin-nav-icon">{item.icon}</div>
            <h3>{item.title}</h3>
            <p>{item.desc}</p>
            <span className="admin-nav-arrow">→</span>
          </Link>
        ))}
      </div>

      {stats.recentBookings?.length > 0 && (
        <div className="card" style={{ marginTop: 32 }}>
          <div style={{ padding: '20px 24px', borderBottom: '1px solid #f1f5f9', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <h3 style={{ fontSize: '1rem' }}>Recent Bookings</h3>
            <Link to="/admin/bookings" className="btn btn-outline btn-sm">View All</Link>
          </div>
          <div className="vehicles-table-wrap">
            <table className="vehicles-table">
              <thead>
                <tr><th>Vehicle</th><th>Renter</th><th>Requested</th><th>Amount</th><th>Status</th></tr>
              </thead>
              <tbody>
                {stats.recentBookings.map((b) => (
                  <tr key={b._id}>
                    <td>{b.vehicle?.brand} {b.vehicle?.model}</td>
                    <td>{b.renter?.name}</td>
                    <td>{formatDate(b.createdAt)}</td>
                    <td><strong style={{ color: 'var(--primary)' }}>{formatINR(b.totalAmount)}</strong></td>
                    <td><span className={`badge badge-${STATUS_BADGE[b.status] || 'mid'}`} style={{ textTransform: 'capitalize' }}>{b.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </div>
  );
}
