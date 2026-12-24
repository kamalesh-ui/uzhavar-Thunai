import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  FileText,
  Landmark,
  Search,
  Sparkles,
  XCircle,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';

interface EligibilityResult {
  status: 'likely_eligible' | 'check_details' | 'not_eligible';
  reasons_en: string[];
  reasons_ta: string[];
  missing_en: string[];
  missing_ta: string[];
}

interface SchemeItem {
  id: string;
  name_en: string;
  name_ta: string;
  level: 'central' | 'tamil_nadu' | 'bank_loan';
  category: string;
  summary_en: string;
  summary_ta: string;
  benefits_en: string;
  benefits_ta: string;
  documents_required: string[];
  application_steps_en: string[];
  application_steps_ta: string[];
  official_url: string;
  source_name: string;
  eligibility?: EligibilityResult;
}

interface SearchResponse {
  retrieval_mode: string;
  ai_answer: string | null;
  schemes: SchemeItem[];
  disclaimer_en: string;
  disclaimer_ta: string;
}

const LEVEL_BADGE: Record<string, { labelEn: string; labelTa: string; cls: string }> = {
  central: { labelEn: 'Central (India)', labelTa: 'மத்திய அரசு', cls: 'bg-indigo-50 text-indigo-800' },
  tamil_nadu: { labelEn: 'Tamil Nadu', labelTa: 'தமிழ்நாடு அரசு', cls: 'bg-emerald-50 text-emerald-800' },
  bank_loan: { labelEn: 'Bank Loan', labelTa: 'வங்கிக் கடன்', cls: 'bg-amber-50 text-amber-800' },
};

