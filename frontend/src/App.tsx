import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';

// Import Layouts
import Layout from './components/Layout'; // Layout khusus Admin
import TherapistLayout from './components/TherapistLayout'; // Layout khusus Therapist/Bidan

// Import Halaman Admin
import Dashboard from './pages/Dashboard';
import MasterData from './pages/MasterData';
import Verification from './pages/Verification';
import Reports from './pages/Reports';
import AuditLog from './pages/AuditLog';
import Reservation from './pages/Reservation';
import Settings from './pages/Settings';
import AdminSchedules from './pages/AdminSchedules';
import UserAdd from './pages/AddUser';
import CommissionPayouts from './pages/CommissionPayouts';

// Import Halaman Public
import Login from './pages/Login';
import CustomerBooking from './pages/CustomerBooking';

// Import Halaman Therapist
import TherapistDashboard from './pages/therapist/TherapistDashboard';
import TherapistSchedules from './pages/therapist/TherapistSchedules';
import StartService from './pages/therapist/StartService';
import SubmitReport from './pages/therapist/SubmitReport';
import TherapistReport from './pages/therapist/TherapistReport';
import TherapistSettings from './pages/therapist/TherapistSettings';
import TherapistCommissions from './pages/therapist/TherapistCommissions';

// ==========================================
// KOMPONEN PROTECTED ROUTE (PENGAMAN JALUR)
// ==========================================
const ProtectedRoute = ({
  children,
  allowedRoles
}: {
  children: React.ReactNode;
  allowedRoles: string[];
}) => {
  const userStr = localStorage.getItem('user_session');

  // 1. Jika belum login (tidak ada sesi), lempar kembali ke halaman Login
  if (!userStr) {
    return <Navigate to="/login" replace />;
  }

  try {
    const user = JSON.parse(userStr);

    // 2. Jika sudah login tapi rolenya tidak diizinkan mengakses halaman ini
    if (!allowedRoles.includes(user.role)) {
      // Tendang ke halaman utama masing-masing role agar tidak tersesat
      if (user.role === 'therapist') {
        return <Navigate to="/therapist" replace />;
      }
      if (user.role === 'admin') {
        return <Navigate to="/" replace />;
      }
      return <Navigate to="/login" replace />;
    }
  } catch (error) {
    // Jika data session corrupt/rusak, bersihkan dan tendang ke login
    localStorage.clear();
    return <Navigate to="/login" replace />;
  }

  // 3. Jika aman dan role sesuai, izinkan masuk (render komponen anaknya)
  return <>{children}</>;
};

export default function App() {
  return (
    <BrowserRouter>
      <Routes>
        {/* ==========================================
            PUBLIC ROUTE (Tanpa Layout/Sidebar)
            ========================================= */}
        <Route path="/login" element={<Login />} />
        <Route path="/booking" element={<CustomerBooking />} />

        {/* ==========================================
            PROTECTED ROUTES KHUSUS THERAPIST / BIDAN
            ========================================== */}
        <Route
          path="/therapist/*"
          element={
            <ProtectedRoute allowedRoles={['therapist']}>
              <TherapistLayout>
                <Routes>
                  {/* Base path /therapist akan merender Dashboard Terapis */}
                  <Route path="/" element={<TherapistDashboard />} />

                  {/* Rute Halaman Jadwal Kerja Terapis */}
                  <Route path="/schedule" element={<TherapistSchedules />} />

                  {/* Menggunakan parameter :id agar fleksibel saat memproses data spesifik */}
                  <Route path="/start-service/:id" element={<StartService />} />
                  <Route path="/start-service" element={<StartService />} />

                  <Route path="/submit-report/:id" element={<SubmitReport />} />
                  <Route path="/submit-report" element={<SubmitReport />} />

                  <Route path="/TherapistReport/:id" element={<TherapistReport />} />
                  <Route path="/TherapistReport" element={<TherapistReport />} />

                  <Route path="/commissions" element={<TherapistCommissions />} />

                  {/* TAMBAHAN ROUTE: Halaman Pengaturan (Settings) Terapis */}
                  <Route path="/settings" element={<TherapistSettings />} />

                  {/* Catch-all jika route internal terapis tidak ditemukan */}
                  <Route path="*" element={<Navigate to="/therapist" replace />} />
                </Routes>
              </TherapistLayout>
            </ProtectedRoute>
          }
        />

        {/* ==========================================
            PROTECTED ROUTES KHUSUS ADMIN
            ========================================== */}
        <Route
          path="/*"
          element={
            <ProtectedRoute allowedRoles={['admin']}>
              <Layout>
                <Routes>
                  <Route path="/" element={<Dashboard />} />
                  <Route path="/admin-schedule" element={<AdminSchedules />} />
                  <Route path="/master-data" element={<MasterData />} />
                  <Route path="/verify" element={<Verification />} />
                  <Route path="/commission-payouts" element={<CommissionPayouts />} />
                  <Route path="/reports" element={<Reports />} />
                  <Route path="/audit-log" element={<AuditLog />} />
                  <Route path="/reservation" element={<Reservation />} />
                  <Route path="/add-user" element={<UserAdd />} />
                  <Route path="/settings" element={<Settings />} />

                  {/* Catch-all jika route admin tidak ditemukan */}
                  <Route path="*" element={<Navigate to="/" replace />} />
                </Routes>
              </Layout>
            </ProtectedRoute>
          }
        />
      </Routes>
    </BrowserRouter>
  );
}