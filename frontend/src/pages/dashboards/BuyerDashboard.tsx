import { useNavigate } from 'react-router-dom';
import { Inbox, PackagePlus, TrendingUp } from 'lucide-react';
import { DashboardCard } from '../../components/DashboardCard';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';

export function BuyerDashboard() {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-teal-800 to-teal-600 p-6 text-white shadow-sm">
        <h1 className="text-2xl font-bold">
          {t.welcome}, {profile?.full_name || t.appName}
        </h1>
        <p className="mt-1 text-sm text-teal-100">{t.buyerSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DashboardCard
          icon={PackagePlus}
          title={t.modules.myListingsTitle}
          description={t.modules.myListingsDesc}
          onClick={() => navigate('/buyer/listings?tab=listings')}
        />
        <DashboardCard
          icon={Inbox}
          title={t.modules.enquiriesTitle}
          description={t.modules.enquiriesDesc}
          onClick={() => navigate('/buyer/listings?tab=enquiries')}
        />
        <DashboardCard
          icon={TrendingUp}
          title={t.modules.marketPricesTitle}
          description={t.modules.marketPricesDesc}
          onClick={() => navigate('/market-prices')}
        />
      </div>
    </main>
  );
}
