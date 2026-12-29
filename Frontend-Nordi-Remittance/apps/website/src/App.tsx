import { BrowserRouter as Router, Route, Routes } from "react-router-dom";
import { lazy, Suspense } from "react";

// Core imports
import MainLayout from "@layout/MainLayout";
import ToastContainer from "@components/ui/ToastContainer";
import { ErrorBoundary } from "@components/shared/ErrorBoundary";
import { NetworkStatusBanner } from "@components/shared/NetworkStatusBanner";
import { PageLoader } from "@components/ui/Spinner";
import ThemeProvider from "@contexts/ThemeProvider";
import { ProtectedRoute } from "@components/shared/ProtectedRoute";
import { useBranding } from "@hooks/queries/useBranding";
import { FloatingLiveChat } from "@components/support/FloatingLiveChat";
import { PwaInstallPrompt } from "@components/shared/PwaInstallPrompt";
import "./App.css";

// Landing Routes
const LandingRoutes = lazy(() => import("@pages/landing/Landing.routes"));

// Lazy load non-critical routes
const AdminLogin = lazy(() => import("@pages/auth/admin/AdminLogin"));
const AdminMainLayout = lazy(() => import("@pages/admin/app/AdminMainLayout"));
const UserMainLayout = lazy(() => import("@pages/client/app/UserMainLayout"));

// LandingPage component removed (moved to Landing.routes.tsx)

// ============================================================================
// MAIN APP COMPONENT
// ============================================================================
function App() {
  // Fetch & sync global site branding (logo, brand name, document title, favicon)
  useBranding();

  return (
    <ErrorBoundary>
      <ThemeProvider>
        {/* Global Network Status Banner */}
        <NetworkStatusBanner />

        <Router basename="/">
          {/* Global Toast Notifications */}
          <ToastContainer />

          <Suspense fallback={<PageLoader />}>
            <Routes>
              {/* Dashboard Routes (Independent from MainLayout) */}
              {/* Admin Section */}
              <Route path="/admin" element={<AdminLogin />} />
              <Route
                path="/admin/*"
                element={
                  <ProtectedRoute allowedRoles={["super_admin", "admin", "compliance_officer", "support_agent", "analyst"]}>
                    <AdminMainLayout />
                  </ProtectedRoute>
                }
              />

              {/* Customer Section */}
              <Route
                path="/customer/*"
                element={
                  <ProtectedRoute allowedRoles={["user"]}>
                    <UserMainLayout />
                  </ProtectedRoute>
                }
              />

              {/* Public/MainLayout routes */}
              <Route
                path="/*"
                element={
                  <MainLayout>
                    <LandingRoutes />
                  </MainLayout>
                }
              />
            </Routes>
          </Suspense>

          {/* Global Floating Live Chat (Visitors, Customers & Admin Multi-Chat Desk) */}
          <FloatingLiveChat />
          <PwaInstallPrompt />
        </Router>
      </ThemeProvider>
    </ErrorBoundary>
  );
}

export default App;
