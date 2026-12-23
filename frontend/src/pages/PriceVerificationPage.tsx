import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldAlert, Upload } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { supabase } from '../lib/supabase';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { TAMIL_NADU_DISTRICTS } from '../types';

interface Submission {
  id: string;
  crop_name: string;
  quantity_kg: number;
  selling_price_per_kg: number;
  sale_date: string;
  buyer_name: string | null;
  district: string;
  evidence_url: string | null;
  status: 'pending' | 'verified' | 'rejected' | 'flagged';
  ai_notes: string | null;
  created_at: string;
}

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-blue-50 text-blue-800',
  verified: 'bg-emerald-50 text-emerald-800',
  rejected: 'bg-red-50 text-red-700',
  flagged: 'bg-amber-50 text-amber-800',
};

export function PriceVerificationPage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [cropName, setCropName] = useState('');
  const [quantityKg, setQuantityKg] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [saleDate, setSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [buyerName, setBuyerName] = useState('');
  const [district, setDistrict] = useState('');
  const [file, setFile] = useState<File | null>(null);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const loadSubmissions = async () => {
    setLoading(true);
    try {
      const data = await apiRequest<{ submissions: Submission[] }>(
        '/api/verification/my-submissions'
      );
      setSubmissions(data.submissions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load submissions.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadSubmissions();
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      let evidenceUrl: string | null = null;
      if (file) {
        const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
        if (!allowedTypes.includes(file.type)) {
          throw new Error('Only JPG, PNG, WebP images or PDF receipts are allowed.');
        }
        if (file.size > 5 * 1024 * 1024) {
          throw new Error('Receipt file must be under 5 MB.');
        }
        if (supabase && user) {
          const ext = file.name.split('.').pop() || 'jpg';
          const path = `${user.id}/${Date.now()}.${ext}`;
          const { error: uploadError } = await supabase.storage
            .from('evidence')
            .upload(path, file, { upsert: false });
          if (uploadError) {
            throw new Error(`Upload failed: ${uploadError.message}`);
          }
          const { data: pub } = supabase.storage.from('evidence').getPublicUrl(path);
          evidenceUrl = pub.publicUrl;
        }
      }

      await apiRequest('/api/verification/submissions', {
        method: 'POST',
        body: JSON.stringify({
          crop_name: cropName,
          quantity_kg: Number(quantityKg),
          selling_price_per_kg: Number(sellingPrice),
          sale_date: saleDate,
          buyer_name: buyerName || null,
          district,
          evidence_url: evidenceUrl,
        }),
      });

      setSuccess(
        isTa
          ? 'விற்பனை விலை பதிவு செய்யப்பட்டது! மனித நிர்வாகி ஆய்வுக்காக அனுப்பப்பட்டுள்ளது.'
          : 'Submission recorded and queued for verification.'
      );
      setCropName('');
      setQuantityKg('');
      setSellingPrice('');
      setBuyerName('');
      setFile(null);
      await loadSubmissions();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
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
        {isTa ? 'விற்பனை விலை பதிவு & சரிபார்ப்பு' : 'Actual Selling Price Verification'}
      </h1>
      <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span>
          {isTa
            ? 'குறிப்பு: தானியங்கி சோதனைகளால் ரசீது உண்மையானதா என்பதை நிரூபிக்க முடியாது. சந்தேகத்திற்குரிய பதிவுகள் மனித நிர்வாகி ஆய்வுக்கு அனுப்பப்படும்.'
            : 'Note: Automated checks cannot prove a receipt is genuine. Uncertain or flagged records are reviewed by a human administrator.'}
        </span>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}
      {success && (
        <div className="mt-4 flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
          <CheckCircle2 className="h-4 w-4" />
          <span>{success}</span>
        </div>
      )}

      <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <form
          onSubmit={handleSubmit}
          className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
        >
          <h2 className="text-base font-bold text-slate-900">
            {isTa ? 'விற்பனை விவரங்களை பதிவு செய்க' : 'Submit Actual Sale'}
          </h2>
          <input
            type="text"
            required
            value={cropName}
            onChange={(e) => setCropName(e.target.value)}
            placeholder={isTa ? 'பயிர் பெயர்' : 'Crop Name'}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <div className="grid grid-cols-2 gap-2">
            <input
              type="number"
              required
              min="1"
              value={quantityKg}
              onChange={(e) => setQuantityKg(e.target.value)}
              placeholder={isTa ? 'அளவு (கிலோ)' : 'Qty (kg)'}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <input
              type="number"
              required
              min="0.01"
              step="0.01"
              value={sellingPrice}
              onChange={(e) => setSellingPrice(e.target.value)}
              placeholder={isTa ? 'விலை (₹/கிலோ)' : 'Price (₹/kg)'}
              className="rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
          </div>
          <input
            type="date"
            required
            value={saleDate}
            onChange={(e) => setSaleDate(e.target.value)}
            className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
          />
          <input
            type="text"
            value={buyerName}
            onChange={(e) => setBuyerName(e.target.value)}
            placeholder={isTa ? 'வியாபாரி பெயர்' : 'Buyer Name'}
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

          <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-700 hover:bg-slate-100">
            <Upload className="h-4 w-4 text-emerald-700" />
            <span>
              {file
                ? file.name
                : isTa ? 'ரசீது / ஆதாரம் பதிவேற்று (max 5MB)' : 'Upload Receipt / Evidence (max 5MB)'}
            </span>
            <input
              type="file"
              accept="image/*,.pdf"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="hidden"
            />
          </label>

          <button
            type="submit"
            disabled={submitting}
            className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
          >
            {submitting
              ? isTa ? 'சமர்ப்பிக்கிறது...' : 'Submitting...'
              : isTa ? 'சமர்ப்பி' : 'Submit for Review'}
          </button>
        </form>

        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
          <h2 className="mb-3 text-base font-bold text-slate-900">
            {isTa ? 'என் பதிவுகள்' : 'My Submissions'}
          </h2>
          {loading ? (
            <p className="text-sm text-slate-500">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
          ) : submissions.length === 0 ? (
            <p className="text-sm text-slate-500">
              {isTa ? 'இதுவரை பதிவுகள் இல்லை.' : 'No submissions yet.'}
            </p>
          ) : (
            <div className="space-y-3">
              {submissions.map((s) => (
                <div
                  key={s.id}
                  className="rounded-xl border border-slate-100 bg-slate-50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <div className="font-semibold text-slate-900">
                        {s.crop_name} — ₹{s.selling_price_per_kg}/kg ({s.quantity_kg} kg)
                      </div>
                      <div className="text-xs text-slate-600">
                        {s.sale_date} • {s.district} {s.buyer_name ? `• ${s.buyer_name}` : ''}
                      </div>
                    </div>
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                        STATUS_STYLE[s.status] || 'bg-slate-200 text-slate-700'
                      }`}
                    >
                      {s.status}
                    </span>
                  </div>
                  {s.ai_notes && (
                    <p className="mt-2 text-xs text-slate-600">{s.ai_notes}</p>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
