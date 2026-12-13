import React, { useEffect, useRef, useState } from 'react';
import { toast } from 'react-toastify';
import { FaUpload, FaFileAlt } from 'react-icons/fa';
import { assetUrl, checkFile, shrinkImage, ACCEPTED_IMAGE_TYPES, ACCEPTED_DOC_TYPES } from '../utils/assets';
import '../pages/AddVehicle.css';

export const CATEGORIES_BY_TYPE = { 'two-wheeler': ['bike', 'scooter'], 'four-wheeler': ['car', 'suv', 'van'] };
const MAX_IMAGES = 5;
const THIS_YEAR = new Date().getFullYear();

const EMPTY = {
  name: '', brand: '', model: '', year: THIS_YEAR, type: 'four-wheeler', category: 'car', fuelType: 'petrol',
  transmission: 'manual', seats: 4, pricePerDay: '', location: '', city: '', description: '', features: '',
};
const FIELDS = Object.keys(EMPTY);

/**
 * Shared create/edit form.
 *   initial   - existing vehicle when editing (undefined when creating)
 *   onSubmit  - async (FormData) => void
 */
export default function VehicleForm({ initial, onSubmit, submitLabel }) {
  const editing = Boolean(initial);
  const [form, setForm] = useState(() =>
    initial
      ? FIELDS.reduce((acc, k) => ({ ...acc, [k]: k === 'features' ? (initial.features || []).join(', ') : initial[k] ?? EMPTY[k] }), {})
      : EMPTY
  );
  const [existingImages, setExistingImages] = useState(initial?.images || []);
  const [removedImages, setRemovedImages] = useState([]);
  const [newImages, setNewImages] = useState([]);
  const [rcFile, setRcFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const imgInput = useRef(null);

  // Preview URLs are created once per file list and revoked when it changes or the page unmounts.
  // (Calling URL.createObjectURL inside render leaked a new blob URL on every re-render.)
  // Created inside the effect, not useMemo, so StrictMode's mount-unmount-mount still works.
  const [previews, setPreviews] = useState([]);
  useEffect(() => {
    const urls = newImages.map((f) => URL.createObjectURL(f));
    setPreviews(urls);
    return () => urls.forEach((u) => URL.revokeObjectURL(u));
  }, [newImages]);

  const handleChange = (e) => setForm({ ...form, [e.target.name]: e.target.value });

  // Type and category are coupled: changing type resets category in the same state update,
  // so an invalid pair like "two-wheeler" + "car" can never exist (no extra useEffect render).
  const handleTypeChange = (e) => {
    const type = e.target.value;
    setForm({ ...form, type, category: CATEGORIES_BY_TYPE[type][0], seats: type === 'two-wheeler' ? 2 : form.seats });
  };

  const addImages = async (fileList) => {
    const files = await Promise.all(Array.from(fileList).map((f) => shrinkImage(f)));
    const errors = files.map((f) => checkFile(f, ACCEPTED_IMAGE_TYPES)).filter(Boolean);
    if (errors.length) toast.error(errors.join('\n'));
    const valid = files.filter((f) => !checkFile(f, ACCEPTED_IMAGE_TYPES));
    const room = MAX_IMAGES - existingImages.length - newImages.length;
    if (valid.length > room) toast.info(`Only ${MAX_IMAGES} photos allowed - extra files were skipped`);
    setNewImages([...newImages, ...valid.slice(0, Math.max(0, room))]);
    if (imgInput.current) imgInput.current.value = '';
  };

  const removeExisting = (path) => {
    setExistingImages(existingImages.filter((p) => p !== path));
    setRemovedImages([...removedImages, path]);
  };

  const chooseRc = async (picked) => {
    if (!picked) return;
    const file = await shrinkImage(picked);
    const err = checkFile(file, ACCEPTED_DOC_TYPES);
    if (err) {
      toast.error(err);
      return;
    }
    setRcFile(file);
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!form.pricePerDay || Number(form.pricePerDay) < 1) return toast.error('Enter a valid price');
    if (!editing && !rcFile) return toast.error('Upload the vehicle RC so an admin can verify the listing');
    const fd = new FormData();
    FIELDS.forEach((k) => fd.append(k, form[k]));
    newImages.forEach((img) => fd.append('images', img));
    if (rcFile) fd.append('rcDocument', rcFile);
    if (removedImages.length) fd.append('removeImages', removedImages.join(','));
    setSaving(true);
    try {
      await onSubmit(fd);
    } finally {
      setSaving(false);
    }
  };

  const categories = CATEGORIES_BY_TYPE[form.type];
  const photoCount = existingImages.length + newImages.length;

  return (
    <form onSubmit={handleSubmit} className="add-vehicle-form">
      <div className="form-section card">
        <h2 className="form-section-title">Basic Information</h2>
        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="v-name">Listing Title *</label>
            <input id="v-name" name="name" className="form-control" placeholder="e.g. Family hatchback" maxLength={80} value={form.name} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="v-brand">Brand *</label>
            <input id="v-brand" name="brand" className="form-control" placeholder="e.g. Honda, Yamaha" maxLength={40} value={form.brand} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="v-model">Model *</label>
            <input id="v-model" name="model" className="form-control" placeholder="e.g. City, Activa" maxLength={40} value={form.model} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="v-year">Year *</label>
            <input id="v-year" type="number" name="year" className="form-control" min="2000" max={THIS_YEAR + 1} value={form.year} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="v-type">Vehicle Type *</label>
            <select id="v-type" name="type" className="form-control" value={form.type} onChange={handleTypeChange}>
              <option value="two-wheeler">Two Wheeler</option>
              <option value="four-wheeler">Four Wheeler</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="v-cat">Category *</label>
            <select id="v-cat" name="category" className="form-control" value={form.category} onChange={handleChange}>
              {categories.map((c) => <option key={c} value={c}>{c === 'suv' ? 'SUV' : c[0].toUpperCase() + c.slice(1)}</option>)}
            </select>
          </div>
        </div>
      </div>

      <div className="form-section card">
        <h2 className="form-section-title">Vehicle Specs</h2>
        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="v-fuel">Fuel Type</label>
            <select id="v-fuel" name="fuelType" className="form-control" value={form.fuelType} onChange={handleChange}>
              <option value="petrol">Petrol</option>
              <option value="diesel">Diesel</option>
              <option value="electric">Electric</option>
              <option value="cng">CNG</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="v-trans">Transmission</label>
            <select id="v-trans" name="transmission" className="form-control" value={form.transmission} onChange={handleChange}>
              <option value="manual">Manual</option>
              <option value="automatic">Automatic</option>
            </select>
          </div>
          <div className="form-group">
            <label htmlFor="v-seats">Number of Seats</label>
            <input id="v-seats" type="number" name="seats" className="form-control" min="1" max="12" value={form.seats} onChange={handleChange} />
          </div>
          <div className="form-group">
            <label htmlFor="v-price">Price Per Day (₹) *</label>
            <input id="v-price" type="number" name="pricePerDay" className="form-control" placeholder="e.g. 800" min="1" max="100000" value={form.pricePerDay} onChange={handleChange} required />
          </div>
        </div>
      </div>

      <div className="form-section card">
        <h2 className="form-section-title">Location</h2>
        <div className="form-grid-2">
          <div className="form-group">
            <label htmlFor="v-city">City *</label>
            <input id="v-city" name="city" className="form-control" placeholder="e.g. Dehradun" maxLength={60} value={form.city} onChange={handleChange} required />
          </div>
          <div className="form-group">
            <label htmlFor="v-loc">Pickup Location / Address *</label>
            <input id="v-loc" name="location" className="form-control" placeholder="Pickup area or landmark" maxLength={200} value={form.location} onChange={handleChange} required />
          </div>
        </div>
      </div>

      <div className="form-section card">
        <h2 className="form-section-title">Additional Details</h2>
        <div className="form-group">
          <label htmlFor="v-desc">Description</label>
          <textarea id="v-desc" name="description" className="form-control" rows={4} maxLength={2000}
            placeholder="Condition, extras, rules..." value={form.description} onChange={handleChange} />
        </div>
        <div className="form-group">
          <label htmlFor="v-feat">Features (comma-separated)</label>
          <input id="v-feat" name="features" className="form-control" placeholder="e.g. AC, GPS, Bluetooth" value={form.features} onChange={handleChange} />
        </div>
      </div>

      <div className="form-section card">
        <h2 className="form-section-title">Vehicle Photos ({photoCount}/{MAX_IMAGES})</h2>
        {photoCount < MAX_IMAGES && (
          <div className="upload-area" role="button" tabIndex={0}
            onClick={() => imgInput.current?.click()}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && imgInput.current?.click()}>
            <FaUpload size={28} color="var(--mid)" />
            <p>Click to add photos</p>
            <span>JPG or PNG. Large photos are resized automatically.</span>
            <input ref={imgInput} type="file" multiple accept="image/jpeg,image/png" style={{ display: 'none' }}
              onChange={(e) => addImages(e.target.files)} />
          </div>
        )}
        {photoCount > 0 && (
          <div className="img-preview">
            {existingImages.map((p) => (
              <div key={p} className="preview-thumb">
                <img src={assetUrl(p)} alt="" />
                <button type="button" aria-label="Remove photo" onClick={() => removeExisting(p)}>×</button>
              </div>
            ))}
            {previews.map((url, i) => (
              <div key={url} className="preview-thumb">
                <img src={url} alt="" />
                <button type="button" aria-label="Remove photo" onClick={() => setNewImages(newImages.filter((_, j) => j !== i))}>×</button>
              </div>
            ))}
          </div>
        )}
      </div>

      <div className="form-section card">
        <h2 className="form-section-title">Registration Certificate (RC) {editing ? '' : '*'}</h2>
        <p style={{ color: 'var(--mid)', fontSize: '0.88rem', marginBottom: 14 }}>
          {editing
            ? 'Upload a new RC only if it changed. Replacing the RC, or changing brand, model, year or type, sends the listing back for admin verification.'
            : 'Required. Only you and the admin can see this document. Your listing goes live after an admin verifies it.'}
        </p>
        <label className="btn btn-outline btn-sm" style={{ cursor: 'pointer' }}>
          <FaFileAlt /> {rcFile ? 'Change file' : 'Choose RC file'}
          <input type="file" accept="image/jpeg,image/png,application/pdf" style={{ display: 'none' }}
            onChange={(e) => chooseRc(e.target.files[0])} />
        </label>
        {rcFile && <span style={{ marginLeft: 12, fontSize: '0.88rem' }}>{rcFile.name}</span>}
      </div>

      <div className="form-submit">
        <button type="submit" className="btn btn-primary btn-lg" disabled={saving}>
          {saving ? 'Saving...' : submitLabel}
        </button>
      </div>
    </form>
  );
}
