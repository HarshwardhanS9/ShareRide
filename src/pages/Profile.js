import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaUser, FaEnvelope, FaPhone, FaMapMarkerAlt, FaUpload, FaCheckCircle, FaTimesCircle } from 'react-icons/fa';
import { useAuth } from '../context/AuthContext';
import api, { errorMessage } from '../utils/api';
import { openDocument, checkFile, shrinkImage, ACCEPTED_DOC_TYPES } from '../utils/assets';
import './Profile.css';

export default function Profile() {
  const { updateUser } = useAuth();
  const [profile, setProfile] = useState(null);
  const [form, setForm] = useState({ name: '', phone: '', address: '', city: '' });
  const [dlFile, setDlFile] = useState(null);
  const [saving, setSaving] = useState(false);
  const [dlLoading, setDlLoading] = useState(false);
  const [pw, setPw] = useState({ currentPassword: '', newPassword: '' });
  const [error, setError] = useState('');

  const applyProfile = (data) => {
    setProfile(data);
    setForm({ name: data.name || '', phone: data.phone || '', address: data.address || '', city: data.city || '' });
    updateUser(data); // keep navbar name and booking checks (dlVerified) in sync
  };

  useEffect(() => {
    api.get('/auth/profile').then((r) => applyProfile(r.data)).catch((err) => setError(errorMessage(err)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleUpdate = async (e) => {
    e.preventDefault();
    if (form.phone && !/^[6-9]\d{9}$/.test(form.phone)) return toast.error('Enter a valid 10-digit mobile number');
    setSaving(true);
    try {
      const { data } = await api.put('/auth/profile', form);
      applyProfile(data.user);
      toast.success('Profile updated');
    } catch (err) {
      toast.error(errorMessage(err, 'Update failed'));
    } finally {
      setSaving(false);
    }
  };

  const chooseDl = async (picked) => {
    if (!picked) return setDlFile(null);
    const file = await shrinkImage(picked, 2000, 0.85); // keep licence text legible
    const err = checkFile(file, ACCEPTED_DOC_TYPES);
    if (err) {
      toast.error(err);
      return setDlFile(null);
    }
    return setDlFile(file);
  };

  const handleDLUpload = async (e) => {
    e.preventDefault();
    if (!dlFile) return toast.error('Select a file first');
    setDlLoading(true);
    const fd = new FormData();
    fd.append('dl', dlFile);
    try {
      const { data } = await api.post('/auth/upload-dl', fd);
      // Use the server's response as the source of truth so the badge can't go stale.
      applyProfile(data.user);
      setDlFile(null);
      e.target.reset();
      toast.success('Driving licence uploaded - pending admin verification');
    } catch (err) {
      toast.error(errorMessage(err, 'Upload failed'));
    } finally {
      setDlLoading(false);
    }
  };

  const handlePassword = async (e) => {
    e.preventDefault();
    if (pw.newPassword.length < 8) return toast.error('New password must be at least 8 characters');
    try {
      await api.put('/auth/password', pw);
      setPw({ currentPassword: '', newPassword: '' });
      toast.success('Password changed');
    } catch (err) {
      toast.error(errorMessage(err, 'Could not change password'));
    }
  };

  const viewDL = () => openDocument(profile.drivingLicense).catch((err) => toast.error(errorMessage(err, 'Could not open file')));

  if (error) return <div className="container empty-state"><h3>{error}</h3></div>;
  if (!profile) return <div className="loading-center"><div className="spinner"></div></div>;

  return (
    <div className="container profile-page">
      <div className="profile-grid">
        <div className="profile-sidebar">
          <div className="card profile-card">
            <div className="profile-avatar">{profile.name?.[0]?.toUpperCase()}</div>
            <h2>{profile.name}</h2>
            <span className="badge badge-info" style={{ textTransform: 'capitalize', margin: '6px auto' }}>{profile.role}</span>
            <div className="profile-status">
              {profile.isVerified
                ? <span className="verified-tag"><FaCheckCircle /> Verified Account</span>
                : <span className="unverified-tag"><FaTimesCircle /> Not Verified</span>}
              {profile.dlVerified
                ? <span className="verified-tag"><FaCheckCircle /> DL Verified</span>
                : profile.dlRejectionReason
                  ? <span className="unverified-tag">DL Rejected</span>
                  : profile.drivingLicense
                    ? <span className="pending-tag">DL Pending Verification</span>
                    : <span className="unverified-tag">No DL Uploaded</span>}
            </div>
            <div className="profile-meta">
              <span><FaEnvelope /> {profile.email}</span>
              {profile.phone && <span><FaPhone /> {profile.phone}</span>}
              {profile.city && <span><FaMapMarkerAlt /> {profile.city}</span>}
            </div>
            <p className="joined-date">Member since {new Date(profile.createdAt).toLocaleDateString('en-IN', { month: 'long', year: 'numeric' })}</p>
          </div>
        </div>

        <div className="profile-main">
          <div className="card" style={{ padding: 28, marginBottom: 24 }}>
            <h3 className="section-form-title">Edit Profile</h3>
            <form onSubmit={handleUpdate}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="p-name"><FaUser /> Full Name</label>
                  <input id="p-name" className="form-control" maxLength={80} value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label htmlFor="p-phone"><FaPhone /> Phone</label>
                  <input id="p-phone" className="form-control" inputMode="numeric" value={form.phone} onChange={(e) => setForm({ ...form, phone: e.target.value })} placeholder="10-digit number" />
                </div>
                <div className="form-group">
                  <label htmlFor="p-city"><FaMapMarkerAlt /> City</label>
                  <input id="p-city" className="form-control" maxLength={60} value={form.city} onChange={(e) => setForm({ ...form, city: e.target.value })} placeholder="Your city" />
                </div>
                <div className="form-group">
                  <label htmlFor="p-addr">Address</label>
                  <input id="p-addr" className="form-control" maxLength={200} value={form.address} onChange={(e) => setForm({ ...form, address: e.target.value })} placeholder="Your address" />
                </div>
              </div>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Changes'}
              </button>
            </form>
          </div>

          {profile.role !== 'admin' && (
            <div className="card" style={{ padding: 28, marginBottom: 24 }}>
              <h3 className="section-form-title">Driving Licence</h3>
              <p style={{ color: 'var(--mid)', fontSize: '0.9rem', marginBottom: 16 }}>
                Required to book vehicles. Only you and platform admins can view this document.
              </p>
              {profile.dlRejectionReason && (
                <div className="notice notice-danger">Your licence was rejected: {profile.dlRejectionReason}. Please upload a clearer copy.</div>
              )}
              {profile.drivingLicense && (
                <div className="dl-status">
                  <span>{profile.dlVerified ? '✅ Verified' : profile.dlRejectionReason ? '❌ Rejected' : '⏳ Under review'}</span>
                  <button type="button" onClick={viewDL} className="btn btn-outline btn-sm">View Uploaded DL</button>
                </div>
              )}
              <form onSubmit={handleDLUpload} style={{ marginTop: 16 }}>
                <div className="dl-upload-row">
                  <input type="file" accept="image/jpeg,image/png,application/pdf" aria-label="Driving licence file"
                    onChange={(e) => chooseDl(e.target.files[0])} className="form-control" style={{ flex: 1 }} />
                  <button type="submit" className="btn btn-primary" disabled={dlLoading || !dlFile}>
                    <FaUpload /> {dlLoading ? 'Uploading...' : profile.drivingLicense ? 'Replace DL' : 'Upload DL'}
                  </button>
                </div>
                <small style={{ color: 'var(--mid)' }}>JPG or PNG (resized automatically) or PDF up to 2 MB. Replacing a verified licence sends it for re-verification.</small>
              </form>
            </div>
          )}

          <div className="card" style={{ padding: 28 }}>
            <h3 className="section-form-title">Change Password</h3>
            <form onSubmit={handlePassword}>
              <div className="form-grid-2">
                <div className="form-group">
                  <label htmlFor="pw-cur">Current password</label>
                  <input id="pw-cur" type="password" autoComplete="current-password" className="form-control" value={pw.currentPassword}
                    onChange={(e) => setPw({ ...pw, currentPassword: e.target.value })} required />
                </div>
                <div className="form-group">
                  <label htmlFor="pw-new">New password</label>
                  <input id="pw-new" type="password" autoComplete="new-password" className="form-control" minLength={8} value={pw.newPassword}
                    onChange={(e) => setPw({ ...pw, newPassword: e.target.value })} required />
                </div>
              </div>
              <button type="submit" className="btn btn-outline">Change Password</button>
            </form>
          </div>
        </div>
      </div>
    </div>
  );
}
