import { useNavigate } from 'react-router-dom';
import {
  Landmark,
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
  const { language, t } = useLanguage();
  const isTa = language === 'ta';
  const navigate = useNavigate();

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-5 rounded-2xl bg-gradient-to-r from-emerald-800 to-emerald-600 p-6 text-white shadow-sm">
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

      {/* Prominent Voice Assistant Hero Bar */}
      <button
        type="button"
        onClick={() => navigate('/voice')}
        className="mb-6 flex w-full items-center gap-4 rounded-2xl border border-emerald-200 bg-white p-4 text-left shadow-sm transition hover:border-emerald-400 hover:shadow-md"
      >
        <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-700 text-white shadow-sm">
          <Mic className="h-6 w-6" />
        </div>
        <div className="flex-1">
          <div className="text-base font-bold text-slate-900">{t.modules.voiceTitle}</div>
          <div className="text-xs text-slate-600">{t.modules.voiceDesc}</div>
        </div>
        <span className="hidden rounded-xl bg-emerald-50 px-3 py-1.5 text-xs font-semibold text-emerald-800 sm:inline-block">
          {isTa ? 'பேச அழுத்தவும்' : 'Tap to speak'}
        </span>
      </button>

      {/* 4 clean, non-overlapping farmer cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <DashboardCard
          icon={Store}
          title={isTa ? 'பயிர் விற்பனை & சிறந்த வாய்ப்புகள்' : 'Sell Crop & Best Offers'}
          description={
            isTa
              ? 'வியாபாரிகள் மற்றும் அரசு சந்தை விலைகளை போக்குவரத்து செலவுடன் ஒப்பிட்டு விசாரணை அனுப்புங்கள்.'
              : 'Auto-compare registered buyers & govt mandi prices with transport cost, then send enquiries.'
          }
          onClick={() => navigate('/sell')}
        />
        <DashboardCard
          icon={TrendingUp}
          title={t.modules.marketPricesTitle}
          description={t.modules.marketPricesDesc}
          onClick={() => navigate('/market-prices')}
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
          icon={Landmark}
          title={isTa ? 'வங்கிக் கடன்கள் & அரசுத் திட்டங்கள்' : 'Bank Loans & Govt Schemes'}
          description={
            isTa
              ? 'தமிழ்நாடு மற்றும் மத்திய அரசு திட்டங்கள், தகுதிச் சோதனை மற்றும் விண்ணப்ப இணைப்புகள்.'
              : 'Explore Tamil Nadu & Indian schemes, check eligibility, steps, and official apply links.'
          }
          onClick={() => navigate('/schemes')}
        />
      </div>
    </main>
  );
}
