import { useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertCircle,
  ArrowLeft,
  Award,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Plus,
  Phone,
  Search,
  Send,
  SlidersHorizontal,
  Store,
  TrendingUp,
} from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { TAMIL_NADU_DISTRICTS } from '../types';

interface BuyerListing {
  id: string;
  buyer_code?: string | null;
  completed_deals?: number;
  crop_name: string;
  quantity_kg: number;
  offered_price_per_kg: number;
  district: string;
  location_area?: string | null;
  pickup_available?: boolean;
  conditions: string | null;
  profiles?: { full_name?: string; phone?: string; is_verified?: boolean };
}

interface MarketPrice {
  crop_name: string;
  district: string;
  market_name: string;
  modal_price_per_kg: number | null;
  price_date: string;
  source: string;
  is_stale: boolean;
}

interface OfferItem {
  key: string;
  option_type: 'buyer' | 'market' | 'custom';
  label: string;
  district: string;
  price_per_kg: number;
  listing_id?: string;
  buyer_code?: string | null;
  completed_deals?: number;
  location_area?: string | null;
  pickup_available?: boolean;
  buyer_phone?: string | null;
  is_verified?: boolean;
  max_qty?: number;
  conditions?: string | null;
  price_date?: string;
  is_stale?: boolean;
  source?: string;
  // Editable expense fields (null transport = auto-estimate)
  transport_cost: number | null;
  loading_unloading_cost: number;
  commission_percent: number;
  other_expenses: number;
}

interface RankedResult {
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
  recommended: RankedResult;
  results: RankedResult[];
  explanation_en: string;
  explanation_ta: string;
  disclaimer_en: string;
  disclaimer_ta: string;
}

const QUICK_CROPS = ['Tomato', 'Onion', 'Potato', 'Wheat', 'Paddy', 'Banana'];

