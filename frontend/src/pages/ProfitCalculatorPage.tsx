import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  Calculator,
  Plus,
  Trash2,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { TAMIL_NADU_DISTRICTS } from '../types';

interface OptionDraft {
  id: number;
  label: string;
  option_type: 'buyer' | 'market';
  district: string;
  price_per_kg: string;
  transport_cost: string;
  loading_unloading_cost: string;
  commission_percent: string;
  other_expenses: string;
}

interface ProfitResult {
  label: string;
  option_type: 'buyer' | 'market';
  district?: string | null;
  estimated_distance_km?: number | null;
  price_per_kg: number;
  gross_amount: number;
  transport_cost: number;
  transport_is_estimated?: boolean;
  loading_unloading_cost: number;
  commission_percent: number;
  commission_amount: number;
  other_expenses: number;
  total_deductions: number;
  estimated_net_earnings: number;
  effective_price_per_kg: number;
}

interface ProfitResponse {
  is_estimate: boolean;
  disclaimer_en: string;
  disclaimer_ta: string;
  recommended: ProfitResult;
  results: ProfitResult[];
  explanation_en: string;
  explanation_ta: string;
}

export function ProfitCalculatorPage() {
  const { profile } = useAuth();
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [cropName, setCropName] = useState('Tomato');
  const [quantityKg, setQuantityKg] = useState('500');
  const [farmerDistrict, setFarmerDistrict] = useState(profile?.district || 'Madurai');
  const [options, setOptions] = useState<OptionDraft[]>([
    {
      id: 1,
      label: '',
      option_type: 'buyer',
      district: '',
      price_per_kg: '',
      transport_cost: '',
      loading_unloading_cost: '0',
      commission_percent: '0',
      other_expenses: '0',
    },
    {
      id: 2,
      label: '',
      option_type: 'market',
      district: '',
      price_per_kg: '',
      transport_cost: '',
      loading_unloading_cost: '0',
      commission_percent: '0',
      other_expenses: '0',
    },
  ]);

  const [result, setResult] = useState<ProfitResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addOption = () => {
    setOptions((prev) => [
      ...prev,
      {
        id: Date.now(),
        label: '',
        option_type: 'buyer',
        district: '',
        price_per_kg: '',
        transport_cost: '',
        loading_unloading_cost: '0',
        commission_percent: '0',
        other_expenses: '0',
      },
    ]);
  };

  const removeOption = (id: number) => {
    setOptions((prev) => (prev.length > 1 ? prev.filter((o) => o.id !== id) : prev));
  };

  const updateOption = (id: number, field: keyof OptionDraft, value: string) => {
    setOptions((prev) =>
      prev.map((o) => (o.id === id ? { ...o, [field]: value } : o))
    );
  };

  const handleCalculate = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    setResult(null);

    try {
      const payload = {
        crop_name: cropName.trim() || 'Crop',
        quantity_kg: Number(quantityKg),
        farmer_district: farmerDistrict || null,
        options: options.map((o, idx) => ({
          label: o.label.trim() || `Option ${idx + 1}`,
          option_type: o.option_type,
          district: o.district || null,
          price_per_kg: Number(o.price_per_kg),
          transport_cost: o.transport_cost.trim() === '' ? null : Number(o.transport_cost),
          loading_unloading_cost: Number(o.loading_unloading_cost || 0),
          commission_percent: Number(o.commission_percent || 0),
          other_expenses: Number(o.other_expenses || 0),
        })),
      };

      const data = await apiRequest<ProfitResponse>('/api/profit/calculate', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setResult(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Calculation failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isTa ? 'முகப்பு' : 'Dashboard'}</span>
      </Link>

      <h1 className="text-2xl font-bold text-slate-900">
        {isTa ? 'லாபக் கணக்கீடு & பரிந்துரை' : 'Profit Calculator & Recommendation'}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        {isTa
          ? 'நிகர வருமானம் = மொத்த விற்பனை தொகை − போக்குவரத்து செலவு − பிற செலவுகள்.'
          : 'Estimated Net Earnings = Total Selling Amount − Transportation Costs − Other Applicable Expenses.'}
      </p>

      <div className="mt-4 flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs font-medium text-amber-900">
        <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
        <span>
          {isTa
            ? 'குறிப்பு: அனைத்து கணக்கீடுகளும் மதிப்பீடுகள் மட்டுமே; உத்தரவாதமான வருமானம் அல்ல.'
            : 'Note: All calculations are estimates only, not guaranteed earnings.'}
        </span>
      </div>

      <form onSubmit={handleCalculate} className="mt-5 space-y-5">
        <div className="grid grid-cols-1 gap-4 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isTa ? 'பயிர் பெயர்' : 'Crop Name'}
            </label>
            <input
              type="text"
              required
              value={cropName}
              onChange={(e) => setCropName(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isTa ? 'மொத்த அளவு (கிலோ)' : 'Crop Quantity (kg)'}
            </label>
            <input
              type="number"
              required
              min="1"
              value={quantityKg}
              onChange={(e) => setQuantityKg(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isTa ? 'உங்கள் மாவட்டம் (தூரக் கணக்கீடு)' : 'Your District (auto-transport)'}
            </label>
            <select
              value={farmerDistrict}
              onChange={(e) => setFarmerDistrict(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
            >
              <option value="">{isTa ? 'தேர்ந்தெடுக்கவும்' : 'Select district'}</option>
              {TAMIL_NADU_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
        </div>

        <div className="space-y-4">
          {options.map((opt, idx) => (
            <div
              key={opt.id}
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div className="mb-3 flex items-center justify-between">
                <h2 className="text-sm font-bold text-slate-800">
                  {isTa ? `விருப்பம் ${idx + 1}` : `Option ${idx + 1}`}
                </h2>
                {options.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeOption(opt.id)}
                    className="rounded-lg p-1.5 text-red-600 hover:bg-red-50"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                )}
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-xs text-slate-600">
                    {isTa ? 'வியாபாரி / சந்தை பெயர்' : 'Buyer / Market Name'}
                  </label>
                  <input
                    type="text"
                    required
                    value={opt.label}
                    onChange={(e) => updateOption(opt.id, 'label', e.target.value)}
                    placeholder={isTa ? 'எ.கா. மதுரை சந்தை' : 'e.g. Madurai Mandi'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">
                    {isTa ? 'வகை' : 'Type'}
                  </label>
                  <select
                    value={opt.option_type}
                    onChange={(e) => updateOption(opt.id, 'option_type', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="buyer">{isTa ? 'வியாபாரி' : 'Buyer'}</option>
                    <option value="market">{isTa ? 'சந்தை' : 'Market'}</option>
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">
                    {isTa ? 'விலை (₹/கிலோ)' : 'Price (₹/kg)'}
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={opt.price_per_kg}
                    onChange={(e) => updateOption(opt.id, 'price_per_kg', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">
                    {isTa ? 'மாவட்டம்' : 'District'}
                  </label>
                  <select
                    value={opt.district}
                    onChange={(e) => updateOption(opt.id, 'district', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 bg-white px-2.5 py-2 text-sm"
                  >
                    <option value="">{isTa ? 'விருப்பம்' : 'Optional'}</option>
                    {TAMIL_NADU_DISTRICTS.map((d) => (
                      <option key={d} value={d}>
                        {d}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">
                    {isTa ? 'போக்குவரத்து (₹)' : 'Transport (₹)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={opt.transport_cost}
                    onChange={(e) => updateOption(opt.id, 'transport_cost', e.target.value)}
                    placeholder={isTa ? 'தானியங்கி' : 'Auto'}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">
                    {isTa ? 'ஏற்று/இறக்கு (₹)' : 'Loading/Unloading (₹)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={opt.loading_unloading_cost}
                    onChange={(e) =>
                      updateOption(opt.id, 'loading_unloading_cost', e.target.value)
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">
                    {isTa ? 'கமிஷன் (%)' : 'Commission (%)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="50"
                    step="0.1"
                    value={opt.commission_percent}
                    onChange={(e) =>
                      updateOption(opt.id, 'commission_percent', e.target.value)
                    }
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="mb-1 block text-xs text-slate-600">
                    {isTa ? 'பிற செலவு (₹)' : 'Other (₹)'}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={opt.other_expenses}
                    onChange={(e) => updateOption(opt.id, 'other_expenses', e.target.value)}
                    className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                  />
                </div>
              </div>
            </div>
          ))}
        </div>

        <div className="flex flex-wrap gap-3">
          <button
            type="button"
            onClick={addOption}
            className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-600 px-4 py-2.5 text-sm font-semibold text-emerald-800 hover:bg-emerald-50"
          >
            <Plus className="h-4 w-4" />
            <span>{isTa ? 'மற்றொரு விருப்பம் சேர்' : 'Add Option'}</span>
          </button>
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center gap-2 rounded-xl bg-emerald-700 px-6 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            <Calculator className="h-4 w-4" />
            <span>
              {loading
                ? isTa ? 'கணக்கிடுகிறது...' : 'Calculating...'
                : isTa ? 'லாபத்தைக் கணக்கிடு' : 'Calculate & Compare'}
            </span>
          </button>
        </div>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {error}
        </div>
      )}

      {result && (
        <section className="mt-6 space-y-4">
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 p-5">
            <div className="flex items-center gap-2 text-emerald-900">
              <Award className="h-5 w-5 text-emerald-700" />
              <h2 className="text-base font-bold">
                {isTa ? 'பரிந்துரைக்கப்பட்ட சிறந்த விருப்பம்' : 'Recommended Option'} (
                {isTa ? 'மதிப்பீடு' : 'Estimate'})
              </h2>
            </div>
            <p className="mt-2 text-sm text-emerald-950">
              {isTa ? result.explanation_ta : result.explanation_en}
            </p>
            <p className="mt-2 text-xs text-emerald-800">
              {isTa ? result.disclaimer_ta : result.disclaimer_en}
            </p>
          </div>

          <div className="overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
                <tr>
                  <th className="px-4 py-3">{isTa ? 'விருப்பம்' : 'Option'}</th>
                  <th className="px-4 py-3">{isTa ? 'மொத்த விற்பனை' : 'Gross Amount'}</th>
                  <th className="px-4 py-3">{isTa ? 'மொத்த கழிவுகள்' : 'Total Deductions'}</th>
                  <th className="px-4 py-3">{isTa ? 'நிகர வருமானம்' : 'Est. Net Earnings'}</th>
                  <th className="px-4 py-3">{isTa ? 'நிகர ₹/கிலோ' : 'Effective ₹/kg'}</th>
                </tr>
              </thead>
              <tbody>
                {result.results.map((r, i) => (
                  <tr
                    key={`${r.label}-${i}`}
                    className={`border-b border-slate-100 last:border-0 ${
                      i === 0 ? 'bg-emerald-50/60' : ''
                    }`}
                  >
                    <td className="px-4 py-3 font-semibold text-slate-900">
                      {r.label}
                      {i === 0 && (
                        <span className="ml-2 rounded-full bg-emerald-700 px-2 py-0.5 text-[10px] font-bold text-white">
                          {isTa ? 'சிறந்தது' : 'BEST'}
                        </span>
                      )}
                    </td>
                    <td className="px-4 py-3">₹{r.gross_amount.toLocaleString()}</td>
                    <td className="px-4 py-3 text-red-700">
                      −₹{r.total_deductions.toLocaleString()}
                    </td>
                    <td className="px-4 py-3 font-bold text-emerald-800">
                      ₹{r.estimated_net_earnings.toLocaleString()}
                    </td>
                    <td className="px-4 py-3">₹{r.effective_price_per_kg}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}
    </main>
  );
}
