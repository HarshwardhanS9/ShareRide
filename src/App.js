import React from 'react';
import { BrowserRouter as Router, Routes, Route, Link } from 'react-router-dom';
import { ToastContainer } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './index.css';

import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import Footer from './components/Footer';
import PrivateRoute from './components/PrivateRoute';

import Home from './pages/Home';
import Login from './pages/Login';
import Register from './pages/Register';
import Vehicles from './pages/Vehicles';
import VehicleDetail from './pages/VehicleDetail';
import Profile from './pages/Profile';
import MyBookings from './pages/MyBookings';
import OwnerDashboard from './pages/OwnerDashboard';
import AddVehicle from './pages/AddVehicle';
import EditVehicle from './pages/EditVehicle';
import OwnerRequests from './pages/OwnerRequests';
import AdminDashboard from './pages/AdminDashboard';
import AdminUsers from './pages/AdminUsers';
import AdminVehicles from './pages/AdminVehicles';
import AdminBookings from './pages/AdminBookings';

const LISTERS = ['owner', 'agency', 'admin'];
const ADMIN = ['admin'];

function NotFound() {
  return (
    <div className="container empty-state">
      <h3>Page not found</h3>
      <p>The page you are looking for does not exist.</p>
      <Link to="/" className="btn btn-primary">Go home</Link>
    </div>
  );
}

function AppRoutes() {
  return (
    <div className="page-wrapper">
      <Navbar />
      <main className="main-content">
        <Routes>
          <Route path="/" element={<Home />} />
          <Route path="/login" element={<Login />} />
          <Route path="/register" element={<Register />} />
          <Route path="/vehicles" element={<Vehicles />} />
          <Route path="/vehicles/:id" element={<VehicleDetail />} />
          <Route path="/profile" element={<PrivateRoute><Profile /></PrivateRoute>} />
          <Route path="/my-bookings" element={<PrivateRoute><MyBookings /></PrivateRoute>} />
          <Route path="/owner/dashboard" element={<PrivateRoute roles={LISTERS}><OwnerDashboard /></PrivateRoute>} />
          <Route path="/owner/add-vehicle" element={<PrivateRoute roles={LISTERS}><AddVehicle /></PrivateRoute>} />
          <Route path="/owner/edit-vehicle/:id" element={<PrivateRoute roles={LISTERS}><EditVehicle /></PrivateRoute>} />
          <Route path="/owner/requests" element={<PrivateRoute roles={LISTERS}><OwnerRequests /></PrivateRoute>} />
          <Route path="/admin" element={<PrivateRoute roles={ADMIN}><AdminDashboard /></PrivateRoute>} />
          <Route path="/admin/users" element={<PrivateRoute roles={ADMIN}><AdminUsers /></PrivateRoute>} />
          <Route path="/admin/vehicles" element={<PrivateRoute roles={ADMIN}><AdminVehicles /></PrivateRoute>} />
          <Route path="/admin/bookings" element={<PrivateRoute roles={ADMIN}><AdminBookings /></PrivateRoute>} />
          <Route path="*" element={<NotFound />} />
        </Routes>
      </main>
      <Footer />
    </div>
  );
}

function App() {
  return (
    <AuthProvider>
      <Router>
        <AppRoutes />
        <ToastContainer position="top-right" autoClose={3000} theme="light" />
      </Router>
    </AuthProvider>
  );
}

export default App;
