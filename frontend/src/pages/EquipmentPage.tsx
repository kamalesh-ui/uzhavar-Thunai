import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Calendar, CheckCircle2, MapPin, Search, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';
import { TAMIL_NADU_DISTRICTS } from '../types';

interface EquipmentListing {
  id: string;
  equipment_type: string;
  title: string;
  description: string | null;
  district: string;
  hourly_rate: number | null;
  half_day_rate: number | null;
  full_day_rate: number | null;
  is_available: boolean;
  profiles?: { full_name?: string; phone?: string; district?: string };
}

const EQUIPMENT_TYPES = [
  { value: 'tractor', en: 'Tractor', ta: 'டிராக்டர்' },
  { value: 'drone', en: 'Drone', ta: 'ட்ரோன்' },
  { value: 'harvester', en: 'Harvester', ta: 'அறுவடை இயந்திரம்' },
  { value: 'rotavator', en: 'Rotavator', ta: 'ரோட்டாவேட்டர்' },
  { value: 'cultivator', en: 'Cultivator', ta: 'கல்டிவேட்டர்' },
  { value: 'other', en: 'Other', ta: 'மற்றவை' },
];

export function EquipmentPage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [typeFilter, setTypeFilter] = useState('');
  const [district, setDistrict] = useState('');
  const [listings, setListings] = useState<EquipmentListing[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const [selected, setSelected] = useState<EquipmentListing | null>(null);
  const [rentalType, setRentalType] = useState<'hourly' | 'half_day' | 'full_day'>('hourly');
  const [startTime, setStartTime] = useState('');
  const [endTime, setEndTime] = useState('');
  const [booking, setBooking] = useState(false);

  const fetchEquipment = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (typeFilter) params.set('equipment_type', typeFilter);
      if (district) params.set('district', district);
      const qs = params.toString();
      const data = await apiRequest<{ listings: EquipmentListing[] }>(
        `/api/equipment/listings${qs ? `?${qs}` : ''}`
      );
      setListings(data.listings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load equipment.');
    } finally {
      setLoading(false);
    }
  }, [typeFilter, district]);

  useEffect(() => {
    fetchEquipment();
  }, []);

  const handleBook = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selected) return;
    setBooking(true);
    setError(null);
    setSuccess(null);
    try {
      await apiRequest('/api/equipment/requests', {
        method: 'POST',
        body: JSON.stringify({
          equipment_id: selected.id,
          rental_type: rentalType,
          start_time: new Date(startTime).toISOString(),
          end_time: new Date(endTime).toISOString(),
        }),
      });
      setSuccess(
        isTa
          ? 'வாடகை கோரிக்கை உரிமையாளருக்கு அனுப்பப்பட்டது!'
          : 'Rental request sent to the equipment owner!'
      );
      setSelected(null);
      setStartTime('');
      setEndTime('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit booking request.');
    } finally {
      setBooking(false);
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
        {isTa ? 'வேளாண் உபகரண வாடகை' : 'Agricultural Equipment Rental'}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        {isTa
          ? 'டிராக்டர், ட்ரோன், அறுவடை இயந்திரம் ஆகியவற்றை மணி, அரை நாள், முழு நாள் வாடகைக்கு எடுக்கவும்.'
          : 'Search nearby machinery and request hourly, half-day, or full-day rentals.'}
      </p>

      <form
        onSubmit={(e) => {
          e.preventDefault();
          fetchEquipment();
        }}
        className="mt-5 grid grid-cols-1 gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:grid-cols-3"
      >
        <select
          value={typeFilter}
          onChange={(e) => setTypeFilter(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
        >
          <option value="">{isTa ? 'அனைத்து உபகரணங்கள்' : 'All Equipment Types'}</option>
          {EQUIPMENT_TYPES.map((t) => (
            <option key={t.value} value={t.value}>
              {isTa ? t.ta : t.en}
            </option>
          ))}
        </select>
        <select
          value={district}
          onChange={(e) => setDistrict(e.target.value)}
          className="rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm"
        >
          <option value="">{isTa ? 'அனைத்து மாவட்டங்கள்' : 'All Districts'}</option>
          {TAMIL_NADU_DISTRICTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
        </select>
        <button
          type="submit"
          className="flex items-center justify-center gap-2 rounded-xl bg-emerald-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
        >
          <Search className="h-4 w-4" />
          <span>{isTa ? 'தேடு' : 'Search'}</span>
        </button>
      </form>

      {success && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{success}</span>
        </div>
      )}

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6">
        {loading ? (
          <p className="text-sm text-slate-600">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
        ) : listings.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            {isTa
              ? 'தற்போது வாடகைக்கு உபகரணங்கள் கிடைக்கவில்லை.'
              : 'No available equipment listings found for your filters.'}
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
                      <span className="rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold uppercase text-amber-800">
                        {item.equipment_type}
                      </span>
                      <h3 className="mt-1.5 text-lg font-bold text-slate-900">{item.title}</h3>
                      <p className="text-xs text-slate-600">
                        {item.profiles?.full_name || (isTa ? 'உபகரண உரிமையாளர்' : 'Equipment Owner')}
                      </p>
                    </div>
                    <span className="inline-flex items-center gap-1 text-xs text-slate-600">
                      <MapPin className="h-3.5 w-3.5" />
                      {item.district}
                    </span>
                  </div>

                  {item.description && (
                    <p className="mt-2 text-xs text-slate-600">{item.description}</p>
                  )}

                  <div className="mt-3 grid grid-cols-3 gap-2 text-center text-xs">
                    <div className="rounded-xl bg-slate-50 p-2">
                      <div className="text-slate-500">{isTa ? 'மணி' : 'Hourly'}</div>
                      <div className="font-bold text-slate-900">
                        {item.hourly_rate ? `₹${item.hourly_rate}` : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2">
                      <div className="text-slate-500">{isTa ? 'அரை நாள்' : 'Half-day'}</div>
                      <div className="font-bold text-slate-900">
                        {item.half_day_rate ? `₹${item.half_day_rate}` : '—'}
                      </div>
                    </div>
                    <div className="rounded-xl bg-slate-50 p-2">
                      <div className="text-slate-500">{isTa ? 'முழு நாள்' : 'Full-day'}</div>
                      <div className="font-bold text-slate-900">
                        {item.full_day_rate ? `₹${item.full_day_rate}` : '—'}
                      </div>
                    </div>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setSelected(item);
                    setRentalType(
                      item.hourly_rate
                        ? 'hourly'
                        : item.half_day_rate
                        ? 'half_day'
                        : 'full_day'
                    );
                  }}
                  className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800"
                >
                  <Calendar className="h-4 w-4" />
                  <span>{isTa ? 'வாடகை கோரிக்கை அனுப்பு' : 'Request Rental'}</span>
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {selected && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="text-lg font-bold text-slate-900">{selected.title}</h2>
              <button
                type="button"
                onClick={() => setSelected(null)}
                className="rounded-lg p-1 text-slate-500 hover:bg-slate-100"
              >
                <X className="h-5 w-5" />
              </button>
            </div>
            <form onSubmit={handleBook} className="space-y-3">
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isTa ? 'வாடகை வகை' : 'Rental Option'}
                </label>
                <select
                  value={rentalType}
                  onChange={(e) =>
                    setRentalType(e.target.value as 'hourly' | 'half_day' | 'full_day')
                  }
                  className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
                >
                  {selected.hourly_rate && (
                    <option value="hourly">
                      {isTa ? 'மணிநேர வாடகை' : 'Hourly'} (₹{selected.hourly_rate}/hr)
                    </option>
                  )}
                  {selected.half_day_rate && (
                    <option value="half_day">
                      {isTa ? 'அரை நாள்' : 'Half-day'} (₹{selected.half_day_rate})
                    </option>
                  )}
                  {selected.full_day_rate && (
                    <option value="full_day">
                      {isTa ? 'முழு நாள்' : 'Full-day'} (₹{selected.full_day_rate})
                    </option>
                  )}
                </select>
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isTa ? 'தொடக்க நேரம்' : 'Start Date & Time'}
                </label>
                <input
                  type="datetime-local"
                  required
                  value={startTime}
                  onChange={(e) => setStartTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-xs font-medium text-slate-700">
                  {isTa ? 'முடிவு நேரம்' : 'End Date & Time'}
                </label>
                <input
                  type="datetime-local"
                  required
                  value={endTime}
                  onChange={(e) => setEndTime(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                disabled={booking}
                className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
              >
                {booking
                  ? isTa ? 'அனுப்புகிறது...' : 'Submitting...'
                  : isTa ? 'உறுதிப்படுத்தி அனுப்பு' : 'Confirm & Request'}
              </button>
            </form>
          </div>
        </div>
      )}
    </main>
  );
}
