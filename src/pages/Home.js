import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { FaSearch, FaShieldAlt, FaMoneyBillWave, FaUsers, FaArrowRight, FaCar, FaMotorcycle } from 'react-icons/fa';
import VehicleCard from '../components/VehicleCard';
import api from '../utils/api';
import './Home.css';

export default function Home() {
  const [featured, setFeatured] = useState([]);
  const [stats, setStats] = useState(null);
  const [search, setSearch] = useState('');
  const navigate = useNavigate();

  useEffect(() => {
    api.get('/vehicles', { params: { limit: 6, sort: 'rating' } }).then((r) => setFeatured(r.data.vehicles)).catch(() => {});
    api.get('/stats').then((r) => setStats(r.data)).catch(() => {});
  }, []);

  const handleSearch = (e) => {
    e.preventDefault();
    const q = search.trim();
    navigate(q ? `/vehicles?${new URLSearchParams({ search: q })}` : '/vehicles');
  };

  return (
    <div className="home">
      {/* Hero */}
      <section className="hero">
        <div className="hero-bg"></div>
        <div className="container hero-content">
          <div className="hero-badge">🚀 Peer-to-peer vehicle rentals</div>
          <h1 className="hero-title">
            Find Your Perfect<br />
            <span className="hero-accent">Ride Today</span>
          </h1>
          <p className="hero-sub">
            Rent verified two-wheelers and four-wheelers directly from local owners and agencies.
            Transparent per-day pricing, owner-approved bookings.
          </p>
          <form className="hero-search" onSubmit={handleSearch}>
            <div className="search-input-wrap">
              <FaSearch className="search-icon" />
              <input
                type="text"
                placeholder="Search by city, brand, or model..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="search-input"
                aria-label="Search vehicles"
              />
            </div>
            <button type="submit" className="btn btn-primary btn-lg">Search Rides</button>
          </form>
          <div className="hero-types">
            <Link to="/vehicles?type=two-wheeler" className="type-chip">
              <FaMotorcycle /> Two Wheelers
            </Link>
            <Link to="/vehicles?type=four-wheeler" className="type-chip">
              <FaCar /> Four Wheelers
            </Link>
          </div>
        </div>
      </section>

      {/* Stats: live numbers from /api/stats, not hard-coded marketing figures */}
      {stats && (
        <section className="stats-bar">
          <div className="container stats-inner">
            <div className="stat"><span className="stat-num">{stats.vehicles}</span><span>Verified Vehicles</span></div>
            <div className="stat-div"></div>
            <div className="stat"><span className="stat-num">{stats.owners}</span><span>Owners &amp; Agencies</span></div>
            <div className="stat-div"></div>
            <div className="stat"><span className="stat-num">{stats.cities}</span><span>Cities</span></div>
            <div className="stat-div"></div>
            <div className="stat"><span className="stat-num">{stats.completedTrips}</span><span>Completed Trips</span></div>
          </div>
        </section>
      )}

      {/* Featured Vehicles */}
      {featured.length > 0 && (
        <section className="section">
          <div className="container">
            <div className="section-header">
              <div>
                <h2 className="section-title">Featured Vehicles</h2>
                <p className="section-sub">Top-rated listings, each RC-verified by an admin</p>
              </div>
              <Link to="/vehicles" className="btn btn-outline">View All <FaArrowRight /></Link>
            </div>
            <div className="grid-3">
              {featured.map((v) => <VehicleCard key={v._id} vehicle={v} />)}
            </div>
          </div>
        </section>
      )}

      {/* How it works */}
      <section className="section how-section">
        <div className="container">
          <div className="section-header center">
            <div>
              <h2 className="section-title">How It Works</h2>
              <p className="section-sub">From search to return in three steps</p>
            </div>
          </div>
          <div className="grid-3 steps">
            {[
              { n: '01', title: 'Search & Filter', desc: 'Browse verified vehicles by city, type, or price range.' },
              { n: '02', title: 'Request to Book', desc: 'Pick your dates, see the total upfront, and send a request for the owner to approve.' },
              { n: '03', title: 'Ride & Review', desc: 'Pick up the vehicle, return it on time, and rate your experience.' },
            ].map((s) => (
              <div className="step-card" key={s.n}>
                <div className="step-num">{s.n}</div>
                <h3>{s.title}</h3>
                <p>{s.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Why choose */}
      <section className="section">
        <div className="container">
          <div className="section-header center">
            <div>
              <h2 className="section-title">Why Choose ShareRide?</h2>
              <p className="section-sub">Built around trust between strangers</p>
            </div>
          </div>
          <div className="grid-3">
            {[
              { icon: <FaShieldAlt />, title: 'Verified & Safe', desc: "Every listing's RC is checked by an admin, and renters need a verified driving licence to book." },
              { icon: <FaMoneyBillWave />, title: 'Transparent Pricing', desc: 'Owners set a per-day price and the total is shown before you send a request.' },
              { icon: <FaUsers />, title: 'Reviews from Real Trips', desc: 'Only renters who completed a booking can rate a vehicle.' },
            ].map((f) => (
              <div className="feature-card" key={f.title}>
                <div className="feature-icon">{f.icon}</div>
                <h3>{f.title}</h3>
                <p>{f.desc}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* CTA */}
      <section className="cta-section">
        <div className="container cta-inner">
          <div>
            <h2>Own a Vehicle? Start Earning Today!</h2>
            <p>List your idle vehicle and earn from it on the days you are not using it.</p>
          </div>
          <div className="cta-btns">
            <Link to="/register" className="btn btn-primary btn-lg">List Your Vehicle</Link>
            <Link to="/vehicles" className="btn btn-outline btn-lg" style={{ color: 'white', borderColor: 'rgba(255,255,255,0.4)' }}>Browse Rides</Link>
          </div>
        </div>
      </section>
    </div>
  );
}
