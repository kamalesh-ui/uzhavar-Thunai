import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { LanguageProvider, useLanguage } from './contexts/LanguageContext';
import { Navbar } from './components/Navbar';
import { ProtectedRoute } from './components/ProtectedRoute';
import { AuthPage } from './pages/AuthPage';
import { ProfilePage } from './pages/ProfilePage';
import { FarmerDashboard } from './pages/dashboards/FarmerDashboard';
import { BuyerDashboard } from './pages/dashboards/BuyerDashboard';
import { OwnerDashboard } from './pages/dashboards/OwnerDashboard';
import { AdminDashboard } from './pages/dashboards/AdminDashboard';
import { MarketplacePage } from './pages/MarketplacePage';
import { BuyerListingsPage } from './pages/BuyerListingsPage';
import { MarketPricesPage } from './pages/MarketPricesPage';
import { ProfitCalculatorPage } from './pages/ProfitCalculatorPage';
import { EquipmentPage } from './pages/EquipmentPage';
import { OwnerEquipmentPage } from './pages/OwnerEquipmentPage';
import { VoiceAssistantPage } from './pages/VoiceAssistantPage';
import { PriceVerificationPage } from './pages/PriceVerificationPage';
import { AdminVerificationPage } from './pages/AdminVerificationPage';
import { AdminManagePage } from './pages/AdminManagePage';
import { SellCropPage } from './pages/SellCropPage';
import { SchemesPage } from './pages/SchemesPage';

function RoleDashboardRouter() {
  const { user, profile, loading } = useAuth();
  const { t } = useLanguage();

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center text-slate-600">
        {t.loading}
      </div>
    );
  }

  const effectiveRole =
    profile?.role || (user?.user_metadata?.role as string | undefined) || 'farmer';

  switch (effectiveRole) {
    case 'buyer':
      return <BuyerDashboard />;
    case 'equipment_owner':
      return <OwnerDashboard />;
    case 'admin':
      return <AdminDashboard />;
    case 'farmer':
    default:
      return <FarmerDashboard />;
  }
}

export default function App() {
  return (
    <LanguageProvider>
      <AuthProvider>
        <BrowserRouter>
          <div className="min-h-screen bg-slate-50">
            <Navbar />
            <Routes>
              <Route path="/auth" element={<AuthPage />} />
              <Route
                path="/"
                element={
                  <ProtectedRoute>
                    <RoleDashboardRouter />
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
                path="/schemes"
                element={
                  <ProtectedRoute>
                    <SchemesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/sell"
                element={
                  <ProtectedRoute allowedRoles={['farmer', 'buyer', 'admin']}>
                    <SellCropPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/marketplace"
                element={
                  <ProtectedRoute allowedRoles={['farmer', 'buyer', 'admin']}>
                    <MarketplacePage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/buyer/listings"
                element={
                  <ProtectedRoute allowedRoles={['buyer', 'admin']}>
                    <BuyerListingsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/market-prices"
                element={
                  <ProtectedRoute>
                    <MarketPricesPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/profit"
                element={
                  <ProtectedRoute>
                    <ProfitCalculatorPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/equipment"
                element={
                  <ProtectedRoute>
                    <EquipmentPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/owner/equipment"
                element={
                  <ProtectedRoute allowedRoles={['equipment_owner', 'admin']}>
                    <OwnerEquipmentPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/voice"
                element={
                  <ProtectedRoute>
                    <VoiceAssistantPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/verification"
                element={
                  <ProtectedRoute allowedRoles={['farmer', 'admin']}>
                    <PriceVerificationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/verification"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminVerificationPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/manage"
                element={
                  <ProtectedRoute allowedRoles={['admin']}>
                    <AdminManagePage />
                  </ProtectedRoute>
                }
              />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Routes>
          </div>
        </BrowserRouter>
      </AuthProvider>
    </LanguageProvider>
  );
}
