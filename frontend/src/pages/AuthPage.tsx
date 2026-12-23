import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AlertTriangle, Sprout } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { apiRequest } from '../lib/api';
import { roleLabels } from '../i18n/translations';
import { TAMIL_NADU_DISTRICTS, type UserRole } from '../types';

type RegisterRole = Exclude<UserRole, 'admin'>;

export function AuthPage() {
  const { signIn, signUp, isConfigured } = useAuth();
  const { language, t } = useLanguage();
  const navigate = useNavigate();

  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [fullName, setFullName] = useState('');
  const [phone, setPhone] = useState('');
  const [role, setRole] = useState<RegisterRole>('farmer');
  const [district, setDistrict] = useState('');
  const [village, setVillage] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    setSubmitting(true);

    try {
      if (mode === 'login') {
        const res = await signIn(email, password);
        if (res.error) setError(res.error);
        else navigate('/');
      } else {
        const cleanPhone = phone.replace(/\D/g, '').replace(/^91(?=\d{10}$)/, '');
        if (!/^[6-9]\d{9}$/.test(cleanPhone)) {
          setError(
            language === 'ta'
              ? 'சரியான 10 இலக்க மொபைல் எண்ணை உள்ளிடவும் (எ.கா. 9876543210).'
              : 'Please enter a valid 10-digit Indian mobile number (e.g. 9876543210).'
          );
          return;
        }

        try {
          const check = await apiRequest<{ valid: boolean; available: boolean }>(
            `/api/auth/check-phone?phone=${encodeURIComponent(cleanPhone)}`
          );
          if (!check.available) {
            setError(
              language === 'ta'
                ? 'இந்த மொபைல் எண் ஏற்கனவே பதிவு செய்யப்பட்டுள்ளது.'
                : 'This phone number is already registered with another account.'
            );
            return;
          }
        } catch {
          // Database unique index on profiles.phone still blocks duplicates on insert
        }

        const res = await signUp({
          email,
          password,
          fullName,
          phone: cleanPhone,
          role,
          district,
          village,
          language,
        });
        if (res.error) setError(res.error);
        else if (res.needsConfirmation) setMessage(t.checkEmail);
        else navigate('/');
      }
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="mx-auto flex min-h-[calc(100vh-4rem)] max-w-md flex-col justify-center px-4 py-8">
      <div className="rounded-2xl border border-emerald-100 bg-white p-6 shadow-sm sm:p-8">
        <div className="mb-6 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-2xl bg-emerald-700 text-white">
            <Sprout className="h-7 w-7" />
          </div>
          <h1 className="text-2xl font-bold text-slate-900">{t.appName}</h1>
          <p className="mt-1 text-sm text-slate-600">{t.appTagline}</p>
        </div>

        {!isConfigured && (
          <div className="mb-5 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-600" />
              <span>{t.configMissingTitle}</span>
            </div>
            <p className="mt-1 text-xs leading-relaxed text-amber-800">
              {t.configMissingBody}
            </p>
          </div>
        )}

        <div className="mb-5 grid grid-cols-2 rounded-xl bg-slate-100 p-1">
          <button
            type="button"
            onClick={() => {
              setMode('login');
              setError(null);
              setMessage(null);
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition ${
              mode === 'login'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.login}
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
              setMessage(null);
            }}
            className={`rounded-lg py-2 text-sm font-semibold transition ${
              mode === 'register'
                ? 'bg-white text-emerald-800 shadow-sm'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {t.register}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {mode === 'register' && (
            <>
              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t.role}
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(['farmer', 'buyer', 'equipment_owner'] as RegisterRole[]).map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => setRole(r)}
                      className={`rounded-xl border px-2 py-2.5 text-center text-xs font-semibold transition ${
                        role === r
                          ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {roleLabels[language][r]}
                    </button>
                  ))}
                </div>
                <p className="mt-1.5 text-xs text-slate-500">{t.adminNote}</p>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t.fullName}
                </label>
                <input
                  type="text"
                  required
                  value={fullName}
                  onChange={(e) => setFullName(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    {t.phone}
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="9876543210"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-sm font-medium text-slate-700">
                    {t.district}
                  </label>
                  <select
                    required
                    value={district}
                    onChange={(e) => setDistrict(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                  >
                    <option value="">{t.selectDistrict}</option>
                    {TAMIL_NADU_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div>
                <label className="mb-1 block text-sm font-medium text-slate-700">
                  {t.village}
                </label>
                <input
                  type="text"
                  value={village}
                  onChange={(e) => setVillage(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
                />
              </div>
            </>
          )}

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t.email}
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700">
              {t.password}
            </label>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none focus:ring-2 focus:ring-emerald-100"
            />
          </div>

          {error && (
            <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-sm text-red-700">
              {error}
            </div>
          )}

          {message && (
            <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-sm text-emerald-800">
              {message}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !isConfigured}
            className="w-full rounded-xl bg-emerald-700 py-3 text-sm font-semibold text-white transition hover:bg-emerald-800 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {submitting ? t.loading : mode === 'login' ? t.login : t.register}
          </button>
        </form>
      </div>
    </div>
  );
}
