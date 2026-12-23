import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, CheckCircle2, ShieldAlert, Upload } from 'lucide-react';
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
  buyer_code?: string | null;
  evidence_type?: string | null;
  district: string;
  evidence_url: string | null;
  status: 'pending' | 'verified' | 'rejected' | 'flagged';
  ai_notes: string | null;
  created_at: string;
}

interface RegisteredBuyer {
  id: string;
  buyer_code: string;
  full_name: string;
  district: string;
  is_verified: boolean;
}

interface ComplaintItem {
  id: string;
  reported_code: string | null;
  reported_name: string | null;
  reason: string;
  details: string;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  admin_notes: string | null;
  created_at: string;
}

const STATUS_STYLE: Record<string, string> = {
  pending: 'bg-blue-50 text-blue-800',
  verified: 'bg-emerald-50 text-emerald-800',
  rejected: 'bg-red-50 text-red-700',
  flagged: 'bg-amber-50 text-amber-800',
  open: 'bg-amber-50 text-amber-800',
  reviewing: 'bg-blue-50 text-blue-800',
  resolved: 'bg-emerald-50 text-emerald-800',
  dismissed: 'bg-slate-100 text-slate-600',
};

export function PriceVerificationPage() {
  const { user } = useAuth();
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [tab, setTab] = useState<'sale' | 'complaint'>('sale');
  const [buyers, setBuyers] = useState<RegisteredBuyer[]>([]);

  // Record Sale form state
  const [cropName, setCropName] = useState('');
  const [quantityKg, setQuantityKg] = useState('');
  const [sellingPrice, setSellingPrice] = useState('');
  const [saleDate, setSaleDate] = useState(new Date().toISOString().slice(0, 10));
  const [selectedBuyerId, setSelectedBuyerId] = useState('');
  const [buyerName, setBuyerName] = useState('');
  const [district, setDistrict] = useState('');
  const [evidenceType, setEvidenceType] = useState<'receipt' | 'upi_screenshot' | 'handwritten_slip' | 'no_bill'>('receipt');
  const [farmerNotes, setFarmerNotes] = useState('');
  const [file, setFile] = useState<File | null>(null);

  // Complaint form state
  const [cmpBuyerId, setCmpBuyerId] = useState('');
  const [cmpBuyerCode, setCmpBuyerCode] = useState('');
  const [cmpReason, setCmpReason] = useState('paid_less');
  const [cmpDetails, setCmpDetails] = useState('');
  const [cmpFile, setCmpFile] = useState<File | null>(null);

  const [submissions, setSubmissions] = useState<Submission[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const uploadEvidence = async (targetFile: File | null): Promise<string | null> => {
    if (!targetFile) return null;
    const allowedTypes = ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'];
    if (!allowedTypes.includes(targetFile.type)) {
      throw new Error('Only JPG, PNG, WebP images or PDF files are allowed.');
    }
    if (targetFile.size > 5 * 1024 * 1024) {
      throw new Error('File must be under 5 MB.');
    }
    if (supabase && user) {
      const ext = targetFile.name.split('.').pop() || 'jpg';
      const path = `${user.id}/${Date.now()}.${ext}`;
      const { error: uploadError } = await supabase.storage
        .from('evidence')
        .upload(path, targetFile, { upsert: false });
      if (uploadError) throw new Error(`Upload failed: ${uploadError.message}`);
      const { data: pub } = supabase.storage.from('evidence').getPublicUrl(path);
      return pub.publicUrl;
    }
    return null;
  };

  const loadAll = async () => {
    setLoading(true);
    try {
      const [subRes, buyerRes, cmpRes] = await Promise.allSettled([
        apiRequest<{ submissions: Submission[] }>('/api/verification/my-submissions'),
        apiRequest<{ buyers: RegisteredBuyer[] }>('/api/marketplace/buyers'),
        apiRequest<{ complaints: ComplaintItem[] }>('/api/verification/my-complaints'),
      ]);
      if (subRes.status === 'fulfilled') setSubmissions(subRes.value.submissions);
      if (buyerRes.status === 'fulfilled') setBuyers(buyerRes.value.buyers);
      if (cmpRes.status === 'fulfilled') setComplaints(cmpRes.value.complaints);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleSubmitSale = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const evidenceUrl = await uploadEvidence(file);
      const picked = buyers.find((b) => b.id === selectedBuyerId);

      await apiRequest('/api/verification/submissions', {
        method: 'POST',
        body: JSON.stringify({
          crop_name: cropName,
          quantity_kg: Number(quantityKg),
          selling_price_per_kg: Number(sellingPrice),
          sale_date: saleDate,
          buyer_id: picked ? picked.id : null,
          buyer_code: picked ? picked.buyer_code : null,
          buyer_name: picked ? picked.full_name : buyerName || null,
          district,
          evidence_type: evidenceType,
          evidence_url: evidenceUrl,
          farmer_notes: farmerNotes || null,
        }),
      });

      setSuccess(
        isTa
          ? 'விற்பனை விலை பதிவு செய்யப்பட்டது! மனித நிர்வாகி ஆய்வுக்காக அனுப்பப்பட்டுள்ளது.'
          : 'Sale recorded and queued for verification.'
      );
      setCropName('');
      setQuantityKg('');
      setSellingPrice('');
      setSelectedBuyerId('');
      setBuyerName('');
      setFarmerNotes('');
      setFile(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submission failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleSubmitComplaint = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    setSuccess(null);

    try {
      const evidenceUrl = await uploadEvidence(cmpFile);
      const picked = buyers.find((b) => b.id === cmpBuyerId);

      await apiRequest('/api/verification/complaints', {
        method: 'POST',
        body: JSON.stringify({
          reported_user_id: picked ? picked.id : null,
          reported_code: picked ? picked.buyer_code : cmpBuyerCode.trim().toUpperCase() || null,
          reported_name: picked ? picked.full_name : null,
          reason: cmpReason,
          details: cmpDetails,
          evidence_url: evidenceUrl,
        }),
      });

      setSuccess(
        isTa
          ? 'புகார் பதிவு செய்யப்பட்டது! நிர்வாகி விரைவில் ஆய்வு செய்வார்.'
          : 'Complaint submitted! An administrator will review it.'
      );
      setCmpBuyerId('');
      setCmpBuyerCode('');
      setCmpDetails('');
      setCmpFile(null);
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to submit complaint. Run the latest schema.sql if the complaints table is missing.');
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
        {isTa ? 'விற்பனை பதிவு & புகார் மையம்' : 'Record Sale & Complaints'}
      </h1>
      <div className="mt-3 flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
        <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
        <span>
          {isTa
            ? 'அச்சு ரசீது இல்லையென்றாலும் UPI திரைப்பிடிப்பு அல்லது கையெழுத்து சீட்டு சேர்க்கலாம். ஒவ்வொரு வியாபாரிக்கும் தனித்துவ ID (எ.கா. UT-B-XXXXXX) உள்ளதால் புகார் அளிக்க எளிதாக இருக்கும்.'
            : 'No printed bill? You can attach a UPI screenshot, handwritten slip, or self-declared note. Every buyer has a unique ID (e.g. UT-B-XXXXXX) so complaints are never confused.'}
        </span>
      </div>

      {/* Tabs */}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => {
            setTab('sale');
            setError(null);
            setSuccess(null);
          }}
          className={`rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'sale'
              ? 'bg-emerald-700 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          {isTa ? 'விற்பனை விலை பதிவு' : 'Record Actual Sale'}
        </button>
        <button
          type="button"
          onClick={() => {
            setTab('complaint');
            setError(null);
            setSuccess(null);
          }}
          className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'complaint'
              ? 'bg-red-700 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          <span>{isTa ? 'புகார் பதிவு' : 'Raise Complaint'}</span>
          {complaints.length > 0 && (
            <span className="rounded-full bg-white/20 px-2 py-0.5 text-xs">
              {complaints.length}
            </span>
          )}
        </button>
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

      {tab === 'sale' ? (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSubmitSale}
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

            {/* Unique Buyer selector */}
            <select
              value={selectedBuyerId}
              onChange={(e) => setSelectedBuyerId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">
                {isTa ? 'வெளி / பிற வியாபாரி' : 'Offline / Other Buyer'}
              </option>
              {buyers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.full_name} • {b.district || '-'} • {b.buyer_code}
                </option>
              ))}
            </select>

            {!selectedBuyerId && (
              <input
                type="text"
                value={buyerName}
                onChange={(e) => setBuyerName(e.target.value)}
                placeholder={isTa ? 'வெளி வியாபாரி பெயர் (விருப்பம்)' : 'Offline Buyer Name (optional)'}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
              />
            )}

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

            {/* Evidence type selector */}
            <select
              value={evidenceType}
              onChange={(e) => setEvidenceType(e.target.value as any)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="receipt">{isTa ? 'அச்சு ரசீது / பில்' : 'Printed Bill / Receipt'}</option>
              <option value="upi_screenshot">{isTa ? 'UPI / வங்கி திரைப்பிடிப்பு' : 'UPI / Bank Screenshot'}</option>
              <option value="handwritten_slip">{isTa ? 'கையெழுத்து சீட்டு / எடை ரசீது' : 'Handwritten Slip / Weigh Note'}</option>
              <option value="no_bill">{isTa ? 'பில் இல்லை (சுய அறிவிப்பு)' : 'No Bill (Self-declared)'}</option>
            </select>

            {evidenceType !== 'no_bill' && (
              <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-700 hover:bg-slate-100">
                <Upload className="h-4 w-4 text-emerald-700" />
                <span>
                  {file
                    ? file.name
                    : isTa ? 'ஆதாரம் பதிவேற்று (JPG/PNG/PDF, max 5MB)' : 'Upload Evidence (JPG/PNG/PDF, max 5MB)'}
                </span>
                <input
                  type="file"
                  accept="image/*,.pdf"
                  onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                  className="hidden"
                />
              </label>
            )}

            <textarea
              rows={2}
              value={farmerNotes}
              onChange={(e) => setFarmerNotes(e.target.value)}
              placeholder={isTa ? 'குறிப்பு (எ.கா. பணமாக விற்பனை)' : 'Note (optional, e.g. cash sale at farm gate)'}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />

            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-emerald-700 py-2.5 text-sm font-semibold text-white hover:bg-emerald-800 disabled:opacity-60"
            >
              {submitting
                ? isTa ? 'சமர்ப்பிக்கிறது...' : 'Submitting...'
                : isTa ? 'பதிவு செய்' : 'Submit for Verification'}
            </button>
          </form>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              {isTa ? 'என் விற்பனை பதிவுகள்' : 'My Submissions'}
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
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900">
                        {s.crop_name} — ₹{s.selling_price_per_kg}/kg ({s.quantity_kg} kg)
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                          STATUS_STYLE[s.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {s.status}
                      </span>
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      {s.sale_date} • {s.district}
                      {s.buyer_name ? ` • ${s.buyer_name}` : ''}
                      {s.buyer_code ? ` (${s.buyer_code})` : ''}
                    </div>
                    {s.ai_notes && (
                      <p className="mt-1 text-xs text-slate-700">{s.ai_notes}</p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      ) : (
        <div className="mt-6 grid grid-cols-1 gap-6 lg:grid-cols-3">
          <form
            onSubmit={handleSubmitComplaint}
            className="h-fit space-y-3 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
          >
            <h2 className="text-base font-bold text-slate-900">
              {isTa ? 'வியாபாரி மீது புகார் அளி' : 'Raise a Complaint'}
            </h2>
            <select
              value={cmpBuyerId}
              onChange={(e) => setCmpBuyerId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="">
                {isTa ? 'அல்லது கீழே Buyer ID உள்ளிடவும்' : 'Select Buyer (or enter ID below)'}
              </option>
              {buyers.map((b) => (
                <option key={b.id} value={b.id}>
                  {b.full_name} • {b.district || '-'} • {b.buyer_code}
                </option>
              ))}
            </select>
            {!cmpBuyerId && (
              <input
                type="text"
                required={!cmpBuyerId}
                value={cmpBuyerCode}
                onChange={(e) => setCmpBuyerCode(e.target.value)}
                placeholder={isTa ? 'Buyer ID (எ.கா. UT-B-A4F9C2)' : 'Buyer ID (e.g. UT-B-A4F9C2)'}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 font-mono text-sm uppercase"
              />
            )}
            <select
              value={cmpReason}
              onChange={(e) => setCmpReason(e.target.value)}
              className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm"
            >
              <option value="paid_less">{isTa ? 'ஒப்பந்த விலையைவிட குறைவாக கொடுத்தார்' : 'Paid less than agreed price'}</option>
              <option value="unpaid">{isTa ? 'பணம் செலுத்தவில்லை / தாமதம்' : 'Delayed or unpaid amount'}</option>
              <option value="no_bill">{isTa ? 'பில் / ரசீது தர மறுத்தார்' : 'Refused to give receipt / proof'}</option>
              <option value="fake_listing">{isTa ? 'தவறான / போலி பதிவு' : 'Misleading or fake listing'}</option>
              <option value="other">{isTa ? 'மற்ற காரணம்' : 'Other issue'}</option>
            </select>
            <textarea
              required
              rows={3}
              value={cmpDetails}
              onChange={(e) => setCmpDetails(e.target.value)}
              placeholder={isTa ? 'என்ன நடந்தது என்பதை எழுதுங்கள் (பில் இல்லையென்றாலும் பரவாயில்லை)' : 'Describe what happened (no bill required to report)'}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm"
            />
            <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-slate-300 bg-slate-50 p-3 text-xs text-slate-700 hover:bg-slate-100">
              <Upload className="h-4 w-4 text-slate-600" />
              <span>
                {cmpFile
                  ? cmpFile.name
                  : isTa ? 'ஆதாரம் (விருப்பம் - UPI / புகைப்படம்)' : 'Optional proof (UPI / photo)'}
              </span>
              <input
                type="file"
                accept="image/*,.pdf"
                onChange={(e) => setCmpFile(e.target.files?.[0] ?? null)}
                className="hidden"
              />
            </label>
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-red-700 py-2.5 text-sm font-semibold text-white hover:bg-red-800 disabled:opacity-60"
            >
              {submitting
                ? isTa ? 'சமர்ப்பிக்கிறது...' : 'Submitting...'
                : isTa ? 'புகார் பதிவு செய்' : 'Submit Complaint'}
            </button>
          </form>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm lg:col-span-2">
            <h2 className="mb-3 text-base font-bold text-slate-900">
              {isTa ? 'என் புகார்கள்' : 'My Complaints'}
            </h2>
            {loading ? (
              <p className="text-sm text-slate-500">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
            ) : complaints.length === 0 ? (
              <p className="text-sm text-slate-500">
                {isTa ? 'இதுவரை புகார்கள் இல்லை.' : 'No complaints filed yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {complaints.map((c) => (
                  <div
                    key={c.id}
                    className="rounded-xl border border-slate-100 bg-slate-50 p-3 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="font-semibold text-slate-900">
                        {c.reported_name || 'Buyer'}{' '}
                        {c.reported_code && (
                          <span className="rounded bg-white px-1.5 py-0.5 font-mono text-xs text-slate-700">
                            {c.reported_code}
                          </span>
                        )}
                      </div>
                      <span
                        className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                          STATUS_STYLE[c.status] || 'bg-slate-100 text-slate-700'
                        }`}
                      >
                        {c.status}
                      </span>
                    </div>
                    <div className="mt-1 text-xs font-medium text-slate-700">{c.reason}</div>
                    <p className="mt-0.5 text-xs text-slate-600">{c.details}</p>
                    {c.admin_notes && (
                      <p className="mt-1 text-xs font-medium text-emerald-800">
                        Admin: {c.admin_notes}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>
        </div>
      )}
    </main>
  );
}
