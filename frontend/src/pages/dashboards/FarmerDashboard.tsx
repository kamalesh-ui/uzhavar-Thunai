import { useNavigate } from 'react-router-dom';
import {
  Calculator,
  Mic,
  ShieldCheck,
  Store,
  Tractor,
  TrendingUp,
} from 'lucide-react';
import { DashboardCard } from '../../components/DashboardCard';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';

export function FarmerDashboard() {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-emerald-800 to-emerald-600 p-6 text-white shadow-sm">
        <h1 className="text-2xl font-bold">
          {t.welcome}, {profile?.full_name || t.appName}
        </h1>
        <p className="mt-1 text-sm text-emerald-100">{t.farmerSubtitle}</p>
        {profile?.district && (
          <div className="mt-3 inline-flex rounded-full bg-white/15 px-3 py-1 text-xs font-medium">
            {profile.village ? `${profile.village}, ` : ''}
            {profile.district}
          </div>
        )}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DashboardCard
          icon={Store}
          title={t.modules.marketplaceTitle}
          description={t.modules.marketplaceDesc}
          onClick={() => navigate('/marketplace')}
        />
        <DashboardCard
          icon={TrendingUp}
          title={t.modules.marketPricesTitle}
          description={t.modules.marketPricesDesc}
          onClick={() => navigate('/market-prices')}
        />
        <DashboardCard
          icon={Calculator}
          title={t.modules.profitTitle}
          description={t.modules.profitDesc}
          onClick={() => navigate('/profit')}
        />
        <DashboardCard
          icon={Tractor}
          title={t.modules.equipmentTitle}
          description={t.modules.equipmentDesc}
          onClick={() => navigate('/equipment')}
        />
        <DashboardCard
          icon={ShieldCheck}
          title={t.modules.verificationTitle}
          description={t.modules.verificationDesc}
          onClick={() => navigate('/verification')}
        />
        <DashboardCard
          icon={Mic}
          title={t.modules.voiceTitle}
          description={t.modules.voiceDesc}
          onClick={() => navigate('/voice')}
        />
      </div>
    </main>
  );
}
