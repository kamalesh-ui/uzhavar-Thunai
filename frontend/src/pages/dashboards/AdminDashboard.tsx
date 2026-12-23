import { useNavigate } from 'react-router-dom';
import { Activity, ShieldAlert, Users } from 'lucide-react';
import { DashboardCard } from '../../components/DashboardCard';
import { useAuth } from '../../contexts/AuthContext';
import { useLanguage } from '../../contexts/LanguageContext';

export function AdminDashboard() {
  const { profile } = useAuth();
  const { t } = useLanguage();
  const navigate = useNavigate();

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-6 rounded-2xl bg-gradient-to-r from-slate-900 to-slate-700 p-6 text-white shadow-sm">
        <h1 className="text-2xl font-bold">
          {t.welcome}, {profile?.full_name || t.appName}
        </h1>
        <p className="mt-1 text-sm text-slate-200">{t.adminSubtitle}</p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        <DashboardCard
          icon={Users}
          title={t.modules.adminUsersTitle}
          description={t.modules.adminUsersDesc}
          onClick={() => navigate('/admin/manage')}
        />
        <DashboardCard
          icon={ShieldAlert}
          title={t.modules.adminVerifyTitle}
          description={t.modules.adminVerifyDesc}
          onClick={() => navigate('/admin/verification')}
        />
        <DashboardCard
          icon={Activity}
          title={t.modules.adminReportsTitle}
          description={t.modules.adminReportsDesc}
          onClick={() => navigate('/market-prices')}
        />
      </div>
    </main>
  );
}
