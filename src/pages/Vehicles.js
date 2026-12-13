import React, { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { FaFilter, FaTimes } from 'react-icons/fa';
import VehicleCard from '../components/VehicleCard';
import api, { errorMessage } from '../utils/api';
import './Vehicles.css';

const FILTER_KEYS = ['search', 'type', 'category', 'city', 'minPrice', 'maxPrice', 'sort'];
const EMPTY = { search: '', type: '', category: '', city: '', minPrice: '', maxPrice: '', sort: 'newest' };
const CATEGORIES = { 'two-wheeler': ['bike', 'scooter'], 'four-wheeler': ['car', 'suv', 'van'] };
const PAGE_SIZE = 9;

const fromParams = (params) =>
  FILTER_KEYS.reduce((acc, k) => ({ ...acc, [k]: params.get(k) || EMPTY[k] }), {});

export default function Vehicles() {
  // The URL is the single source of truth for filters, so links like /vehicles?type=two-wheeler,
  // the back button, and shared URLs all work.
  const [searchParams, setSearchParams] = useSearchParams();
  const [form, setForm] = useState(() => fromParams(searchParams));
  const [result, setResult] = useState({ vehicles: [], total: 0, page: 1, pages: 1 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [showFilters, setShowFilters] = useState(() => FILTER_KEYS.some((k) => k !== 'sort' && searchParams.get(k)));

  const queryString = searchParams.toString();

  useEffect(() => {
    const params = Object.fromEntries(new URLSearchParams(queryString));
    setForm(fromParams(new URLSearchParams(queryString)));
    setLoading(true);
    setError('');
    api
      .get('/vehicles', { params: { ...params, limit: PAGE_SIZE } })
      .then((r) => setResult(r.data))
      .catch((err) => setError(errorMessage(err, 'Could not load vehicles')))
      .finally(() => setLoading(false));
  }, [queryString]);

  const apply = (values, page = 1) => {
    const next = {};
    FILTER_KEYS.forEach((k) => {
      if (values[k] && values[k] !== EMPTY[k]) next[k] = values[k];
    });
    if (page > 1) next.page = String(page);
    setSearchParams(next);
  };

  const handleFilter = (e) => {
    e.preventDefault();
    if (form.minPrice && form.maxPrice && Number(form.minPrice) > Number(form.maxPrice)) {
      setError('Min price cannot be greater than max price');
      return;
    }
    apply(form);
  };

  const handleReset = () => apply(EMPTY);
  const goToPage = (p) => {
    apply(fromParams(searchParams), p);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const categories = form.type ? CATEGORIES[form.type] : [...CATEGORIES['two-wheeler'], ...CATEGORIES['four-wheeler']];

  return (
    <div className="vehicles-page">
      <div className="container">
        <div className="vehicles-header">
          <div>
            <h1>Browse Vehicles</h1>
            <p>{result.total} vehicle{result.total !== 1 ? 's' : ''} found</p>
          </div>
          <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
            <select className="form-control" aria-label="Sort" value={form.sort} style={{ width: 190 }}
              onChange={(e) => apply({ ...fromParams(searchParams), sort: e.target.value })}>
              <option value="newest">Newest first</option>
              <option value="price_asc">Price: low to high</option>
              <option value="price_desc">Price: high to low</option>
              <option value="rating">Top rated</option>
            </select>
            <button className="btn btn-outline btn-sm" onClick={() => setShowFilters(!showFilters)}>
              <FaFilter /> {showFilters ? 'Hide' : 'Show'} Filters
            </button>
          </div>
        </div>

        {showFilters && (
          <div className="filter-panel">
            <form onSubmit={handleFilter} className="filter-form">
              <div className="filter-grid">
                <div className="form-group">
                  <label htmlFor="f-search">Search</label>
                  <input id="f-search" className="form-control" placeholder="Brand, model, city..."
                    value={form.search} onChange={(e) => setForm({ ...form, search: e.target.value })} />
                </div>
                <div className="form-group">
                  <label htmlFor="f-city">City</label>
                  <input id="f-city" className="form-control" placeholder="e.g. Dehradun"
                    value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} />
                </div>
                <div className="form-group">
                  <label htmlFor="f-type">Vehicle Type</label>
                  <select id="f-type" className="form-control" value={form.type}
                    onChange={(e) => setForm({ ...form, type: e.target.value, category: '' })}>
                    <option value="">All Types</option>
                    <option value="two-wheeler">Two Wheeler</option>
                    <option value="four-wheeler">Four Wheeler</option>
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="f-cat">Category</label>
                  <select id="f-cat" className="form-control" value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}>
                    <option value="">All Categories</option>
                    {categories.map((c) => <option key={c} value={c}>{c === 'suv' ? 'SUV' : c[0].toUpperCase() + c.slice(1)}</option>)}
                  </select>
                </div>
                <div className="form-group">
                  <label htmlFor="f-min">Min Price (₹/day)</label>
                  <input id="f-min" type="number" min="0" className="form-control" placeholder="0"
                    value={form.minPrice} onChange={(e) => setForm({ ...form, minPrice: e.target.value })} />
                </div>
                <div className="form-group">
                  <label htmlFor="f-max">Max Price (₹/day)</label>
                  <input id="f-max" type="number" min="0" className="form-control" placeholder="5000"
                    value={form.maxPrice} onChange={(e) => setForm({ ...form, maxPrice: e.target.value })} />
                </div>
              </div>
              <div className="filter-actions">
                <button type="submit" className="btn btn-primary">Apply Filters</button>
                <button type="button" className="btn btn-outline" onClick={handleReset}><FaTimes /> Reset</button>
              </div>
            </form>
          </div>
        )}

        {loading ? (
          <div className="loading-center"><div className="spinner"></div></div>
        ) : error ? (
          <div className="empty-state">
            <h3>Something went wrong</h3>
            <p>{error}</p>
            <button className="btn btn-primary" onClick={handleReset}>Reset Filters</button>
          </div>
        ) : result.vehicles.length === 0 ? (
          <div className="empty-state">
            <h3>No vehicles found</h3>
            <p>Try adjusting your filters or search term</p>
            <button className="btn btn-primary" onClick={handleReset}>Clear Filters</button>
          </div>
        ) : (
          <>
            <div className="grid-3" style={{ marginTop: 28 }}>
              {result.vehicles.map((v) => <VehicleCard key={v._id} vehicle={v} />)}
            </div>
            {result.pages > 1 && (
              <nav className="pagination" aria-label="Pagination">
                <button className="btn btn-outline btn-sm" disabled={result.page <= 1} onClick={() => goToPage(result.page - 1)}>Previous</button>
                <span>Page {result.page} of {result.pages}</span>
                <button className="btn btn-outline btn-sm" disabled={result.page >= result.pages} onClick={() => goToPage(result.page + 1)}>Next</button>
              </nav>
            )}
          </>
        )}
      </div>
    </div>
  );
}
