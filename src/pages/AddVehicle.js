import React from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import VehicleForm from '../components/VehicleForm';
import api, { errorMessage } from '../utils/api';
import './AddVehicle.css';

export default function AddVehicle() {
  const navigate = useNavigate();

  const handleSubmit = async (formData) => {
    try {
      await api.post('/vehicles', formData);
      toast.success('Vehicle submitted. It will be visible to renters once an admin verifies the RC.');
      navigate('/owner/dashboard');
    } catch (err) {
      toast.error(errorMessage(err, 'Failed to add vehicle'));
    }
  };

  return (
    <div className="container add-vehicle-page">
      <div className="add-vehicle-header">
        <h1>List a New Vehicle</h1>
        <p>Fill in the details below. Listings go live after admin verification.</p>
      </div>
      <VehicleForm onSubmit={handleSubmit} submitLabel="Submit for Verification" />
    </div>
  );
}
