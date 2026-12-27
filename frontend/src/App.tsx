import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { ThemeProvider } from './context/ThemeContext';
import { ToastProvider } from './context/ToastContext';
import { AuthProvider } from './context/AuthContext';
import { SocketProvider } from './context/SocketContext';
import { PublicLayout } from './layouts/PublicLayout';
import { ProtectedRoute } from './components/ProtectedRoute';

import { HomePage } from './pages/public/HomePage';
import { ExploreEventsPage } from './pages/public/ExploreEventsPage';
import { EventDetailsPage } from './pages/public/EventDetailsPage';
import { AboutPage, ContactPage, PrivacyPage, TermsPage } from './pages/public/InfoPages';
import { LoginPage, RegisterPage, ForgotPasswordPage, ResetPasswordPage, VerifyEmailPage } from './pages/auth/AuthPages';
import { AttendeeDashboard } from './pages/attendee/AttendeeDashboard';
import { BookingDetailPage } from './pages/attendee/BookingDetailPage';
import { OrganizerDashboard } from './pages/organizer/OrganizerDashboard';
import { AdminDashboard } from './pages/admin/AdminDashboard';
import { ScannerPage } from './pages/scanner/ScannerPage';

export default function App() {
  return (
    <ThemeProvider>
      <ToastProvider>
        <AuthProvider>
          <SocketProvider>
            <BrowserRouter>
              <Routes>
                {/* Public website */}
                <Route element={<PublicLayout />}>
                  <Route path="/" element={<HomePage />} />
                  <Route path="/events" element={<ExploreEventsPage />} />
                  <Route path="/events/:id" element={<EventDetailsPage />} />
                  <Route path="/about" element={<AboutPage />} />
                  <Route path="/contact" element={<ContactPage />} />
                  <Route path="/privacy" element={<PrivacyPage />} />
                  <Route path="/terms" element={<TermsPage />} />
                  <Route path="/login" element={<LoginPage />} />
                  <Route path="/register" element={<RegisterPage />} />
                  <Route path="/forgot-password" element={<ForgotPasswordPage />} />
                  <Route path="/reset-password" element={<ResetPasswordPage />} />
                  <Route path="/verify-email" element={<VerifyEmailPage />} />
                  <Route
                    path="/bookings/:id"
                    element={
                      <ProtectedRoute>
                        <BookingDetailPage />
                      </ProtectedRoute>
                    }
                  />
                </Route>

                {/* Role dashboards */}
                <Route
                  path="/dashboard"
                  element={
                    <ProtectedRoute roles={['attendee', 'organizer', 'super_admin', 'staff']}>
                      <AttendeeDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/organizer/dashboard"
                  element={
                    <ProtectedRoute roles={['organizer', 'super_admin']}>
                      <OrganizerDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/admin/dashboard"
                  element={
                    <ProtectedRoute roles={['super_admin']}>
                      <AdminDashboard />
                    </ProtectedRoute>
                  }
                />
                <Route
                  path="/scanner"
                  element={
                    <ProtectedRoute roles={['staff', 'organizer', 'super_admin']}>
                      <ScannerPage />
                    </ProtectedRoute>
                  }
                />

                <Route path="*" element={<Navigate to="/" replace />} />
              </Routes>
            </BrowserRouter>
          </SocketProvider>
        </AuthProvider>
      </ToastProvider>
    </ThemeProvider>
  );
}
