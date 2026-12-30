import { useEffect } from "react";
import { Link, Route, Routes, useLocation } from "react-router-dom";
import { Compass, Home } from "lucide-react";
import { AdminRoute, GuestOnly, ProtectedRoute } from "./components/ProtectedRoute.jsx";
import AppLayout from "./components/AppLayout.jsx";
import LandingPage from "./pages/Landing.jsx";
import LoginPage from "./pages/Login.jsx";
import SignUpPage from "./pages/SignUp.jsx";
import ForgotPasswordPage from "./pages/ForgotPassword.jsx";
import ResetPasswordPage from "./pages/ResetPassword.jsx";
import OnboardingPage from "./pages/Onboarding.jsx";
import DashboardPage from "./pages/Dashboard.jsx";
import DiscoverPage from "./pages/Discover.jsx";
import OpportunityDetailsPage from "./pages/OpportunityDetails.jsx";
import RecommendationsPage from "./pages/Recommendations.jsx";
import SavedPage from "./pages/Saved.jsx";
import ApplicationsPage from "./pages/Applications.jsx";
import CalendarPage from "./pages/Calendar.jsx";
import NotificationsPage from "./pages/Notifications.jsx";
import SettingsPage from "./pages/Settings.jsx";
import AdminPage from "./pages/Admin.jsx";

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo({ top: 0, behavior: "instant" in window ? "instant" : "auto" });
  }, [pathname]);
  return null;
}

function NotFoundPage() {
  return (
    <div className="flex min-h-screen flex-col items-center justify-center bg-slate-50 px-6 text-center">
      <span className="flex h-16 w-16 items-center justify-center rounded-2xl bg-brand-50 text-brand-600">
        <Compass className="h-8 w-8" />
      </span>
      <p className="mt-5 text-xs font-bold uppercase tracking-widest text-brand-600">Error 404</p>
      <h1 className="mt-1.5 text-3xl font-extrabold tracking-tight text-slate-900">This page could not be found</h1>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-slate-500">
        The page you&apos;re looking for may have been moved, or the link might be mistyped. Let&apos;s get you back to discovering opportunities.
      </p>
      <div className="mt-6 flex flex-wrap justify-center gap-2.5">
        <Link to="/" className="btn btn-primary btn-md">
          <Home className="h-4 w-4" /> Go to home
        </Link>
        <Link to="/discover" className="btn btn-secondary btn-md">
          <Compass className="h-4 w-4" /> Browse opportunities
        </Link>
      </div>
    </div>
  );
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
        {/* Public */}
        <Route path="/" element={<LandingPage />} />
        <Route path="/login" element={<GuestOnly><LoginPage /></GuestOnly>} />
        <Route path="/signup" element={<GuestOnly><SignUpPage /></GuestOnly>} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />

        {/* Onboarding (authenticated but not yet onboarded) */}
        <Route
          path="/onboarding"
          element={
            <ProtectedRoute allowUnonboarded>
              <OnboardingPage />
            </ProtectedRoute>
          }
        />

        {/* Authenticated app shell */}
        <Route
          element={
            <ProtectedRoute>
              <AppLayout />
            </ProtectedRoute>
          }
        >
          <Route path="/dashboard" element={<DashboardPage />} />
          <Route path="/discover" element={<DiscoverPage />} />
          <Route path="/opportunities/:id" element={<OpportunityDetailsPage />} />
          <Route path="/recommendations" element={<RecommendationsPage />} />
          <Route path="/saved" element={<SavedPage />} />
          <Route path="/applications" element={<ApplicationsPage />} />
          <Route path="/calendar" element={<CalendarPage />} />
          <Route path="/notifications" element={<NotificationsPage />} />
          <Route path="/settings" element={<SettingsPage />} />
          <Route
            path="/admin"
            element={
              <AdminRoute>
                <AdminPage />
              </AdminRoute>
            }
          />
        </Route>

        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </>
  );
}
