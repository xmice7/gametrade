import { lazy, Suspense } from "react";
import { Navigate, Route, Routes } from "react-router-dom";
import { Layout } from "./components/Layout";
import { ProtectedRoute } from "./components/ProtectedRoute";
import { LoadingSpinner } from "./components/UiPrimitives";
import { CatalogPage } from "./pages/CatalogPage";
import { FinancesPage } from "./pages/FinancesPage";
import { HomePage } from "./pages/HomePage";
import { MessagesPage } from "./pages/MessagesPage";
import { MyOrdersPage } from "./pages/MyOrdersPage";
import { SalesPage } from "./pages/SalesPage";

const LoginPage = lazy(() => import("./pages/AuthPages").then((m) => ({ default: m.LoginPage })));
const RegisterPage = lazy(() =>
  import("./pages/AuthPages").then((m) => ({ default: m.RegisterPage }))
);
const VerifyEmailPage = lazy(() =>
  import("./pages/AuthPages").then((m) => ({ default: m.VerifyEmailPage }))
);
const ForgotPasswordPage = lazy(() =>
  import("./pages/AuthPages").then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import("./pages/AuthPages").then((m) => ({ default: m.ResetPasswordPage }))
);
const PrivacyPolicyPage = lazy(() =>
  import("./pages/LegalPages").then((m) => ({ default: m.PrivacyPolicyPage }))
);
const TermsPage = lazy(() => import("./pages/LegalPages").then((m) => ({ default: m.TermsPage })));

const ServiceDetailsPage = lazy(() =>
  import("./pages/ServiceDetailsPage").then((m) => ({ default: m.ServiceDetailsPage }))
);
const ServiceConfiguratorPage = lazy(() =>
  import("./pages/ServiceConfiguratorPage").then((m) => ({ default: m.ServiceConfiguratorPage }))
);
const OfferEditorPage = lazy(() =>
  import("./pages/OfferEditorPage").then((m) => ({ default: m.OfferEditorPage }))
);
const CheckoutPage = lazy(() =>
  import("./pages/CheckoutPage").then((m) => ({ default: m.CheckoutPage }))
);
const StripeSandboxPage = lazy(() =>
  import("./pages/StripeSandboxPage").then((m) => ({ default: m.StripeSandboxPage }))
);
const PaymentResultPage = lazy(() =>
  import("./pages/PaymentResultPage").then((m) => ({ default: m.PaymentResultPage }))
);

const OrderDetailsPage = lazy(() =>
  import("./pages/OrderDetailsPage").then((m) => ({ default: m.OrderDetailsPage }))
);
const ProfilePage = lazy(() =>
  import("./pages/ProfilePage").then((m) => ({ default: m.ProfilePage }))
);
const NotFoundPage = lazy(() =>
  import("./pages/NotFoundPage").then((m) => ({ default: m.NotFoundPage }))
);

const AdminDashboardPage = lazy(() =>
  import("./pages/AdminDashboardPage").then((m) => ({ default: m.AdminDashboardPage }))
);
const AdminUsersPage = lazy(() =>
  import("./pages/AdminUsersPage").then((m) => ({ default: m.AdminUsersPage }))
);
const AdminServicesPage = lazy(() =>
  import("./pages/AdminServicesPage").then((m) => ({ default: m.AdminServicesPage }))
);
const AdminOrdersPage = lazy(() =>
  import("./pages/AdminOrdersPage").then((m) => ({ default: m.AdminOrdersPage }))
);
const AdminPaymentsPage = lazy(() =>
  import("./pages/AdminPaymentsPage").then((m) => ({ default: m.AdminPaymentsPage }))
);
const AdminReportsPage = lazy(() =>
  import("./pages/AdminReportsPage").then((m) => ({ default: m.AdminReportsPage }))
);

export default function App() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-canvas">
          <LoadingSpinner label="Завантаження сторінки..." />
        </div>
      }
    >
      <Routes>

        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />

        <Route element={<Layout />}>

          <Route path="/" element={<HomePage />} />
          <Route path="/catalog" element={<CatalogPage />} />
          <Route path="/services/:slug" element={<ServiceDetailsPage />} />
          <Route path="/services/:slug/configure" element={<ServiceConfiguratorPage />} />

          <Route path="/verify-email" element={<VerifyEmailPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/privacy" element={<PrivacyPolicyPage />} />
          <Route path="/terms" element={<TermsPage />} />

          <Route
            path="/orders"
            element={
              <ProtectedRoute>
                <MyOrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/orders/:id"
            element={
              <ProtectedRoute>
                <OrderDetailsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sales"
            element={
              <ProtectedRoute>
                <SalesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sell"
            element={
              <ProtectedRoute>
                <OfferEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/lots/:id/edit"
            element={
              <ProtectedRoute>
                <OfferEditorPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/finances"
            element={
              <ProtectedRoute>
                <FinancesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/messages"
            element={
              <ProtectedRoute>
                <MessagesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/profile"
            element={
              <ProtectedRoute>
                <ProfilePage />
              </ProtectedRoute>
            }
          />

          <Route
            path="/checkout/:orderId"
            element={
              <ProtectedRoute>
                <CheckoutPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/sandbox/stripe/:sessionId"
            element={
              <ProtectedRoute>
                <StripeSandboxPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payment/result"
            element={
              <ProtectedRoute>
                <PaymentResultPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/payments/result"
            element={
              <ProtectedRoute>
                <PaymentResultPage />
              </ProtectedRoute>
            }
          />

          <Route path="/dashboard" element={<Navigate to="/orders" replace />} />
          <Route path="/booster" element={<Navigate to="/sales" replace />} />

          <Route
            path="/admin"
            element={
              <ProtectedRoute roles={["administrator"]}>
                <AdminDashboardPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/users"
            element={
              <ProtectedRoute roles={["administrator"]}>
                <AdminUsersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/services"
            element={
              <ProtectedRoute roles={["administrator"]}>
                <AdminServicesPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/orders"
            element={
              <ProtectedRoute roles={["administrator"]}>
                <AdminOrdersPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/payments"
            element={
              <ProtectedRoute roles={["administrator"]}>
                <AdminPaymentsPage />
              </ProtectedRoute>
            }
          />
          <Route
            path="/admin/reports"
            element={
              <ProtectedRoute roles={["administrator"]}>
                <AdminReportsPage />
              </ProtectedRoute>
            }
          />

          <Route path="*" element={<NotFoundPage />} />
        </Route>
      </Routes>
    </Suspense>
  );
}
