import { useNavigate } from 'react-router-dom';
import { CalendarCheck2, Tractor } from 'lucide-react';
import { DashboardCard } from '../../components/DashboardCard';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';

export function OwnerDashboard() {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-amber-700 to-amber-500 p-6 text-white shadow-sm">
        <h1 className="text-2xl font-bold">
          {t.welcome}, {profile?.full_name || t.appName}
        </h1>
        <p className="mt-1 text-sm text-amber-100">{t.ownerSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DashboardCard
          icon={Tractor}
          title={t.modules.myEquipmentTitle}
          description={t.modules.myEquipmentDesc}
          onClick={() => navigate('/owner/equipment?tab=listings')}
        />
        <DashboardCard
          icon={CalendarCheck2}
          title={t.modules.rentalRequestsTitle}
          description={t.modules.rentalRequestsDesc}
          onClick={() => navigate('/owner/equipment?tab=requests')}
        />
      </div>
    </main>
  );
}
