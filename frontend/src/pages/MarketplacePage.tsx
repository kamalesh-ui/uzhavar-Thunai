import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  ArrowLeft,
  CheckCircle2,
  MapPin,
  Search,
  Send,
  Scale,
  X,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';
import { TAMIL_NADU_DISTRICTS } from '../types';

interface BuyerListing {
  id: string;
  buyer_id: string;
  crop_name: string;
  quantity_kg: number;
  offered_price_per_kg: number;
  state: string;
  district: string;
  conditions: string | null;
  status: string;
  expires_at: string | null;
  created_at: string;
  profiles?: {
    full_name?: string;
    phone?: string;
    district?: string;
    is_verified?: boolean;
  };
}

export function MarketplacePage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [crop, setCrop] = useState('');
  const [district, setDistrict] = useState('');
  const [minQty, setMinQty] = useState('');
  const [listings, setListings] = useState<BuyerListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [compareIds, setCompareIds] = useState<string[]>([]);
  const [selectedListing, setSelectedListing] = useState<BuyerListing | null>(null);
  const [enquiryQty, setEnquiryQty] = useState('');
  const [enquiryMsg, setEnquiryMsg] = useState('');
  const [sending, setSending] = useState(false);
  const [sentSuccess, setSentSuccess] = useState<string | null>(null);

  const fetchListings = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (crop.trim()) params.set('crop', crop.trim());
      if (district) params.set('district', district);
      if (minQty.trim()) params.set('min_quantity', minQty.trim());
      const qs = params.toString();
      const data = await apiRequest<{ listings: BuyerListing[] }>(
        `/api/marketplace/listings${qs ? `?${qs}` : ''}`
      );
      setListings(data.listings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load listings.');
    } finally {
      setLoading(false);
    }
  }, [crop, district, minQty]);

  useEffect(() => {
    fetchListings();
  }, []);

  const toggleCompare = (id: string) => {
    setCompareIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const comparedListings = listings.filter((l) => compareIds.includes(l.id));

  const handleSendEnquiry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedListing) return;
    setSending(true);
    setError(null);
    setSentSuccess(null);
    try {
      await apiRequest('/api/marketplace/enquiries', {
        method: 'POST',
        body: JSON.stringify({
          listing_id: selectedListing.id,
          quantity_kg: Number(enquiryQty),
          message: enquiryMsg,
        }),
      });
      setSentSuccess(
        isTa ? 'விசாரணை வியாபாரிக்கு அனுப்பப்பட்டது!' : 'Enquiry sent to the buyer!'
      );
      setSelectedListing(null);
      setEnquiryQty('');
      setEnquiryMsg('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send enquiry.');
    } finally {
      setSending(false);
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
        {isTa ? 'வியாபாரிகள் சந்தை' : 'Buyer Marketplace'}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        {isTa
          ? 'பயிர், அளவு மற்றும் மாவட்டம் வாரியாக பதிவு செய்யப்பட்ட வியாபாரிகளைத் தேடி ஒப்பிடுங்கள்.'
          : 'Search active buyer requirements by crop, quantity, and district.'}
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchListings();
        }}
        className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-4"
      >
        <input
          type="text"
          value={crop}
          onChange={(e) => setCrop(e.target.value)}
          placeholder={isTa ? 'பயிர் பெயர் (எ.கா. தக்காளி)' : 'Crop (e.g. Tomato)'}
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
          type="number"
          min="1"
          value={minQty}
          onChange={(e) => setMinQty(e.target.value)}
          placeholder={isTa ? 'குறைந்த அளவு (கிலோ)' : 'Min Qty (kg)'}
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

      {sentSuccess && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{sentSuccess}</span>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {comparedListings.length > 0 && (
        <section className="mt-6 rounded-2xl border border-emerald-200 bg-emerald-50/50 p-4">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="flex items-center gap-2 text-sm font-bold text-emerald-900">
              <Scale className="h-4 w-4" />
              <span>
                {isTa
                  ? `ஒப்பிடப்பட்ட விலை (${comparedListings.length})`
                  : `Comparing ${comparedListings.length} Offers`}
              </span>
            </h2>
            <button
              type="button"
              onClick={() => setCompareIds([])}
              className="text-xs font-medium text-emerald-700 underline"
            >
              {isTa ? 'அழி' : 'Clear'}
            </button>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-emerald-200 text-emerald-900">
                  <th className="py-2 pr-4">{isTa ? 'வியாபாரி' : 'Buyer'}</th>
                  <th className="py-2 pr-4">{isTa ? 'பயிர்' : 'Crop'}</th>
                  <th className="py-2 pr-4">{isTa ? 'விலை (₹/கிலோ)' : 'Price (₹/kg)'}</th>
                  <th className="py-2 pr-4">{isTa ? 'தேவை (கிலோ)' : 'Qty (kg)'}</th>
                  <th className="py-2">{isTa ? 'மாவட்டம்' : 'District'}</th>
                </tr>
              </thead>
              <tbody>
                {comparedListings.map((item) => (
                  <tr key={item.id} className="border-b border-emerald-100 last:border-0">
                    <td className="py-2 pr-4 font-medium">
                      {item.profiles?.full_name || 'Buyer'}
                    </td>
                    <td className="py-2 pr-4">{item.crop_name}</td>
                    <td className="py-2 pr-4 font-semibold text-emerald-800">
                      ₹{item.offered_price_per_kg}
                    </td>
                    <td className="py-2 pr-4">{item.quantity_kg} kg</td>
                    <td className="py-2">{item.district}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <div className="mt-6">
        {loading ? (
          <p className="text-sm text-slate-600">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
        ) : listings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            {isTa
              ? 'தற்போது செயலில் உள்ள வியாபாரிகள் பதிவுகள் இல்லை.'
              : 'No active buyer listings found matching your filters.'}
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {listings.map((item) => (
              <div
                key={item.id}
                className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <h3 className="text-lg font-bold text-slate-900">{item.crop_name}</h3>
                      <p className="text-sm text-slate-600">
                        {item.profiles?.full_name || (isTa ? 'பதிவு செய்யப்பட்ட வியாபாரி' : 'Registered Buyer')}
                      </p>
                    </div>
                    <div className="rounded-xl bg-emerald-50 px-3 py-1.5 text-right">
                      <div className="text-lg font-bold text-emerald-800">
                        ₹{item.offered_price_per_kg}
                      </div>
                      <div className="text-[11px] text-emerald-700">/ kg</div>
                    </div>
                  </div>

                  <div className="mt-3 flex flex-wrap gap-3 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {item.district}
                    </span>
                    <span>
                      {isTa ? 'தேவை' : 'Qty'}: <strong>{item.quantity_kg} kg</strong>
                    </span>
                    <span>
                      {new Date(item.created_at).toLocaleDateString()}
                    </span>
                  </div>

                  {item.conditions && (
                    <p className="mt-2 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-700">
                      {item.conditions}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex gap-2">
                  <button
                    type="button"
                    onClick={() => toggleCompare(item.id)}
                    className={`flex-1 rounded-xl border px-3 py-2 text-xs font-semibold transition ${
                      compareIds.includes(item.id)
                        ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                        : 'border-slate-200 text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {compareIds.includes(item.id)
                      ? isTa ? 'ஒப்பீட்டிலிருந்து நீக்கு' : 'Remove Compare'
                      : isTa ? 'ஒப்பிடு' : 'Compare'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedListing(item);
                      setEnquiryQty(String(item.quantity_kg));
                    }}
                    className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-emerald-700 px-3 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <Send className="h-3.5 w-3.5" />
                    <span>{isTa ? 'விசாரணை அனுப்பு' : 'Send Enquiry'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {selectedListing && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">
                {isTa ? 'விசாரணை அனுப்பவும்' : 'Send Enquiry'}
              </h2>
              <button
                type="button"
                onClick={() => setSelectedListing(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <p className="mb-4 text-sm text-slate-600">
              <strong>{selectedListing.crop_name}</strong> — ₹
              {selectedListing.offered_price_per_kg}/kg ({selectedListing.district})
            </p>
            <form onSubmit={handleSendEnquiry} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isTa ? 'விற்க உள்ள அளவு (கிலோ)' : 'Quantity to Sell (kg)'}
                </label>
                <input
                  type="number"
                  required
                  min="1"
                  value={enquiryQty}
                  onChange={(e) => setEnquiryQty(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isTa ? 'செய்தி (விருப்பத்திற்குரியது)' : 'Message (Optional)'}
                </label>
                <textarea
                  rows={3}
                  value={enquiryMsg}
                  onChange={(e) => setEnquiryMsg(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-emerald-600 focus:outline-none"
                />
              </div>
              <button
                type="submit"
                disabled={sending}
                className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                {sending
                  ? isTa ? 'அனுப்புகிறது...' : 'Sending...'
                  : isTa ? 'உறுதிப்படுத்தி அனுப்பு' : 'Confirm & Send'}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
