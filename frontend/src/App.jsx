import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';
import { RobotProvider } from './context/RobotContext';
import ProtectedRoute from './components/layout/ProtectedRoute';
import DashboardLayout from './components/layout/DashboardLayout';

import Login from './pages/Login';
import ControlRoom from './pages/ControlRoom';
import ClientDashboard from './pages/ClientDashboard';
import Clients from './pages/Clients';
import AdminManagement from './pages/AdminManagement';
import LiveTelemetry from './pages/LiveTelemetry';
import Inventory from './pages/Inventory';
import AnomaliesPage from './pages/AnomaliesPage';
import AllocatePage from './pages/AllocatePage';
import RemoteAccess from './pages/Remoteaccess';
import LocationsPage from './pages/LocationsPage';
import SiteSelection from './pages/SiteSelection';
import RoverSelection from './pages/RoverSelection';
import RoverDashboard from './pages/RoverDashboard';

import { useAuth } from './context/AuthContext';

/**
 * RoleRedirect handles the initial landing logic.
 * It sends users to the correct "Home" based on their role.
 */
function RoleRedirect() {
  const { user, loading } = useAuth();

  if (loading) return <div className="h-screen w-screen flex items-center justify-center font-bold text-slate-400">Loading...</div>;
  if (!user) return <Navigate to="/login" replace />;

  // If Admin or SuperAdmin, send directly to the Control Room (path: "/")
  if (user.role === 'admin' || user.role === 'superadmin') {
    return <Navigate to="/" replace />;
  }

  // Otherwise, send to the Safety Portal (Client Dashboard)
  return <Navigate to="/safety" replace />;
}

export default function App() {
  return (
    <AuthProvider>
      <RobotProvider>
        <BrowserRouter>
          <Routes>
            {/* Public Route */}
            <Route path="/login" element={<Login />} />

            {/* ─────────────────────────────────────────────────────────────────
                CLIENT ROUTE
                Standalone page: No DashboardLayout sidebar.
            ───────────────────────────────────────────────────────────────── */}
            <Route
              path="/safety"
              element={
                <ProtectedRoute>
                  <ClientDashboard />
                </ProtectedRoute>
              }
            />

            {/* ─────────────────────────────────────────────────────────────────
                ADMIN & SUPERADMIN ROUTES
                Wrapped in DashboardLayout (Sidebar + Layout).
            ───────────────────────────────────────────────────────────────── */}
            <Route
              element={
                <ProtectedRoute>
                  <DashboardLayout />
                </ProtectedRoute>
              }
            >
              {/* Primary Landing for Admins */}
              <Route path="/" element={<ControlRoom />} />

              {/* Navigation Routes */}
              <Route path="/inventory" element={<Inventory />} />
              <Route path="/clients" element={<Clients />} />
              <Route path="/telemetry" element={<LiveTelemetry />} />
              <Route path="/telemetry/:robotId" element={<LiveTelemetry />} />
              <Route path="/admin-control" element={<AdminManagement />} />
              <Route path="/anomalies" element={<AnomaliesPage />} />
              <Route path="/allocatePage" element={<AllocatePage />} />
              <Route path="/remote" element={<RemoteAccess />} />
              <Route path="/remote/:robotId" element={<RemoteAccess />} />
              <Route path="/locations" element={<LocationsPage />} />
              <Route path="/location/:locationId" element={<SiteSelection />} />
              <Route path="/location/:locationId/site/:siteId" element={<RoverSelection />} />
              <Route path="/location/:locationId/site/:siteId/rover/:roverId" element={<RoverDashboard />} />
            </Route>

            {/* Global Fallback / Role-based entry point */}
            <Route path="*" element={<RoleRedirect />} />
          </Routes>
        </BrowserRouter>
      </RobotProvider>
    </AuthProvider>
  );
}