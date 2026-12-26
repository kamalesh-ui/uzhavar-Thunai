import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, Check, Inbox, PackagePlus, Plus, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';
import { TAMIL_NADU_DISTRICTS } from '../types';

interface MyListing {
  id: string;
  crop_name: string;
  quantity_kg: number;
  offered_price_per_kg: number;
  district: string;
  location_area?: string | null;
  pickup_available?: boolean;
  conditions: string | null;
  status: 'active' | 'expired' | 'closed';
  created_at: string;
}

interface EnquiryItem {
  id: string;
  quantity_kg: number;
  message: string | null;
  status: 'pending' | 'accepted' | 'rejected';
  created_at: string;
  buyer_listings?: { crop_name?: string; offered_price_per_kg?: number };
  farmer?: { full_name?: string; phone?: string; district?: string };
}

export function BuyerListingsPage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: 'listings' | 'enquiries' =
    searchParams.get('tab') === 'enquiries' ? 'enquiries' : 'listings';

  const setActiveTab = (tab: 'listings' | 'enquiries') => {
    setSearchParams({ tab });
  };

  const [listings, setListings] = useState<MyListing[]>([]);
  const [enquiries, setEnquiries] = useState<EnquiryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [cropName, setCropName] = useState('');
  const [quantityKg, setQuantityKg] = useState('');
  const [pricePerKg, setPricePerKg] = useState('');
  const [district, setDistrict] = useState('');
  const [locationArea, setLocationArea] = useState('');
  const [pickupAvailable, setPickupAvailable] = useState(false);
  const [conditions, setConditions] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [lData, eData] = await Promise.all([
        apiRequest<{ listings: MyListing[] }>('/api/marketplace/my-listings'),
        apiRequest<{ enquiries: EnquiryItem[] }>('/api/marketplace/enquiries'),
      ]);
      setListings(lData.listings);
      setEnquiries(eData.enquiries);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load buyer data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      await apiRequest('/api/marketplace/listings', {
        method: 'POST',
        body: JSON.stringify({
          crop_name: cropName,
          quantity_kg: Number(quantityKg),
          offered_price_per_kg: Number(pricePerKg),
          district,
          location_area: locationArea.trim() || null,
          pickup_available: pickupAvailable,
          conditions: conditions || null,
        }),
      });
      setCropName('');
      setQuantityKg('');
      setPricePerKg('');
      setLocationArea('');
      setPickupAvailable(false);
      setConditions('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to publish listing.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCloseListing = async (id: string) => {
    try {
      await apiRequest(`/api/marketplace/listings/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status: 'closed' }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to close listing.');
    }
  };

  const handleEnquiryStatus = async (id: string, status: 'accepted' | 'rejected') => {
    try {
      await apiRequest(`/api/marketplace/enquiries/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update enquiry.');
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-teal-700 hover:text-teal-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isTa ? 'முகப்பு' : 'Dashboard'}</span>
      </Link>

      <h1 className="text-2xl font-bold text-slate-900">
        {isTa ? 'கொள்முதல் தேவைகள் & விசாரணைகள்' : 'Crop Requirements & Enquiries'}
      </h1>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('listings')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'listings'
              ? 'bg-teal-700 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <PackagePlus className="h-4 w-4" />
          <span>{isTa ? 'கொள்முதல் தேவைகள்' : 'My Crop Requirements'}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              activeTab === 'listings' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {listings.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('enquiries')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'enquiries'
              ? 'bg-teal-700 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Inbox className="h-4 w-4" />
          <span>{isTa ? 'விவசாயிகள் விசாரணைகள்' : 'Farmer Enquiries'}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              activeTab === 'enquiries' ? 'bg-teal-600 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {enquiries.length}
          </span>
        </button>
      </div>

      {activeTab === 'listings' ? (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleCreate}
            className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
          <h2 className="flex items-center gap-2 text-base font-bold text-slate-900">
            <Plus className="h-4 w-4 text-teal-700" />
            <span>{isTa ? 'புதிய கொள்முதல் பதிவு' : 'Publish Crop Requirement'}</span>
          </h2>
          <input
            type="text"
            required
            value={cropName}
            onChange={(e) => setCropName(e.target.value)}
            placeholder={isTa ? 'பயிர் பெயர்' : 'Crop Name'}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              required
              min="1"
              value={quantityKg}
              onChange={(e) => setQuantityKg(e.target.value)}
              placeholder={isTa ? 'அளவு (கிலோ)' : 'Qty (kg)'}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
            <input
              type="number"
              required
              min="1"
              step="0.01"
              value={pricePerKg}
              onChange={(e) => setPricePerKg(e.target.value)}
              placeholder={isTa ? 'விலை (₹/கிலோ)' : 'Price (₹/kg)'}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
            />
          </div>
          <select
            required
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          >
            <option value="">{isTa ? 'மாவட்டம் தேர்வு' : 'Select District'}</option>
            {TAMIL_NADU_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <input
            type="text"
            value={locationArea}
            onChange={(e) => setLocationArea(e.target.value)}
            placeholder={
              isTa
                ? 'கடை / சந்தை இடம் (எ.கா. கோயம்பேடு மார்க்கெட்)'
                : 'Shop / Market Area (e.g. Koyambedu Market)'
            }
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
          <label className="flex cursor-pointer items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 py-2 text-xs font-medium text-slate-700">
            <input
              type="checkbox"
              checked={pickupAvailable}
              onChange={(e) => setPickupAvailable(e.target.checked)}
              className="h-4 w-4 rounded border-slate-300 text-teal-700 focus:ring-teal-600"
            />
            <span>
              {isTa
                ? 'பண்ணையிலிருந்தே எடுத்துச் செல்வேன் (₹0 போக்குவரத்து)'
                : 'Farm-gate pickup available (₹0 transport)'}
            </span>
          </label>
          <textarea
            rows={2}
            value={conditions}
            onChange={(e) => setConditions(e.target.value)}
            placeholder={isTa ? 'நிபந்தனைகள் (விருப்பம்)' : 'Conditions (optional)'}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:border-teal-600 focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-teal-700 py-2.5 text-sm font-semibold text-white hover:bg-teal-800 disabled:opacity-60"
          >
            {submitting
              ? isTa ? 'வெளியிடுகிறது...' : 'Publishing...'
              : isTa ? 'வெளியிடு' : 'Publish Listing'}
          </button>
        </form>

          <div className="lg:col-span-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-bold text-slate-900">
                {isTa ? 'என் பதிவுகள்' : 'My Listings'}
              </h2>
              {loading ? (
                <p className="text-sm text-slate-500">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
              ) : listings.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {isTa ? 'இதுவரை பதிவுகள் இல்லை.' : 'No listings published yet.'}
                </p>
              ) : (
                <div className="space-y-3">
                  {listings.map((item) => (
                    <div
                      key={item.id}
                      className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3"
                    >
                      <div>
                        <div className="font-semibold text-slate-900">
                          {item.crop_name} — ₹{item.offered_price_per_kg}/kg
                        </div>
                        <div className="text-xs text-slate-600">
                          {item.quantity_kg} kg • {item.district}
                          {item.location_area ? ` (${item.location_area})` : ''} •{' '}
                          {item.pickup_available ? (
                            <span className="font-semibold text-emerald-700">
                              {isTa ? 'பண்ணை பிக்அப்' : 'Farm Pickup'} •{' '}
                            </span>
                          ) : null}
                          <span className="uppercase">{item.status}</span>
                        </div>
                      </div>
                      {item.status === 'active' && (
                        <button
                          type="button"
                          onClick={() => handleCloseListing(item.id)}
                          className="rounded-lg border border-slate-300 bg-white px-3 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          {isTa ? 'மூடு' : 'Close'}
                        </button>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </section>
          </div>
        </div>
      ) : (
        <section className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
          <h2 className="mb-3 text-base font-bold text-slate-900">
            {isTa ? 'விவசாயிகள் விசாரணைகள்' : 'Farmer Enquiries'}
          </h2>
          {loading ? (
            <p className="text-sm text-slate-500">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
          ) : enquiries.length === 0 ? (
            <p className="text-sm text-slate-500">
              {isTa ? 'இதுவரை விசாரணைகள் இல்லை.' : 'No enquiries received yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {enquiries.map((eq) => (
                <div
                  key={eq.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-3"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {eq.farmer?.full_name || 'Farmer'} ({eq.quantity_kg} kg{' '}
                        {eq.buyer_listings?.crop_name})
                      </div>
                      <div className="text-xs text-slate-600">
                        {eq.farmer?.district} {eq.farmer?.phone ? `• ${eq.farmer.phone}` : ''}
                      </div>
                      {eq.message && (
                        <p className="mt-1 text-xs text-slate-700">{eq.message}</p>
                      )}
                    </div>
                    {eq.status === 'pending' ? (
                      <div className="flex gap-1.5">
                        <button
                          type="button"
                          onClick={() => handleEnquiryStatus(eq.id, 'accepted')}
                          className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                        >
                          <Check className="h-3.5 w-3.5" />
                          <span>{isTa ? 'ஏற்று' : 'Accept'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => handleEnquiryStatus(eq.id, 'rejected')}
                          className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                        >
                          <X className="h-3.5 w-3.5" />
                          <span>{isTa ? 'நிராகரி' : 'Reject'}</span>
                        </button>
                      </div>
                    ) : (
                      <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium uppercase text-slate-700">
                        {eq.status}
                      </span>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
