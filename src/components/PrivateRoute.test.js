import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import PrivateRoute from './PrivateRoute';
import { useAuth } from '../context/AuthContext';

jest.mock('../context/AuthContext', () => ({ useAuth: jest.fn() }));

function renderAt(path, roles) {
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/" element={<div>home page</div>} />
        <Route path="/login" element={<div>login page</div>} />
        <Route path="/secret" element={<PrivateRoute roles={roles}><div>secret page</div></PrivateRoute>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('PrivateRoute', () => {
  test('shows a spinner while auth state is loading', () => {
    useAuth.mockReturnValue({ user: null, loading: true });
    renderAt('/secret');
    expect(screen.getByRole('status')).toBeInTheDocument();
  });

  test('redirects anonymous users to /login', () => {
    useAuth.mockReturnValue({ user: null, loading: false });
    renderAt('/secret');
    expect(screen.getByText('login page')).toBeInTheDocument();
  });

  test('redirects users with the wrong role home', () => {
    useAuth.mockReturnValue({ user: { role: 'renter' }, loading: false });
    renderAt('/secret', ['admin']);
    expect(screen.getByText('home page')).toBeInTheDocument();
  });

  test('renders the page for an allowed role', () => {
    useAuth.mockReturnValue({ user: { role: 'admin' }, loading: false });
    renderAt('/secret', ['admin']);
    expect(screen.getByText('secret page')).toBeInTheDocument();
  });

  test('any signed-in user passes when no roles are given', () => {
    useAuth.mockReturnValue({ user: { role: 'renter' }, loading: false });
    renderAt('/secret');
    expect(screen.getByText('secret page')).toBeInTheDocument();
  });
});