export function SchemesPage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [query, setQuery] = useState('');
  const [level, setLevel] = useState<'all' | 'central' | 'tamil_nadu' | 'bank_loan'>('all');
  const [landSize, setLandSize] = useState<'unknown' | 'landless' | 'marginal' | 'small' | 'medium_large'>('unknown');
  const [landOwnership, setLandOwnership] = useState<'unknown' | 'own' | 'tenant'>('unknown');
  const [category, setCategory] = useState<'general' | 'small_marginal' | 'sc_st' | 'women'>('general');
  const [hasAadhaarBank, setHasAadhaarBank] = useState<'unknown' | 'yes' | 'no'>('yes');
  const [need, setNeed] = useState('all');

  const [schemes, setSchemes] = useState<SchemeItem[]>([]);
  const [aiAnswer, setAiAnswer] = useState<string | null>(null);
  const [retrievalMode, setRetrievalMode] = useState<string>('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const runSearch = async (overrideLevel?: typeof level, overrideQuery?: string) => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<SearchResponse>('/api/schemes/search', {
        method: 'POST',
        body: JSON.stringify({
          query: overrideQuery ?? query,
          language,
          level: overrideLevel ?? level,
          profile: {
            state: 'Tamil Nadu',
            land_size: landSize,
            land_ownership: landOwnership,
            category,
            has_aadhaar_bank: hasAadhaarBank,
            need: need === 'all' ? null : need,
          },
        }),
      });
      setSchemes(data.schemes);
      setAiAnswer(data.ai_answer);
      setRetrievalMode(data.retrieval_mode);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load schemes.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    runSearch();
  }, []);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    runSearch();
  };

  const renderEligibilityBadge = (el?: EligibilityResult) => {
    if (!el) return null;
    if (el.status === 'likely_eligible') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 px-2.5 py-0.5 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="h-3.5 w-3.5" />
          <span>{isTa ? 'தகுதியிருக்க வாய்ப்பு' : 'Likely Eligible'}</span>
        </span>
      );
    }
    if (el.status === 'not_eligible') {
      return (
        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2.5 py-0.5 text-xs font-semibold text-red-800">
          <XCircle className="h-3.5 w-3.5" />
          <span>{isTa ? 'தகுதியில்லை' : 'Not Eligible'}</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-100 px-2.5 py-0.5 text-xs font-semibold text-amber-900">
        <AlertCircle className="h-3.5 w-3.5" />
        <span>{isTa ? 'விவரங்களைச் சரிபார்' : 'Check Details'}</span>
      </span>
    );
  };

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isTa ? 'முகப்பு' : 'Dashboard'}</span>
      </Link>

      <div className="flex flex-wrap items-center gap-2">
        <Landmark className="h-6 w-6 text-emerald-700" />
        <h1 className="text-2xl font-bold text-slate-900">
          {isTa ? 'வங்கிக் கடன்கள் & அரசுத் திட்டங்கள்' : 'Bank Loans & Govt Schemes'}
        </h1>
      </div>
      <p className="mt-1 text-sm text-slate-600">
        {isTa
          ? 'தமிழ்நாடு மற்றும் மத்திய அரசு திட்டங்களைக் கண்டறிந்து, உங்கள் தகுதி, தேவையான ஆவணங்கள் மற்றும் விண்ணப்ப இணைப்பைப் பெறுங்கள்.'
          : 'Find Tamil Nadu & Indian schemes and bank loans, check your eligibility, view application steps, and open official portals.'}
      </p>

      {/* Search + Eligibility Form */}
      <form
        onSubmit={handleSubmit}
        className="mt-5 space-y-4 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm"
      >
        <div className="flex flex-col gap-2 sm:flex-row">
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={
              isTa
                ? 'கேளுங்கள் (எ.கா. டிராக்டர் வாங்க கடன் / சொட்டு நீர் மானியம்)...'
                : 'Ask anything (e.g. loan to buy tractor, PM-KISAN, drip irrigation)...'
            }
            className="flex-1 rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <Search className="h-4 w-4" />
            <span>{loading ? (isTa ? 'தேடுகிறது...' : 'Searching...') : isTa ? 'தேடு' : 'Search'}</span>
          </button>
        </div>

        <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-5">
          <select
            value={landOwnership}
            onChange={(e) => setLandOwnership(e.target.value as any)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="unknown">{isTa ? 'நில உரிமை: தெரியாது' : 'Land: Not set'}</option>
            <option value="own">{isTa ? 'சொந்த நிலம் (பட்டா)' : 'Own Land (Patta)'}</option>
            <option value="tenant">{isTa ? 'குத்தகை / நிலமில்லை' : 'Tenant / Leased'}</option>
          </select>

          <select
            value={landSize}
            onChange={(e) => setLandSize(e.target.value as any)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="unknown">{isTa ? 'நில அளவு: அனைத்தும்' : 'Size: Any'}</option>
            <option value="landless">{isTa ? 'நிலமற்றவர்' : 'Landless'}</option>
            <option value="marginal">{isTa ? 'குறு (< 2.5 ஏக்கர்)' : 'Marginal (< 2.5 ac)'}</option>
            <option value="small">{isTa ? 'சிறு (2.5–5 ஏக்கர்)' : 'Small (2.5–5 ac)'}</option>
            <option value="medium_large">{isTa ? 'நடுத்தரம்/பெரிய (> 5)' : 'Medium/Large (> 5 ac)'}</option>
          </select>

          <select
            value={category}
            onChange={(e) => setCategory(e.target.value as any)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="general">{isTa ? 'பொது பிரிவு' : 'General'}</option>
            <option value="small_marginal">{isTa ? 'சிறு/குறு விவசாயி' : 'Small / Marginal'}</option>
            <option value="sc_st">SC / ST</option>
            <option value="women">{isTa ? 'பெண் விவசாயி' : 'Women Farmer'}</option>
          </select>

          <select
            value={hasAadhaarBank}
            onChange={(e) => setHasAadhaarBank(e.target.value as any)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="yes">{isTa ? 'ஆதார்+வங்கி: ஆம்' : 'Aadhaar+Bank: Yes'}</option>
            <option value="no">{isTa ? 'ஆதார்+வங்கி: இல்லை' : 'Aadhaar+Bank: No'}</option>
            <option value="unknown">{isTa ? 'ஆதார்+வங்கி: தெரியாது' : 'Aadhaar+Bank: Unsure'}</option>
          </select>

          <select
            value={need}
            onChange={(e) => setNeed(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-xs"
          >
            <option value="all">{isTa ? 'தேவை: அனைத்தும்' : 'Need: All'}</option>
            <option value="loan">{isTa ? 'பயிர் / வங்கிக் கடன்' : 'Crop / Bank Loan'}</option>
            <option value="income_support">{isTa ? 'நிதி உதவி' : 'Income Support'}</option>
            <option value="machinery">{isTa ? 'டிராக்டர் / இயந்திரம்' : 'Tractor / Machinery'}</option>
            <option value="irrigation">{isTa ? 'சொட்டு நீர் பாசனம்' : 'Drip Irrigation'}</option>
            <option value="solar">{isTa ? 'சோலார் பம்ப்' : 'Solar Pump'}</option>
            <option value="insurance">{isTa ? 'பயிர் காப்பீடு' : 'Crop Insurance'}</option>
            <option value="infrastructure">{isTa ? 'கிடங்கு / FPO' : 'Storage / FPO'}</option>
          </select>
        </div>

        <div className="flex flex-wrap gap-2">
          {(
            [
              ['all', isTa ? 'அனைத்தும்' : 'All'],
              ['central', isTa ? 'மத்திய அரசு (India)' : 'Central (India)'],
              ['tamil_nadu', isTa ? 'தமிழ்நாடு அரசு' : 'Tamil Nadu'],
              ['bank_loan', isTa ? 'வங்கிக் கடன்கள்' : 'Bank Loans'],
            ] as const
          ).map(([val, label]) => (
            <button
              key={val}
              type="button"
              onClick={() => {
                setLevel(val);
                runSearch(val);
              }}
              className={`rounded-full px-3.5 py-1.5 text-xs font-semibold transition ${
                level === val
                  ? 'bg-emerald-700 text-white'
                  : 'border border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </form>

      {/* AI Grounded Answer */}
      {aiAnswer && (
        <div className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-900">
              <Sparkles className="h-4 w-4 text-emerald-700" />
              <span>{isTa ? 'AI பரிந்துரை (அதிகாரப்பூர்வ தரவிலிருந்து)' : 'AI Summary (Grounded in Official Sources)'}</span>
            </div>
            {retrievalMode && (
              <span className="rounded bg-white/80 px-2 py-0.5 font-mono text-[10px] text-emerald-800">
                {retrievalMode}
              </span>
            )}
          </div>
          <p className="mt-2 text-sm leading-relaxed text-emerald-950">{aiAnswer}</p>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <p className="mt-4 text-xs text-amber-800">
        {isTa
          ? 'குறிப்பு: தகுதி குறியீடுகள் வழிகாட்டுதல் மட்டுமே. இறுதி ஒப்புதல் மற்றும் சமீபத்திய வட்டி விகிதங்களுக்கு வங்கி / வேளாண் அலுவலகத்தைத் தொடர்பு கொள்ளவும்.'
          : 'Note: Eligibility badges are guidance only. Always verify latest terms, subsidy rates, and approval with your bank or Agriculture office.'}
      </p>

      {/* Scheme Cards */}
      <div className="mt-4 space-y-4">
        {loading ? (
          <div className="py-12 text-center text-sm text-slate-500">
            {isTa ? 'திட்டங்களைத் தேடுகிறது...' : 'Searching schemes...'}
          </div>
        ) : (
          schemes.map((s) => {
            const isExpanded = expandedId === s.id;
            const lv = LEVEL_BADGE[s.level];
            const el = s.eligibility;
            const steps = isTa ? s.application_steps_ta : s.application_steps_en;

            return (
              <div
                key={s.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      {lv && (
                        <span className={`rounded-full px-2.5 py-0.5 text-xs font-semibold ${lv.cls}`}>
                          {isTa ? lv.labelTa : lv.labelEn}
                        </span>
                      )}
                      {renderEligibilityBadge(el)}
                    </div>
                    <h2 className="mt-2 text-lg font-bold text-slate-900">
                      {isTa ? s.name_ta : s.name_en}
                    </h2>
                    <p className="mt-1 text-sm text-slate-600">
                      {isTa ? s.summary_ta : s.summary_en}
                    </p>
                    <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs font-medium text-slate-800">
                      <strong>{isTa ? 'பயன்:' : 'Benefit:'}</strong>{' '}
                      {isTa ? s.benefits_ta : s.benefits_en}
                    </p>

                    {el && (el.reasons_en.length > 0 || el.missing_en.length > 0) && (
                      <div className="mt-2 space-y-0.5 text-xs">
                        {(isTa ? el.reasons_ta : el.reasons_en).map((r, i) => (
                          <div key={i} className="text-slate-600">
                            • {r}
                          </div>
                        ))}
                        {(isTa ? el.missing_ta : el.missing_en).map((m, i) => (
                          <div key={i} className="font-medium text-amber-800">
                            • {m}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  <button
                    type="button"
                    onClick={() => setExpandedId(isExpanded ? null : s.id)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900"
                  >
                    <FileText className="h-4 w-4" />
                    <span>
                      {isTa ? 'விண்ணப்ப முறை & ஆவணங்கள்' : 'How to Apply & Documents'}
                    </span>
                    {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                  </button>

                  <a
                    href={s.official_url}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <span>{isTa ? 'அதிகாரப்பூர்வ தளத்தில் விண்ணப்பி' : 'Apply on Official Portal'}</span>
                    <ExternalLink className="h-3.5 w-3.5" />
                  </a>
                </div>

                {isExpanded && (
                  <div className="mt-4 grid grid-cols-1 gap-4 rounded-xl bg-slate-50 p-4 md:grid-cols-2">
                    <div>
                      <h3 className="mb-2 text-xs font-bold uppercase text-slate-700">
                        {isTa ? 'விண்ணப்பப் படிகள்' : 'Step-by-Step Process'}
                      </h3>
                      <ol className="list-decimal space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                        {steps.map((st, idx) => (
                          <li key={idx}>{st}</li>
                        ))}
                      </ol>
                    </div>
                    <div>
                      <h3 className="mb-2 text-xs font-bold uppercase text-slate-700">
                        {isTa ? 'தேவையான ஆவணங்கள்' : 'Required Documents'}
                      </h3>
                      <ul className="list-disc space-y-1.5 pl-4 text-xs leading-relaxed text-slate-700">
                        {s.documents_required.map((doc, idx) => (
                          <li key={idx}>{doc}</li>
                        ))}
                      </ul>
                      <p className="mt-3 text-[11px] text-slate-500">
                        {isTa ? 'ஆதாரம்:' : 'Source:'} {s.source_name}
                      </p>
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>
    </main>
  );
}
