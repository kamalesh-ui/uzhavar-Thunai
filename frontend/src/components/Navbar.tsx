import { Link } from 'react-router-dom';
import { Globe, LogOut, Sprout, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { roleLabels } from '../i18n/translations';

export function Navbar() {
  const { user, profile, signOut } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();

  return (
    <header className="sticky top-0 z-30 border-b border-emerald-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2 text-emerald-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
            <Sprout className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="text-base font-bold">{t.appName}</div>
            {profile && (
              <div className="text-xs font-medium text-emerald-700">
                {roleLabels[language][profile.role]}
              </div>
            )}
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLanguage}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            aria-label="Toggle language"
          >
            <Globe className="h-4 w-4 text-emerald-700" />
            <span>{language === 'ta' ? 'EN' : 'தமிழ்'}</span>
          </button>

          {user && (
            <>
              <Link
                to="/profile"
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <User className="h-4 w-4" />
                <span className="hidden sm:inline">{t.profile}</span>
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">{t.logout}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
