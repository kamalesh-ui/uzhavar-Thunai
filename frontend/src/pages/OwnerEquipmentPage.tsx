import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { ArrowLeft, CalendarCheck2, Check, Plus, Tractor, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';
import { TAMIL_NADU_DISTRICTS } from '../types';

interface MyEquipment {
  id: string;
  equipment_type: string;
  title: string;
  district: string;
  hourly_rate: number | null;
  half_day_rate: number | null;
  full_day_rate: number | null;
  is_available: boolean;
}

interface RentalRequest {
  id: string;
  rental_type: string;
  start_time: string;
  end_time: string;
  total_cost: number;
  status: string;
  equipment_listings?: { title?: string; equipment_type?: string };
  farmer?: { full_name?: string; phone?: string; district?: string };
}

export function OwnerEquipmentPage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab: 'listings' | 'requests' =
    searchParams.get('tab') === 'requests' ? 'requests' : 'listings';

  const setActiveTab = (tab: 'listings' | 'requests') => {
    setSearchParams({ tab });
  };

  const [listings, setListings] = useState<MyEquipment[]>([]);
  const [requests, setRequests] = useState<RentalRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [eqType, setEqType] = useState('tractor');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [district, setDistrict] = useState('');
  const [hourlyRate, setHourlyRate] = useState('');
  const [halfDayRate, setHalfDayRate] = useState('');
  const [fullDayRate, setFullDayRate] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = async () => {
    setLoading(true);
    setError(null);
    try {
      const [lData, rData] = await Promise.all([
        apiRequest<{ listings: MyEquipment[] }>('/api/equipment/my-listings'),
        apiRequest<{ requests: RentalRequest[] }>('/api/equipment/requests'),
      ]);
      setListings(lData.listings);
      setRequests(rData.requests);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load equipment data.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await apiRequest('/api/equipment/listings', {
        method: 'POST',
        body: JSON.stringify({
          equipment_type: eqType,
          title,
          description: description || null,
          district,
          hourly_rate: hourlyRate ? Number(hourlyRate) : null,
          half_day_rate: halfDayRate ? Number(halfDayRate) : null,
          full_day_rate: fullDayRate ? Number(fullDayRate) : null,
        }),
      });
      setTitle('');
      setDescription('');
      setHourlyRate('');
      setHalfDayRate('');
      setFullDayRate('');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add equipment.');
    } finally {
      setSaving(false);
    }
  };

  const handleStatus = async (id: string, status: 'confirmed' | 'rejected') => {
    setError(null);
    try {
      await apiRequest(`/api/equipment/requests/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update booking.');
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-amber-700 hover:text-amber-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isTa ? 'முகப்பு' : 'Dashboard'}</span>
      </Link>

      <h1 className="text-2xl font-bold text-slate-900">
        {isTa ? 'என் இயந்திரங்கள் & வாடகை கோரிக்கைகள்' : 'My Machinery & Rental Requests'}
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
              ? 'bg-amber-600 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <Tractor className="h-4 w-4" />
          <span>{isTa ? 'என் இயந்திரங்கள்' : 'My Machinery Listings'}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              activeTab === 'listings' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {listings.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('requests')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-sm font-semibold transition ${
            activeTab === 'requests'
              ? 'bg-amber-600 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <CalendarCheck2 className="h-4 w-4" />
          <span>{isTa ? 'வாடகை கோரிக்கைகள்' : 'Rental Requests'}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              activeTab === 'requests' ? 'bg-amber-500 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {requests.length}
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
            <Plus className="h-4 w-4 text-amber-600" />
            <span>{isTa ? 'புதிய உபகரணம் சேர்' : 'Add Machinery Listing'}</span>
          </h2>
          <select
            value={eqType}
            onChange={(e) => setEqType(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="tractor">Tractor</option>
            <option value="drone">Drone</option>
            <option value="harvester">Harvester</option>
            <option value="rotavator">Rotavator</option>
            <option value="cultivator">Cultivator</option>
            <option value="other">Other</option>
          </select>
          <input
            type="text"
            required
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={isTa ? 'பெயர் (எ.கா. Mahindra 575)' : 'Title (e.g. Mahindra 575)'}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <select
            required
            value={district}
            onChange={(e) => setDistrict(e.target.value)}
            className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
          >
            <option value="">{isTa ? 'மாவட்டம் தேர்வு' : 'Select District'}</option>
            {TAMIL_NADU_DISTRICTS.map((d) => (
              <option key={d} value={d}>
                {d}
              </option>
            ))}
          </select>
          <div className="grid grid-cols-3 gap-2">
            <input
              type="number"
              min="1"
              value={hourlyRate}
              onChange={(e) => setHourlyRate(e.target.value)}
              placeholder={isTa ? 'மணி ₹' : 'Hr ₹'}
              className="rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
            />
            <input
              type="number"
              min="1"
              value={halfDayRate}
              onChange={(e) => setHalfDayRate(e.target.value)}
              placeholder={isTa ? 'அரை ₹' : 'Half ₹'}
              className="rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
            />
            <input
              type="number"
              min="1"
              value={fullDayRate}
              onChange={(e) => setFullDayRate(e.target.value)}
              placeholder={isTa ? 'முழு ₹' : 'Full ₹'}
              className="rounded-xl border border-slate-300 px-2.5 py-2 text-sm"
            />
          </div>
          <textarea
            rows={2}
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder={isTa ? 'விவரம் (விருப்பம்)' : 'Description (optional)'}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <button
            type="submit"
            disabled={saving}
            className="w-full rounded-xl bg-amber-600 py-2.5 text-sm font-semibold text-white hover:bg-amber-700 disabled:opacity-60"
          >
            {saving
              ? isTa ? 'சேர்க்கிறது...' : 'Adding...'
              : isTa ? 'பட்டியலிடு' : 'Publish Equipment'}
          </button>
        </form>

          <div className="lg:col-span-2">
            <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
              <h2 className="mb-3 text-base font-bold text-slate-900">
                {isTa ? 'என் இயந்திரங்கள்' : 'My Equipment'}
              </h2>
              {loading ? (
                <p className="text-sm text-slate-500">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
              ) : listings.length === 0 ? (
                <p className="text-sm text-slate-500">
                  {isTa ? 'இதுவரை இயந்திரங்கள் சேர்க்கப்படவில்லை.' : 'No equipment listed yet.'}
                </p>
              ) : (
                <div className="space-y-2">
                  {listings.map((item) => (
                    <div
                      key={item.id}
                      className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm"
                    >
                      <div className="font-semibold text-slate-900">
                        {item.title} ({item.equipment_type})
                      </div>
                      <div className="text-xs text-slate-600">
                        {item.district} • Hr: {item.hourly_rate ? `₹${item.hourly_rate}` : '—'} •
                        Half: {item.half_day_rate ? `₹${item.half_day_rate}` : '—'} • Full:{' '}
                        {item.full_day_rate ? `₹${item.full_day_rate}` : '—'}
                      </div>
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
            {isTa ? 'வாடகை கோரிக்கைகள்' : 'Booking Requests'}
          </h2>
          {loading ? (
            <p className="text-sm text-slate-500">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
          ) : requests.length === 0 ? (
            <p className="text-sm text-slate-500">
              {isTa ? 'இதுவரை கோரிக்கைகள் இல்லை.' : 'No booking requests yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {requests.map((r) => (
                <div
                  key={r.id}
                  className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-slate-100 bg-slate-50 p-3"
                >
                  <div>
                    <div className="font-semibold text-slate-900">
                      {r.equipment_listings?.title} — ₹{r.total_cost}
                    </div>
                    <div className="text-xs text-slate-600">
                      {r.farmer?.full_name} • {r.rental_type} •{' '}
                      {new Date(r.start_time).toLocaleString()} –{' '}
                      {new Date(r.end_time).toLocaleString()}
                    </div>
                  </div>
                  {r.status === 'pending' ? (
                    <div className="flex gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleStatus(r.id, 'confirmed')}
                        className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-2.5 py-1 text-xs font-semibold text-white hover:bg-emerald-800"
                      >
                        <Check className="h-3.5 w-3.5" />
                        <span>{isTa ? 'ஏற்று' : 'Confirm'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => handleStatus(r.id, 'rejected')}
                        className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 hover:bg-red-100"
                      >
                        <X className="h-3.5 w-3.5" />
                        <span>{isTa ? 'நிராகரி' : 'Reject'}</span>
                      </button>
                    </div>
                  ) : (
                    <span className="rounded-full bg-slate-200 px-2.5 py-0.5 text-xs font-medium uppercase text-slate-700">
                      {r.status}
                    </span>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </main>
  );
}