export function SellCropPage() {
  const { profile } = useAuth();
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [cropName, setCropName] = useState('Tomato');
  const [quantityKg, setQuantityKg] = useState('500');
  const [farmerDistrict, setFarmerDistrict] = useState(profile?.district || 'Tiruvannamalai');

  const [offers, setOffers] = useState<OfferItem[]>([]);
  const [profitData, setProfitData] = useState<ProfitResponse | null>(null);
  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [hasSearched, setHasSearched] = useState(false);
  const [searchedCrop, setSearchedCrop] = useState('Tomato');
  const [searchedQty, setSearchedQty] = useState('500');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Offline custom offer form
  const [showCustom, setShowCustom] = useState(false);
  const [customLabel, setCustomLabel] = useState('');
  const [customPrice, setCustomPrice] = useState('');
  const [customDistrict, setCustomDistrict] = useState('');

  // Enquiry feedback
  const [enquirySent, setEnquirySent] = useState<Record<string, boolean>>({});
  const [sendingEnquiry, setSendingEnquiry] = useState<string | null>(null);
  const calcReqIdRef = useRef(0);

  const runProfitCalc = async (
    items: OfferItem[],
    crop: string,
    qty: number,
    originDistrict: string
  ) => {
    const reqId = ++calcReqIdRef.current;
    if (items.length === 0) {
      setProfitData(null);
      return;
    }
    const calc = await apiRequest<ProfitResponse>('/api/profit/calculate', {
      method: 'POST',
      body: JSON.stringify({
        crop_name: crop,
        quantity_kg: qty,
        farmer_district: originDistrict || null,
        options: items.map((o) => ({
          label: o.label,
          option_type: o.option_type === 'market' ? 'market' : 'buyer',
          district: o.district || null,
          price_per_kg: o.price_per_kg,
          transport_cost: o.transport_cost,
          loading_unloading_cost: o.loading_unloading_cost,
          commission_percent: o.commission_percent,
          other_expenses: o.other_expenses,
        })),
      }),
    });
    if (reqId === calcReqIdRef.current) {
      setProfitData(calc);
    }
  };

  const handleFindBest = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const crop = cropName.trim();
    const qty = Number(quantityKg);
    if (!crop || !qty || qty <= 0) return;

    setLoading(true);
    setError(null);
    setHasSearched(true);
    setExpandedKey(null);
    setOffers([]);
    setProfitData(null);
    setSearchedCrop(crop);
    setSearchedQty(String(qty));

    try {
      const [buyersRes, marketRes] = await Promise.allSettled([
        apiRequest<{ listings: BuyerListing[] }>(
          `/api/marketplace/listings?crop=${encodeURIComponent(crop)}`
        ),
        apiRequest<{ prices: MarketPrice[] }>(
          `/api/market-prices?crop=${encodeURIComponent(crop)}&state=Tamil+Nadu`
        ),
      ]);

      const collected: OfferItem[] = [];

      if (buyersRes.status === 'fulfilled') {
        for (const b of buyersRes.value.listings) {
          const name = b.profiles?.full_name || (isTa ? 'வியாபாரி' : 'Buyer');
          collected.push({
            key: `buyer-${b.id}`,
            option_type: 'buyer',
            label: `${name} (${b.district})`,
            district: b.district,
            price_per_kg: Number(b.offered_price_per_kg),
            listing_id: b.id,
            buyer_code: b.buyer_code,
            completed_deals: b.completed_deals ?? 0,
            location_area: b.location_area,
            pickup_available: Boolean(b.pickup_available),
            buyer_phone: b.profiles?.phone,
            is_verified: b.profiles?.is_verified,
            max_qty: Number(b.quantity_kg),
            conditions: b.conditions,
            transport_cost: b.pickup_available ? 0 : null,
            loading_unloading_cost: 0,
            commission_percent: 0,
            other_expenses: 0,
          });
        }
      }

      if (marketRes.status === 'fulfilled') {
        for (const m of marketRes.value.prices.slice(0, 8)) {
          if (!m.modal_price_per_kg) continue;
          collected.push({
            key: `market-${m.market_name}-${m.district}-${m.price_date}`,
            option_type: 'market',
            label: `${m.market_name} (${m.district})`,
            district: m.district,
            price_per_kg: Number(m.modal_price_per_kg),
            price_date: m.price_date,
            is_stale: m.is_stale,
            source: m.source,
            transport_cost: null,
            loading_unloading_cost: 0,
            commission_percent: 0,
            other_expenses: 0,
          });
        }
      }

      setOffers(collected);
      await runProfitCalc(collected, crop, qty, farmerDistrict);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to compare offers right now.');
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateExpense = async (
    key: string,
    field: 'transport_cost' | 'loading_unloading_cost' | 'commission_percent' | 'other_expenses',
    rawValue: string
  ) => {
    const updated = offers.map((o) => {
      if (o.key !== key) return o;
      if (field === 'transport_cost') {
        return { ...o, transport_cost: rawValue.trim() === '' ? null : Math.max(0, Number(rawValue)) };
      }
      return { ...o, [field]: Math.max(0, Number(rawValue || 0)) };
    });
    setOffers(updated);
    try {
      await runProfitCalc(updated, cropName.trim(), Number(quantityKg), farmerDistrict);
    } catch {
      // keep previous calculation if transient error
    }
  };

  const handleAddCustom = async (e: React.FormEvent) => {
    e.preventDefault();
    const price = Number(customPrice);
    if (!customLabel.trim() || !price || price <= 0) return;

    const newItem: OfferItem = {
      key: `custom-${Date.now()}`,
      option_type: 'custom',
      label: customDistrict ? `${customLabel.trim()} (${customDistrict})` : customLabel.trim(),
      district: customDistrict,
      price_per_kg: price,
      transport_cost: null,
      loading_unloading_cost: 0,
      commission_percent: 0,
      other_expenses: 0,
    };
    const next = [...offers, newItem];
    setOffers(next);
    setCustomLabel('');
    setCustomPrice('');
    setCustomDistrict('');
    setShowCustom(false);
    setHasSearched(true);
    try {
      await runProfitCalc(next, cropName.trim(), Number(quantityKg), farmerDistrict);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to calculate.');
    }
  };

  const handleSendEnquiry = async (offer: OfferItem) => {
    if (!offer.listing_id) return;
    setSendingEnquiry(offer.key);
    setError(null);
    try {
      await apiRequest('/api/marketplace/enquiries', {
        method: 'POST',
        body: JSON.stringify({
          listing_id: offer.listing_id,
          quantity_kg: Number(quantityKg),
          message: isTa
            ? `${cropName} ${quantityKg} கிலோ விற்க விரும்புகிறேன்.`
            : `I would like to sell ${quantityKg} kg of ${cropName}.`,
        }),
      });
      setEnquirySent((prev) => ({ ...prev, [offer.key]: true }));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to send enquiry.');
    } finally {
      setSendingEnquiry(null);
    }
  };

  // Map ranked results back to their OfferItem by label
  const rankedCards = (profitData?.results || []).map((res) => ({
    res,
    offer: offers.find((o) => o.label === res.label),
  }));

  return (
    <main className="mx-auto max-w-5xl px-4 py-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-emerald-700 hover:text-emerald-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isTa ? 'முகப்பு' : 'Dashboard'}</span>
      </Link>

      <h1 className="text-2xl font-bold text-slate-900">
        {isTa ? 'பயிர் விற்பனை & சிறந்த வாய்ப்புகள்' : 'Sell Crop & Best Offers'}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        {isTa
          ? 'பயிர், அளவு மற்றும் மாவட்டத்தைத் தேர்ந்தெடுக்கவும் — வியாபாரிகள் மற்றும் அரசு சந்தை விலைகளை போக்குவரத்து செலவுடன் ஒப்பிட்டுக் காட்டுவோம்.'
          : 'Enter your crop, quantity, and district — we automatically compare registered buyers and govt mandi prices including estimated transport.'}
      </p>

      {/* Simple 3-input form */}
      <form
        onSubmit={handleFindBest}
        className="mt-5 rounded-2xl border border-emerald-100 bg-white p-5 shadow-sm"
      >
        <div className="mb-3 flex flex-wrap gap-1.5">
          {QUICK_CROPS.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCropName(c)}
              className={`rounded-full px-3 py-1 text-xs font-medium transition ${
                cropName.toLowerCase() === c.toLowerCase()
                  ? 'bg-emerald-700 text-white'
                  : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
              }`}
            >
              {c}
            </button>
          ))}
        </div>

        <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isTa ? 'பயிர்' : 'Crop'}
            </label>
            <input
              type="text"
              required
              value={cropName}
              onChange={(e) => setCropName(e.target.value)}
              placeholder={isTa ? 'எ.கா. தக்காளி' : 'e.g. Tomato'}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isTa ? 'அளவு (கிலோ)' : 'Quantity (kg)'}
            </label>
            <input
              type="number"
              required
              min="1"
              value={quantityKg}
              onChange={(e) => setQuantityKg(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
            />
          </div>
          <div>
            <label className="mb-1 block text-xs font-medium text-slate-700">
              {isTa ? 'உங்கள் மாவட்டம்' : 'Your District'}
            </label>
            <select
              value={farmerDistrict}
              onChange={(e) => setFarmerDistrict(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
            >
              <option value="">{isTa ? 'தேர்வு' : 'Select'}</option>
              {TAMIL_NADU_DISTRICTS.map((d) => (
                <option key={d} value={d}>
                  {d}
                </option>
              ))}
            </select>
          </div>
          <div className="flex items-end">
            <button
              type="submit"
              disabled={loading}
              className="inline-flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm hover:bg-emerald-800 disabled:opacity-60"
            >
              <Search className="h-4 w-4" />
              <span>
                {loading
                  ? isTa ? 'தேடுகிறது...' : 'Comparing...'
                  : isTa ? 'சிறந்த விலையைக் காண்க' : 'Find Best Offers'}
              </span>
            </button>
          </div>
        </div>
      </form>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      {/* Optional offline buyer offer */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-1.5 text-xs text-amber-800">
          <AlertCircle className="h-4 w-4 shrink-0 text-amber-600" />
          <span>
            {isTa
              ? 'மதிப்பீடுகள் மட்டுமே; உத்தரவாதமான வருமானம் அல்ல.'
              : 'All net earnings and transport costs are estimates only.'}
          </span>
        </div>
        <button
          type="button"
          onClick={() => setShowCustom((v) => !v)}
          className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <Plus className="h-3.5 w-3.5" />
          <span>{isTa ? 'வெளி வியாபாரி விலையைச் சேர்' : 'Add Offline Offer'}</span>
        </button>
      </div>

      {showCustom && (
        <form
          onSubmit={handleAddCustom}
          className="mt-3 grid grid-cols-1 gap-2 rounded-2xl border border-slate-200 bg-slate-50 p-4 sm:grid-cols-4"
        >
          <input
            type="text"
            required
            value={customLabel}
            onChange={(e) => setCustomLabel(e.target.value)}
            placeholder={isTa ? 'வியாபாரி பெயர்' : 'Buyer name'}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <input
            type="number"
            required
            min="0.01"
            step="0.01"
            value={customPrice}
            onChange={(e) => setCustomPrice(e.target.value)}
            placeholder={isTa ? 'விலை (₹/கிலோ)' : 'Price (₹/kg)'}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          />
          <select
            value={customDistrict}
            onChange={(e) => setCustomDistrict(e.target.value)}
            className="rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">{isTa ? 'மாவட்டம் (விருப்பம்)' : 'District (optional)'}</option>
            {TAMIL_NADU_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <button
            type="submit"
            className="rounded-xl bg-slate-900 px-3 py-2 text-sm font-semibold text-white hover:bg-slate-800"
          >
            {isTa ? 'ஒப்பீட்டில் சேர்' : 'Add & Compare'}
          </button>
        </form>
      )}

      {/* Results */}
      {hasSearched && !loading && rankedCards.length === 0 && (
        <div className="mt-6 rounded-2xl border border-slate-200 bg-white p-8 text-center shadow-sm">
          <p className="text-sm font-medium text-slate-700">
            {isTa
              ? `"${cropName}" பயிருக்கு இப்போது வியாபாரிகள் அல்லது அரசு சந்தை விலைகள் கிடைக்கவில்லை.`
              : `No active buyers or government mandi prices were found for "${cropName}" right now.`}
          </p>
          <p className="mt-1 text-xs text-slate-500">
            {isTa
              ? 'வேறு பயிர் பெயரை முயற்சிக்கவும் அல்லது வெளி வியாபாரி விலையைச் சேர்த்து ஒப்பிடவும்.'
              : 'Try another crop (e.g. Potato, Tomato, Wheat) or add an offline offer to compare.'}
          </p>
        </div>
      )}

      {profitData && rankedCards.length > 0 && (
        <div className="mt-6 space-y-4">
          {/* Best recommendation summary (always synced with ranked #1 card) */}
          <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-4">
            <div className="flex items-center gap-2 text-sm font-bold text-emerald-900">
              <Award className="h-5 w-5 text-emerald-700" />
              <span>{isTa ? 'சிறந்த பரிந்துரை' : 'Best Recommended Option'}</span>
            </div>
            <p className="mt-1 text-sm text-emerald-900">
              {(() => {
                const top = rankedCards[0].res;
                const other = Math.max(0, top.total_deductions - top.transport_cost);
                return isTa
                  ? `${searchedQty} கிலோ ${searchedCrop}-க்கு '${top.label}' அதிகபட்ச மதிப்பிடப்பட்ட நிகர வருமானமான ₹${top.estimated_net_earnings.toLocaleString('en-IN')} தருகிறது (மொத்தம் ₹${top.gross_amount.toLocaleString('en-IN')} − போக்குவரத்து ₹${top.transport_cost.toLocaleString('en-IN')} − பிற செலவுகள் ₹${other.toLocaleString('en-IN')}).`
                  : `For ${searchedQty} kg of ${searchedCrop}, '${top.label}' gives the highest estimated net earnings of ₹${top.estimated_net_earnings.toLocaleString('en-IN')} (Gross ₹${top.gross_amount.toLocaleString('en-IN')} − Transport ₹${top.transport_cost.toLocaleString('en-IN')} − Other Expenses ₹${other.toLocaleString('en-IN')}).`;
              })()}
            </p>
          </div>

          {rankedCards.map(({ res, offer }, idx) => {
            const isBest = idx === 0;
            const cardKey = `${idx}-${offer?.key || res.label}`;
            const key = offer?.key || `${res.label}-${idx}`;
            const isExpanded = expandedKey === key;

            return (
              <div
                key={cardKey}
                className={`rounded-2xl border bg-white p-4 shadow-sm transition ${
                  isBest ? 'border-emerald-500 ring-1 ring-emerald-200' : 'border-slate-200'
                }`}
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="flex flex-wrap items-center gap-2">
                      {isBest && (
                        <span className="rounded-full bg-emerald-700 px-2.5 py-0.5 text-xs font-semibold text-white">
                          {isTa ? 'சிறந்தது #1' : 'Best #1'}
                        </span>
                      )}
                      <span
                        className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-xs font-medium ${
                          offer?.option_type === 'market'
                            ? 'bg-blue-50 text-blue-700'
                            : offer?.option_type === 'custom'
                            ? 'bg-slate-100 text-slate-700'
                            : 'bg-teal-50 text-teal-800'
                        }`}
                      >
                        {offer?.option_type === 'market' ? (
                          <>
                            <TrendingUp className="h-3 w-3" />
                            <span>{isTa ? 'அரசு சந்தை' : 'Govt Mandi'}</span>
                          </>
                        ) : offer?.option_type === 'custom' ? (
                          <span>{isTa ? 'வெளி விலை' : 'Offline Offer'}</span>
                        ) : (
                          <>
                            <Store className="h-3 w-3" />
                            <span>{isTa ? 'வியாபாரி' : 'Registered Buyer'}</span>
                          </>
                        )}
                      </span>
                      {offer?.buyer_code && (
                        <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                          ID: {offer.buyer_code}
                        </span>
                      )}
                      {offer?.option_type === 'buyer' && offer.is_verified && (
                        <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          <CheckCircle2 className="h-3 w-3" />
                          <span>{isTa ? 'சரிபார்க்கப்பட்டது' : 'Verified'}</span>
                        </span>
                      )}
                      {offer?.option_type === 'buyer' && offer.pickup_available && (
                        <span className="rounded-full bg-emerald-100 px-2 py-0.5 text-[11px] font-semibold text-emerald-800">
                          {isTa ? 'பண்ணை பிக்அப் (₹0)' : 'Farm Pickup • ₹0 Transport'}
                        </span>
                      )}
                      {offer?.option_type === 'buyer' && (offer.completed_deals ?? 0) > 0 && (
                        <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                          {offer.completed_deals} {isTa ? 'வெற்றி ஒப்பந்தம்' : offer.completed_deals === 1 ? 'deal' : 'deals'}
                        </span>
                      )}
                      {res.estimated_distance_km != null && (
                        <span className="text-xs text-slate-500">
                          ~{res.estimated_distance_km} km
                        </span>
                      )}
                    </div>
                    <h3 className="mt-1.5 text-base font-bold text-slate-900">{res.label}</h3>
                    {offer?.location_area && (
                      <p className="mt-0.5 text-xs font-medium text-teal-800">
                        {isTa ? 'இடம்:' : 'Shop / Area:'} {offer.location_area}
                      </p>
                    )}
                    <p className="mt-0.5 text-xs text-slate-600">
                      {isTa ? 'விலை' : 'Price'}: <strong>₹{res.price_per_kg}/kg</strong> •{' '}
                      {isTa ? 'மொத்தம்' : 'Gross'}: ₹{res.gross_amount.toLocaleString('en-IN')} •{' '}
                      {isTa ? 'போக்குவரத்து' : 'Transport'}: −₹
                      {res.transport_cost.toLocaleString('en-IN')}
                      {res.transport_is_estimated ? (isTa ? ' (மதிப்பீடு)' : ' (est.)') : ''}
                      {res.total_deductions - res.transport_cost > 0 &&
                        ` • ${isTa ? 'பிற செலவு' : 'Other'}: −₹${(
                          res.total_deductions - res.transport_cost
                        ).toLocaleString('en-IN')}`}
                    </p>
                    {offer?.price_date && (
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {offer.source || 'data.gov.in'} • {offer.price_date}
                        {offer.is_stale ? (isTa ? ' (பழைய தரவு)' : ' (stale)') : ''}
                      </p>
                    )}
                    {offer?.conditions && (
                      <p className="mt-1 text-xs text-slate-600">{offer.conditions}</p>
                    )}
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] font-medium uppercase text-slate-500">
                      {isTa ? 'மதிப்பிடப்பட்ட நிகர வருமானம்' : 'Est. Net Earnings'}
                    </div>
                    <div className="text-2xl font-bold text-emerald-700">
                      ₹{res.estimated_net_earnings.toLocaleString('en-IN')}
                    </div>
                    <div className="text-xs text-slate-500">
                      ₹{res.effective_price_per_kg}/kg {isTa ? 'நிகரம்' : 'net'}
                    </div>
                  </div>
                </div>

                {/* Action bar */}
                <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3">
                  {offer ? (
                    <button
                      type="button"
                      onClick={() => setExpandedKey(isExpanded ? null : key)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-slate-900"
                    >
                      <SlidersHorizontal className="h-3.5 w-3.5" />
                      <span>{isTa ? 'செலவுகளை மாற்று' : 'Edit expenses'}</span>
                      {isExpanded ? (
                        <ChevronUp className="h-3.5 w-3.5" />
                      ) : (
                        <ChevronDown className="h-3.5 w-3.5" />
                      )}
                    </button>
                  ) : (
                    <span />
                  )}

                  {offer?.option_type === 'buyer' && offer.buyer_phone && (
                    <a
                      href={`tel:${offer.buyer_phone}`}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2 text-xs font-semibold text-emerald-800 hover:bg-emerald-100"
                    >
                      <Phone className="h-3.5 w-3.5" />
                      <span>
                        {isTa ? 'அழைக்க' : 'Call'}: {offer.buyer_phone}
                      </span>
                    </a>
                  )}
                  {offer?.option_type === 'buyer' && offer.listing_id && (
                    enquirySent[offer.key] ? (
                      <span className="inline-flex items-center gap-1 text-xs font-semibold text-emerald-700">
                        <CheckCircle2 className="h-4 w-4" />
                        <span>{isTa ? 'விசாரணை அனுப்பப்பட்டது' : 'Enquiry Sent'}</span>
                      </span>
                    ) : (
                      <button
                        type="button"
                        disabled={sendingEnquiry === offer.key}
                        onClick={() => handleSendEnquiry(offer)}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-teal-700 px-3.5 py-2 text-xs font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
                      >
                        <Send className="h-3.5 w-3.5" />
                        <span>
                          {sendingEnquiry === offer.key
                            ? isTa ? 'அனுப்புகிறது...' : 'Sending...'
                            : isTa ? 'விசாரணை அனுப்பு' : 'Send Enquiry'}
                        </span>
                      </button>
                    )
                  )}
                </div>

                {/* Collapsible expense editor */}
                {offer && isExpanded && (
                  <div className="mt-3 grid grid-cols-2 gap-2 rounded-xl bg-slate-50 p-3 sm:grid-cols-4">
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-600">
                        {isTa ? 'போக்குவரத்து (₹)' : 'Transport (₹)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={offer.transport_cost ?? ''}
                        placeholder={isTa ? 'தானியங்கி' : 'Auto'}
                        onChange={(e) =>
                          handleUpdateExpense(offer.key, 'transport_cost', e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-600">
                        {isTa ? 'ஏற்று/இறக்கு (₹)' : 'Loading (₹)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={offer.loading_unloading_cost}
                        onChange={(e) =>
                          handleUpdateExpense(offer.key, 'loading_unloading_cost', e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-600">
                        {isTa ? 'கமிஷன் (%)' : 'Commission (%)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        max="50"
                        value={offer.commission_percent}
                        onChange={(e) =>
                          handleUpdateExpense(offer.key, 'commission_percent', e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[11px] text-slate-600">
                        {isTa ? 'பிற செலவு (₹)' : 'Other (₹)'}
                      </label>
                      <input
                        type="number"
                        min="0"
                        value={offer.other_expenses}
                        onChange={(e) =>
                          handleUpdateExpense(offer.key, 'other_expenses', e.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs"
                      />
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </main>
  );
}
