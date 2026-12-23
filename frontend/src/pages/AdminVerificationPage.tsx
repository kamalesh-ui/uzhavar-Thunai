import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, Check, Flag, X } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';

interface QueueItem {
  id: string;
  crop_name: string;
  quantity_kg: number;
  selling_price_per_kg: number;
  sale_date: string;
  buyer_name: string | null;
  district: string;
  evidence_url: string | null;
  status: string;
  ai_notes: string | null;
  farmer?: { full_name?: string; phone?: string; district?: string };
}

export function AdminVerificationPage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [items, setItems] = useState<QueueItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadQueue = async () => {
    setLoading(true);
    setError(null);
    try {
      const data = await apiRequest<{ submissions: QueueItem[] }>(
        '/api/verification/admin/queue'
      );
      setItems(data.submissions);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load review queue.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadQueue();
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
      await loadQueue();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update status.');
    }
  };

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
        {isTa ? 'நிர்வாகி சரிபார்ப்பு வரிசை' : 'Admin Verification Queue'}
      </h1>
      <p className="mt-1 text-sm text-slate-600">
        {isTa
          ? 'நிலுவையில் உள்ள மற்றும் சந்தேகத்திற்குரிய விற்பனை விலை பதிவுகளை ஆய்வு செய்யவும்.'
          : 'Review pending and flagged farmer selling price submissions.'}
      </p>

      {error && (
        <div className="mt-4 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="mt-6 space-y-4">
        {loading ? (
          <p className="text-sm text-slate-600">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</p>
        ) : items.length === 0 ? (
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
                    {item.sale_date} {item.buyer_name ? `• Buyer: ${item.buyer_name}` : ''}
                  </div>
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
                      View Supporting Receipt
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
        )}
      </div>
    </main>
  );
}
