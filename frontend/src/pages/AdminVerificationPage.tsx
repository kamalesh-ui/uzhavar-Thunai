import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, ArrowLeft, Check, Flag, ShieldCheck, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';

interface QueueItem {
  id: string;
  crop_name: string;
  quantity_kg: number;
  selling_price_per_kg: number;
  sale_date: string;
  buyer_name: string | null;
  buyer_code?: string | null;
  evidence_type?: string | null;
  farmer_notes?: string | null;
  district: string;
  evidence_url: string | null;
  status: string;
  ai_notes: string | null;
  farmer?: { full_name?: string; phone?: string; district?: string };
}

interface ComplaintItem {
  id: string;
  reported_code: string | null;
  reported_name: string | null;
  reason: string;
  details: string;
  evidence_url: string | null;
  status: 'open' | 'reviewing' | 'resolved' | 'dismissed';
  admin_notes: string | null;
  created_at: string;
}

const COMPLAINT_STATUS_STYLE: Record<string, string> = {
  open: 'bg-amber-50 text-amber-800',
  reviewing: 'bg-blue-50 text-blue-800',
  resolved: 'bg-emerald-50 text-emerald-800',
  dismissed: 'bg-slate-100 text-slate-600',
};

export function AdminVerificationPage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [tab, setTab] = useState<'prices' | 'complaints'>('prices');
  const [items, setItems] = useState<QueueItem[]>([]);
  const [complaints, setComplaints] = useState<ComplaintItem[]>([]);
  const [adminNotes, setAdminNotes] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    try {
      const [qRes, cRes] = await Promise.allSettled([
        apiRequest<{ submissions: QueueItem[] }>('/api/verification/admin/queue'),
        apiRequest<{ complaints: ComplaintItem[] }>('/api/verification/admin/complaints'),
      ]);
      if (qRes.status === 'fulfilled') setItems(qRes.value.submissions);
      if (cRes.status === 'fulfilled') setComplaints(cRes.value.complaints);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load review queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const handleReview = async (
    id: string,
    status: 'verified' | 'rejected' | 'flagged'
  ) => {
    setError(null);
    try {
      await apiRequest(`/api/verification/admin/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

  const handleComplaintStatus = async (
    id: string,
    status: 'reviewing' | 'resolved' | 'dismissed'
  ) => {
    setError(null);
    try {
      await apiRequest(`/api/verification/admin/complaints/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          status,
          admin_notes: adminNotes[id]?.trim() || null,
        }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update complaint.');
    }
  };

  const openComplaintCount = complaints.filter(
    (c) => c.status === 'open' || c.status === 'reviewing'
  ).length;

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1.5 text-sm font-medium text-slate-700 hover:text-slate-900"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{isTa ? 'முகப்பு' : 'Dashboard'}</span>
      </Link>

      <h1 className="text-2xl font-bold text-slate-900">
        {isTa ? 'நிர்வாகி சரிபார்ப்பு & புகார்கள்' : 'Admin Verification & Complaints'}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        {isTa
          ? 'விற்பனை விலை பதிவுகள் மற்றும் விவசாயிகள் அளித்த புகார்களை ஆய்வு செய்யவும்.'
          : 'Review pending/flagged selling prices and farmer complaints linked by Buyer ID.'}
      </p>

      {/* Tabs */}
      <div className="mt-5 flex flex-wrap gap-2">
        <button
          type="button"
          onClick={() => setTab('prices')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'prices'
              ? 'bg-slate-900 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <ShieldCheck className="h-4 w-4" />
          <span>{isTa ? 'விலை சரிபார்ப்பு' : 'Price Reviews'}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              tab === 'prices' ? 'bg-white/20 text-white' : 'bg-slate-100 text-slate-600'
            }`}
          >
            {items.length}
          </span>
        </button>
        <button
          type="button"
          onClick={() => setTab('complaints')}
          className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-sm font-semibold transition ${
            tab === 'complaints'
              ? 'bg-red-700 text-white shadow-sm'
              : 'border border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
          }`}
        >
          <AlertTriangle className="h-4 w-4" />
          <span>{isTa ? 'புகார்கள்' : 'Complaints'}</span>
          <span
            className={`rounded-full px-2 py-0.5 text-xs ${
              tab === 'complaints' ? 'bg-white/20 text-white' : 'bg-amber-100 text-amber-800'
            }`}
          >
            {openComplaintCount}
          </span>
        </button>
      </div>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6 space-y-4">
        {loading ? (
          <p className="text-sm text-slate-600">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
        ) : tab === 'prices' ? (
          items.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
              {isTa
                ? 'தற்போது ஆய்வு செய்ய பதிவுகள் எதுவும் இல்லை.'
                : 'No pending or flagged submissions in the queue.'}
            </div>
          ) : (
            items.map((item) => (
              <div
                key={item.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-start justify-between gap-3">
                  <div>
                    <div className="text-lg font-bold text-slate-900">
                      {item.crop_name} — ₹{item.selling_price_per_kg}/kg ({item.quantity_kg} kg)
                    </div>
                    <div className="mt-0.5 text-xs text-slate-600">
                      Farmer: {item.farmer?.full_name || 'Unknown'} • {item.district} •{' '}
                      {item.sale_date}
                      {item.buyer_name ? ` • Buyer: ${item.buyer_name}` : ''}
                      {item.buyer_code ? ` (${item.buyer_code})` : ''}
                      {item.evidence_type ? ` • Proof: ${item.evidence_type}` : ''}
                    </div>
                    {item.farmer_notes && (
                      <p className="mt-1 text-xs text-slate-700">Note: {item.farmer_notes}</p>
                    )}
                    {item.ai_notes && (
                      <p className="mt-2 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                        {item.ai_notes}
                      </p>
                    )}
                    {item.evidence_url && (
                      <a
                        href={item.evidence_url}
                        target="_blank"
                        rel="noreferrer"
                        className="mt-2 inline-block text-xs font-semibold text-emerald-700 underline"
                      >
                        View Supporting Evidence
                      </a>
                    )}
                  </div>

                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => handleReview(item.id, 'verified')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                    >
                      <Check className="h-3.5 w-3.5" />
                      <span>{isTa ? 'சரிபார்த்து ஏற்பு' : 'Verify'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(item.id, 'flagged')}
                      className="inline-flex items-center gap-1 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-900 hover:bg-amber-200"
                    >
                      <Flag className="h-3.5 w-3.5" />
                      <span>Flag</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => handleReview(item.id, 'rejected')}
                      className="inline-flex items-center gap-1 rounded-lg bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-100"
                    >
                      <X className="h-3.5 w-3.5" />
                      <span>{isTa ? 'நிராகரி' : 'Reject'}</span>
                    </button>
                  </div>
                </div>
              </div>
            ))
          )
        ) : complaints.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-8 text-center text-sm text-slate-600">
            {isTa ? 'தற்போது புகார்கள் எதுவும் இல்லை.' : 'No complaints filed yet.'}
          </div>
        ) : (
          complaints.map((c) => (
            <div
              key={c.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
            >
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-base font-bold text-slate-900">
                      {c.reported_name || 'Buyer'}
                    </span>
                    {c.reported_code && (
                      <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-xs font-bold text-slate-800">
                        {c.reported_code}
                      </span>
                    )}
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-semibold uppercase ${
                        COMPLAINT_STATUS_STYLE[c.status] || 'bg-slate-100 text-slate-700'
                      }`}
                    >
                      {c.status}
                    </span>
                  </div>
                  <div className="mt-1 text-xs font-semibold text-slate-700">
                    Reason: {c.reason}
                  </div>
                  <p className="mt-1 text-sm text-slate-700">{c.details}</p>
                  {c.evidence_url && (
                    <a
                      href={c.evidence_url}
                      target="_blank"
                      rel="noreferrer"
                      className="mt-2 inline-block text-xs font-semibold text-emerald-700 underline"
                    >
                      View Attached Proof
                    </a>
                  )}
                  {c.admin_notes && (
                    <p className="mt-2 rounded-lg bg-emerald-50 px-3 py-1.5 text-xs text-emerald-900">
                      Admin Note: {c.admin_notes}
                    </p>
                  )}

                  <input
                    type="text"
                    value={adminNotes[c.id] ?? ''}
                    onChange={(e) =>
                      setAdminNotes((prev) => ({ ...prev, [c.id]: e.target.value }))
                    }
                    placeholder={
                      isTa ? 'நிர்வாகி குறிப்பு (விருப்பம்)...' : 'Add resolution note (optional)...'
                    }
                    className="mt-3 w-full max-w-md rounded-xl border border-slate-300 px-3 py-1.5 text-xs"
                  />
                </div>

                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => handleComplaintStatus(c.id, 'reviewing')}
                    className="rounded-lg bg-blue-50 px-3 py-1.5 text-xs font-semibold text-blue-800 hover:bg-blue-100"
                  >
                    {isTa ? 'ஆய்வில்' : 'Reviewing'}
                  </button>
                  <button
                    type="button"
                    onClick={() => handleComplaintStatus(c.id, 'resolved')}
                    className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
                  >
                    <Check className="h-3.5 w-3.5" />
                    <span>{isTa ? 'தீர்வு' : 'Resolve'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleComplaintStatus(c.id, 'dismissed')}
                    className="rounded-lg bg-slate-100 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-200"
                  >
                    {isTa ? 'நிராகரி' : 'Dismiss'}
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>
    </main>
  );
}

