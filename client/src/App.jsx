import { useEffect } from 'react';
import { Route, Routes, useLocation } from 'react-router-dom';
import StorefrontLayout from './layouts/StorefrontLayout.jsx';
import AuthLayout from './layouts/AuthLayout.jsx';
import AdminLayout from './layouts/AdminLayout.jsx';
import ProtectedRoute from './components/common/ProtectedRoute.jsx';
import HomePage from './pages/storefront/HomePage.jsx';
import CatalogPage from './pages/storefront/CatalogPage.jsx';
import ProductDetailPage from './pages/storefront/ProductDetailPage.jsx';
import ProfilePage from './pages/storefront/ProfilePage.jsx';
import CartPage from './pages/storefront/CartPage.jsx';
import CheckoutPage from './pages/storefront/CheckoutPage.jsx';
import OrderConfirmationPage from './pages/storefront/OrderConfirmationPage.jsx';
import OrdersPage from './pages/storefront/OrdersPage.jsx';
import OrderDetailPage from './pages/storefront/OrderDetailPage.jsx';
import NotFoundPage from './pages/storefront/NotFoundPage.jsx';
import LoginPage from './pages/auth/LoginPage.jsx';
import RegisterPage from './pages/auth/RegisterPage.jsx';
import ForgotPasswordPage from './pages/auth/ForgotPasswordPage.jsx';
import ResetPasswordPage from './pages/auth/ResetPasswordPage.jsx';
import AdminDashboardPage from './pages/admin/AdminDashboardPage.jsx';
import AdminOrdersPage from './pages/admin/AdminOrdersPage.jsx';
import AdminProductsPage from './pages/admin/AdminProductsPage.jsx';
import AdminInventoryPage from './pages/admin/AdminInventoryPage.jsx';
import AdminPurchasingPage from './pages/admin/AdminPurchasingPage.jsx';
import AdminReturnsPage from './pages/admin/AdminReturnsPage.jsx';
import AdminPromotionsPage from './pages/admin/AdminPromotionsPage.jsx';
import AdminReviewsPage from './pages/admin/AdminReviewsPage.jsx';
import AdminCategoriesPage from './pages/admin/AdminCategoriesPage.jsx';
import AdminCustomersPage from './pages/admin/AdminCustomersPage.jsx';
import AdminTeamAuditPage from './pages/admin/AdminTeamAuditPage.jsx';
import AdminSettingsPage from './pages/admin/AdminSettingsPage.jsx';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export default function App() {
  return (
    <>
      <ScrollToTop />
      <Routes>
      {/* Storefront routes */}
      <Route element={<StorefrontLayout />}>
        <Route path="/" element={<HomePage />} />
        <Route path="/products" element={<CatalogPage />} />
        <Route path="/products/:idOrSlug" element={<ProductDetailPage />} />
        <Route path="/cart" element={<CartPage />} />
        <Route
          path="/checkout"
          element={
            <ProtectedRoute>
              <CheckoutPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders"
          element={
            <ProtectedRoute>
              <OrdersPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:id"
          element={
            <ProtectedRoute>
              <OrderDetailPage />
            </ProtectedRoute>
          }
        />
        <Route
          path="/orders/:id/confirmation"
          element={
            <ProtectedRoute>
              <OrderConfirmationPage />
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
        <Route path="*" element={<NotFoundPage />} />
      </Route>

      {/* Auth routes */}
      <Route element={<AuthLayout />}>
        <Route path="/login" element={<LoginPage />} />
        <Route path="/register" element={<RegisterPage />} />
        <Route path="/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/reset-password" element={<ResetPasswordPage />} />
      </Route>

      {/* Admin & Staff backoffice routes */}
      <Route
        path="/admin"
        element={
          <ProtectedRoute requireAdmin>
            <AdminLayout />
          </ProtectedRoute>
        }
      >
        <Route index element={<AdminDashboardPage />} />
        <Route path="orders" element={<AdminOrdersPage />} />
        <Route path="products" element={<AdminProductsPage />} />
        <Route path="inventory" element={<AdminInventoryPage />} />
        <Route path="purchasing" element={<AdminPurchasingPage />} />
        <Route path="returns" element={<AdminReturnsPage />} />
        <Route path="promotions" element={<AdminPromotionsPage />} />
        <Route path="reviews" element={<AdminReviewsPage />} />
        <Route path="categories" element={<AdminCategoriesPage />} />
        <Route path="customers" element={<AdminCustomersPage />} />
        <Route path="team" element={<AdminTeamAuditPage />} />
        <Route path="settings" element={<AdminSettingsPage />} />
      </Route>
      </Routes>
    </>
  );
}
