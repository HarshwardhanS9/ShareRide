import React, { useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import VehicleForm from '../components/VehicleForm';
import api, { errorMessage } from '../utils/api';
import './AddVehicle.css';

export default function EditVehicle() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [vehicle, setVehicle] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    api.get(`/vehicles/${id}`)
      .then((r) => setVehicle(r.data))
      .catch((err) => setError(errorMessage(err, 'Vehicle not found')));
  }, [id]);

  const handleSubmit = async (formData) => {
    try {
      const { data } = await api.put(`/vehicles/${id}`, formData);
      toast.success(data.isVerified ? 'Vehicle updated' : 'Vehicle updated - sent back for admin verification');
      navigate('/owner/dashboard');
    } catch (err) {
      toast.error(errorMessage(err, 'Update failed'));
    }
  };

  if (error) {
    return (
      <div className="container empty-state">
        <h3>{error}</h3>
        <Link to="/owner/dashboard" className="btn btn-primary">Back to dashboard</Link>
      </div>
    );
  }
  if (!vehicle) return <div className="loading-center"><div className="spinner"></div></div>;

  return (
    <div className="container add-vehicle-page">
      <div className="add-vehicle-header">
        <h1>Edit {vehicle.brand} {vehicle.model}</h1>
        <p>Price, photos, availability and description changes keep your verified status.</p>
      </div>
      <VehicleForm initial={vehicle} onSubmit={handleSubmit} submitLabel="Save Changes" />
    </div>
  );
}
