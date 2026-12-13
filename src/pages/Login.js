import React, { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaEnvelope, FaLock, FaCar } from 'react-icons/fa';
import { useAuth } from '../context/AuthContext';
import api, { errorMessage } from '../utils/api';
import './Auth.css';

const homeFor = (role) => {
  if (role === 'admin') return '/admin';
  if (role === 'owner' || role === 'agency') return '/owner/dashboard';
  return '/vehicles';
};

export default function Login() {
  const [form, setForm] = useState({ email: '', password: '' });
  const [loading, setLoading] = useState(false);
  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setLoading(true);
    try {
      const { data } = await api.post('/auth/login', form);
      login(data);
      toast.success(`Welcome back, ${data.name}!`);
      // Return to the page that sent the user to login (e.g. a vehicle they wanted to book).
      navigate(location.state?.from || homeFor(data.role), { replace: true });
    } catch (err) {
      toast.error(errorMessage(err, 'Login failed'));
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-brand"><FaCar /> ShareRide</div>
        <h2 className="auth-title">Welcome Back</h2>
        <p className="auth-sub">Login to continue your journey</p>
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label htmlFor="email">Email Address</label>
            <div className="input-icon-wrap">
              <FaEnvelope className="input-icon" />
              <input id="email" type="email" name="email" className="form-control input-iconed" autoComplete="email"
                placeholder="you@example.com" value={form.email} onChange={handleChange} required />
            </div>
          </div>
          <div className="form-group">
            <label htmlFor="password">Password</label>
            <div className="input-icon-wrap">
              <FaLock className="input-icon" />
              <input id="password" type="password" name="password" className="form-control input-iconed" autoComplete="current-password"
                placeholder="••••••••" value={form.password} onChange={handleChange} required />
            </div>
          </div>
          <button type="submit" className="btn btn-primary btn-block btn-lg" disabled={loading}>
            {loading ? 'Logging in...' : 'Login'}
          </button>
        </form>
        <p className="auth-footer">
          Don't have an account? <Link to="/register">Sign Up</Link>
        </p>
        {/* Demo credentials are shown only in development builds, never in production. */}
        {process.env.NODE_ENV === 'development' && (
          <div className="demo-accounts">
            <p>Demo accounts (password <code>Demo@1234</code>):</p>
            <code>admin@shareride.test · owner@shareride.test · renter@shareride.test</code>
          </div>
        )}
      </div>
    </div>
  );
}
