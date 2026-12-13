import React from 'react';
import { Link } from 'react-router-dom';
import { FaMapMarkerAlt, FaStar, FaGasPump, FaCog, FaCheckCircle } from 'react-icons/fa';
import { vehicleImage } from '../utils/assets';
import { formatINR } from '../utils/booking';
import './VehicleCard.css';

export default function VehicleCard({ vehicle }) {
  return (
    <div className="vcard">
      <div className="vcard-img-wrap">
        <img src={vehicleImage(vehicle)} alt={`${vehicle.brand} ${vehicle.model}`} className="vcard-img" loading="lazy" />
        <span className={`vcard-type ${vehicle.type === 'two-wheeler' ? 'two' : 'four'}`}>
          {vehicle.type === 'two-wheeler' ? '🛵 Two Wheeler' : '🚗 Four Wheeler'}
        </span>
        {vehicle.isVerified && (
          <span className="vcard-verified"><FaCheckCircle /> Verified</span>
        )}
      </div>
      <div className="vcard-body">
        <div className="vcard-top">
          <h3 className="vcard-title">{vehicle.brand} {vehicle.model}</h3>
          <div className="vcard-price">
            <span className="price-amt">{formatINR(vehicle.pricePerDay)}</span>
            <span className="price-label">/day</span>
          </div>
        </div>
        <p className="vcard-name">{vehicle.name} · {vehicle.year}</p>
        <div className="vcard-meta">
          <span><FaMapMarkerAlt /> {vehicle.city}</span>
          <span><FaGasPump /> {vehicle.fuelType}</span>
          <span><FaCog /> {vehicle.transmission}</span>
        </div>
        {vehicle.totalRatings > 0 && (
          <div className="vcard-rating">
            <FaStar /> {Number(vehicle.rating).toFixed(1)} ({vehicle.totalRatings})
          </div>
        )}
        <Link to={`/vehicles/${vehicle._id}`} className="btn btn-primary btn-block" style={{ marginTop: 12 }}>
          View Details
        </Link>
      </div>
    </div>
  );
}
