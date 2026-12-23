import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  Database,
  RefreshCw,
  Search,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';
import { TAMIL_NADU_DISTRICTS } from '../types';

interface MarketPrice {
  crop_name: string;
  state: string;
  district: string;
  market_name: string;
  min_price_per_kg: number | null;
  max_price_per_kg: number | null;
  modal_price_per_kg: number | null;
  price_date: string | null;
  source: string;
  is_stale: boolean;
}

interface MarketPriceResponse {
  prices: MarketPrice[];
  source: string;
  api_status: string;
  message: string | null;
}

export function MarketPricesPage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [crop, setCrop] = useState('');
  const [district, setDistrict] = useState('');
  const [market, setMarket] = useState('');
  const [prices, setPrices] = useState<MarketPrice[]>([]);
  const [source, setSource] = useState<string>('');
  const [message, setMessage] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchPrices = useCallback(
    async (refresh = false) => {
      setLoading(true);
      setError(null);
      try {
        const params = new URLSearchParams({ state: 'Tamil Nadu' });
        if (crop.trim()) params.set('crop', crop.trim());
        if (district) params.set('district', district);
        if (market.trim()) params.set('market', market.trim());
        if (refresh) params.set('refresh', 'true');

        const data = await apiRequest<MarketPriceResponse>(
          `/api/market-prices?${params.toString()}`
        );
        setPrices(data.prices);
        setSource(data.source);
        setMessage(data.message);
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch market prices.');
      } finally {
        setLoading(false);
      }
    },
    [crop, district, market]
  );

  useEffect(() => {
    fetchPrices(false);
  }, []);

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isTa ? 'முகப்பு' : 'Dashboard'}</span>
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">
            {isTa ? 'சந்தை விலை தகவல்' : 'Agricultural Market Prices'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            {isTa
              ? 'அரசு Data.gov.in (Agmarknet) ஆதாரத்திலிருந்து பெறப்படும் உண்மையான விலைகள் (₹/கிலோ).'
              : 'Real government market prices from Data.gov.in (Agmarknet), converted to ₹/kg.'}
          </p>
        </div>
        <button
          type="button"
          onClick={() => fetchPrices(true)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          <span>{isTa ? 'புதுப்பி' : 'Refresh'}</span>
        </button>
      </div>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchPrices(true);
        }}
        className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4"
      >
        <input
          type="text"
          value={crop}
          onChange={(e) => setCrop(e.target.value)}
          placeholder={isTa ? 'பயிர் (எ.கா. Tomato)' : 'Crop (e.g. Tomato)'}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        />
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        >
          <option value="">{isTa ? 'அனைத்து மாவட்டங்கள்' : 'All Districts'}</option>
          {TAMIL_NADU_DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <input
          type="text"
          value={market}
          onChange={(e) => setMarket(e.target.value)}
          placeholder={isTa ? 'சந்தை பெயர்' : 'Market name'}
          className="rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
        />
        <button
          type="submit"
          className="flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          <Search className="h-4 w-4" />
          <span>{isTa ? 'தேடு' : 'Search'}</span>
        </button>
      </form>

      {message && (
        <div className="mt-4 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-sm text-amber-900">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
          <span>{message}</span>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-4 flex items-center gap-2 text-xs text-slate-600">
        <Database className="h-3.5 w-3.5" />
        <span>
          {isTa ? 'ஆதாரம்' : 'Data source'}:{' '}
          <strong className="uppercase">{source || '—'}</strong>
        </span>
      </div>

      <div className="mt-3 overflow-x-auto rounded-2xl border border-slate-200 bg-white shadow-sm">
        {loading ? (
          <div className="p-8 text-center text-sm text-slate-600">
            {isTa ? 'ஏற்றுகிறது...' : 'Loading market prices...'}
          </div>
        ) : prices.length === 0 ? (
          <div className="p-8 text-center text-sm text-slate-600">
            {isTa
              ? 'இந்த வடிகட்டிகளுக்கு அரசு சந்தை விலை தரவு எதுவும் கிடைக்கவில்லை. பொய்யான விலைகள் காட்டப்படமாட்டாது.'
              : 'No government market price data available for these filters. Missing prices are never fabricated.'}
          </div>
        ) : (
          <table className="w-full text-left text-sm">
            <thead className="border-b border-slate-200 bg-slate-50 text-xs uppercase text-slate-600">
              <tr>
                <th className="px-4 py-3">{isTa ? 'பயிர்' : 'Crop'}</th>
                <th className="px-4 py-3">{isTa ? 'மாவட்டம் / சந்தை' : 'District / Market'}</th>
                <th className="px-4 py-3">{isTa ? 'குறைந்த விலை' : 'Min (₹/kg)'}</th>
                <th className="px-4 py-3">{isTa ? 'அதிக விலை' : 'Max (₹/kg)'}</th>
                <th className="px-4 py-3">{isTa ? 'சராசரி விலை' : 'Modal (₹/kg)'}</th>
                <th className="px-4 py-3">{isTa ? 'தேதி' : 'Date'}</th>
              </tr>
            </thead>
            <tbody>
              {prices.map((p, idx) => (
                <tr
                  key={`${p.crop_name}-${p.market_name}-${p.price_date}-${idx}`}
                  className="border-b border-slate-100 last:border-0 hover:bg-slate-50"
                >
                  <td className="px-4 py-3 font-semibold text-slate-900">{p.crop_name}</td>
                  <td className="px-4 py-3">
                    <div className="font-medium text-slate-800">{p.market_name}</div>
                    <div className="text-xs text-slate-500">{p.district}</div>
                  </td>
                  <td className="px-4 py-3">
                    {p.min_price_per_kg !== null ? `₹${p.min_price_per_kg}` : '—'}
                  </td>
                  <td className="px-4 py-3">
                    {p.max_price_per_kg !== null ? `₹${p.max_price_per_kg}` : '—'}
                  </td>
                  <td className="px-4 py-3 font-bold text-emerald-800">
                    {p.modal_price_per_kg !== null ? `₹${p.modal_price_per_kg}` : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-1.5 text-xs text-slate-600">
                      <Calendar className="h-3.5 w-3.5" />
                      <span>{p.price_date || '—'}</span>
                    </div>
                    {p.is_stale && (
                      <span className="mt-1 inline-block rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                        {isTa ? 'பழைய தரவு' : 'Stale Data'}
                      </span>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </main>
  );
}
