import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { ArrowLeft, CheckCircle2, ShieldOff, Users } from 'lucide-react';
import { apiRequest } from '../lib/api';
import { useLanguage } from '../contexts/LanguageContext';

interface OverviewStats {
  total_users: number;
  active_buyer_listings: number;
  total_equipment_listings: number;
  total_rental_requests: number;
  pending_price_reviews: number;
}

interface AdminUser {
  id: string;
  user_code?: string;
  full_name: string;
  role: string;
  phone: string | null;
  district: string | null;
  is_verified: boolean;
  is_blocked?: boolean;
  complaint_count?: number;
  completed_deals?: number;
}

interface AdminBuyerListing {
  id: string;
  crop_name: string;
  quantity_kg: number;
  offered_price_per_kg: number;
  district: string;
  status: 'active' | 'expired' | 'closed';
  profiles?: { full_name?: string };
}

interface AdminEquipmentListing {
  id: string;
  title: string;
  equipment_type: string;
  district: string;
  is_available: boolean;
  profiles?: { full_name?: string };
}

export function AdminManagePage() {
  const { language } = useLanguage();
  const isTa = language === 'ta';

  const [stats, setStats] = useState<OverviewStats | null>(null);
  const [users, setUsers] = useState<AdminUser[]>([]);
  const [buyerListings, setBuyerListings] = useState<AdminBuyerListing[]>([]);
  const [equipmentListings, setEquipmentListings] = useState<AdminEquipmentListing[]>([]);
  const [tab, setTab] = useState<'users' | 'buyers' | 'equipment'>('users');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadAll = async () => {
    setLoading(true);
    setError(null);
    const errors: string[] = [];
    try {
      const [ovRes, usRes, lsRes] = await Promise.allSettled([
        apiRequest<OverviewStats>('/api/admin/overview'),
        apiRequest<{ users: AdminUser[] }>('/api/admin/users'),
        apiRequest<{
          buyer_listings: AdminBuyerListing[];
          equipment_listings: AdminEquipmentListing[];
        }>('/api/admin/listings'),
      ]);
      if (ovRes.status === 'fulfilled') setStats(ovRes.value);
      else errors.push(ovRes.reason instanceof Error ? ovRes.reason.message : 'Overview failed');

      if (usRes.status === 'fulfilled') setUsers(usRes.value.users || []);
      else errors.push(usRes.reason instanceof Error ? usRes.reason.message : 'Users failed');

      if (lsRes.status === 'fulfilled') {
        setBuyerListings(lsRes.value.buyer_listings || []);
        setEquipmentListings(lsRes.value.equipment_listings || []);
      } else {
        errors.push(lsRes.reason instanceof Error ? lsRes.reason.message : 'Listings failed');
      }

      if (errors.length > 0) setError(errors.join(' | '));
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadAll();
  }, []);

  const toggleUserVerify = async (user: AdminUser) => {
    try {
      await apiRequest(`/api/admin/users/${user.id}/verify`, {
        method: 'PATCH',
        body: JSON.stringify({ is_verified: !user.is_verified }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const toggleUserBlock = async (user: AdminUser) => {
    try {
      await apiRequest(`/api/admin/users/${user.id}/block`, {
        method: 'PATCH',
        body: JSON.stringify({ is_blocked: !user.is_blocked }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update block status.');
    }
  };

  const setBuyerStatus = async (id: string, status: 'active' | 'closed') => {
    try {
      await apiRequest(`/api/admin/buyer-listings/${id}/status`, {
        method: 'PATCH',
        body: JSON.stringify({ status }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  const toggleEquipment = async (eq: AdminEquipmentListing) => {
    try {
      await apiRequest(`/api/admin/equipment-listings/${eq.id}/availability`, {
        method: 'PATCH',
        body: JSON.stringify({ is_available: !eq.is_available }),
      });
      await loadAll();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    }
  };

  return (
    <main className="mx-auto max-w-6xl px-4 py-6">
      <div className="mb-5 flex items-center gap-3">
        <Link
          to="/"
          className="inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
        >
          <ArrowLeft className="h-5 w-5" />
        </Link>
        <div>
          <h1 className="text-xl font-bold text-slate-900">
            {isTa ? 'பயனர்கள் & பதிவுகள் நிர்வாகம்' : 'Users & Listings Management'}
          </h1>
          <p className="text-sm text-slate-600">
            {isTa ? 'தள செயல்பாடு மற்றும் சரிபார்ப்பு நிலைகள்' : 'Platform activity and moderation'}
          </p>
        </div>
      </div>

      {error && (
        <div className="mb-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>
      )}

      {stats && (
        <div className="mb-6 grid grid-cols-2 gap-3 sm:grid-cols-5">
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs text-slate-500">{isTa ? 'பயனர்கள்' : 'Users'}</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">{stats.total_users}</div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs text-slate-500">{isTa ? 'வியாபாரி பதிவுகள்' : 'Active Buyers'}</div>
            <div className="mt-1 text-2xl font-bold text-emerald-700">
              {stats.active_buyer_listings}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs text-slate-500">{isTa ? 'உபகரணங்கள்' : 'Equipment'}</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {stats.total_equipment_listings}
            </div>
          </div>
          <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
            <div className="text-xs text-slate-500">{isTa ? 'வாடகை கோரிக்கை' : 'Rentals'}</div>
            <div className="mt-1 text-2xl font-bold text-slate-900">
              {stats.total_rental_requests}
            </div>
          </div>
          <div className="rounded-2xl border border-amber-200 bg-amber-50 p-4 shadow-sm">
            <div className="text-xs text-amber-800">{isTa ? 'நிலுவை ஆய்வு' : 'Pending Reviews'}</div>
            <div className="mt-1 text-2xl font-bold text-amber-900">
              {stats.pending_price_reviews}
            </div>
          </div>
        </div>
      )}

      <div className="mb-4 flex gap-2">
        <button
          onClick={() => setTab('users')}
          className={`rounded-xl px-4 py-2 text-sm font-medium ${
            tab === 'users'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          <Users className="mr-1.5 inline h-4 w-4" />
          {isTa ? 'பயனர்கள்' : 'Users'} ({users.length})
        </button>
        <button
          onClick={() => setTab('buyers')}
          className={`rounded-xl px-4 py-2 text-sm font-medium ${
            tab === 'buyers'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          {isTa ? 'வியாபாரி பதிவுகள்' : 'Buyer Listings'} ({buyerListings.length})
        </button>
        <button
          onClick={() => setTab('equipment')}
          className={`rounded-xl px-4 py-2 text-sm font-medium ${
            tab === 'equipment'
              ? 'bg-slate-900 text-white'
              : 'border border-slate-200 bg-white text-slate-700'
          }`}
        >
          {isTa ? 'உபகரணங்கள்' : 'Equipment'} ({equipmentListings.length})
        </button>
      </div>

      {loading ? (
        <div className="py-12 text-center text-slate-500">{isTa ? 'ஏற்றுகிறது...' : 'Loading...'}</div>
      ) : tab === 'users' ? (
        <div className="space-y-3">
          {users.map((u) => (
            <div
              key={u.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-slate-900">{u.full_name}</span>
                  {u.user_code && (
                    <span className="rounded bg-slate-100 px-2 py-0.5 font-mono text-[11px] font-semibold text-slate-700">
                      {u.user_code}
                    </span>
                  )}
                  {u.is_blocked && (
                    <span className="rounded-full bg-red-600 px-2 py-0.5 text-[11px] font-semibold text-white">
                      {isTa ? 'தடுக்கப்பட்டது' : 'Blocked'}
                    </span>
                  )}
                  {(u.complaint_count ?? 0) > 0 && (
                    <span className="rounded-full bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-700">
                      {u.complaint_count} {isTa ? 'புகார்' : u.complaint_count === 1 ? 'complaint' : 'complaints'}
                    </span>
                  )}
                  {(u.completed_deals ?? 0) > 0 && (
                    <span className="rounded-full bg-blue-50 px-2 py-0.5 text-[11px] font-medium text-blue-800">
                      {u.completed_deals} {isTa ? 'ஒப்பந்தம்' : u.completed_deals === 1 ? 'deal' : 'deals'}
                    </span>
                  )}
                </div>
                <div className="text-xs text-slate-600">
                  {u.role} · {u.district || '-'} · {u.phone || '-'}
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  onClick={() => toggleUserVerify(u)}
                  className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium ${
                    u.is_verified
                      ? 'bg-emerald-50 text-emerald-800 hover:bg-emerald-100'
                      : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {u.is_verified ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      {isTa ? 'சரிபார்க்கப்பட்டது' : 'Verified'}
                    </>
                  ) : (
                    <>
                      <ShieldOff className="h-4 w-4" />
                      {isTa ? 'சரிபார்க்கவும்' : 'Mark Verified'}
                    </>
                  )}
                </button>
                {u.role !== 'admin' && (
                  <button
                    onClick={() => toggleUserBlock(u)}
                    className={`rounded-xl px-3 py-2 text-xs font-semibold ${
                      u.is_blocked
                        ? 'bg-slate-900 text-white hover:bg-slate-800'
                        : 'bg-red-50 text-red-700 hover:bg-red-100'
                    }`}
                  >
                    {u.is_blocked
                      ? isTa ? 'தடை நீக்கு' : 'Unblock'
                      : isTa ? 'தடை செய்' : 'Block'}
                  </button>
                )}
              </div>
            </div>
          ))}
        </div>
      ) : tab === 'buyers' ? (
        <div className="space-y-3">
          {buyerListings.map((b) => (
            <div
              key={b.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="font-semibold text-slate-900">
                  {b.crop_name} — ₹{b.offered_price_per_kg}/kg ({b.quantity_kg} kg)
                </div>
                <div className="text-xs text-slate-600">
                  {b.profiles?.full_name || 'Buyer'} · {b.district} · {b.status}
                </div>
              </div>
              <button
                onClick={() => setBuyerStatus(b.id, b.status === 'active' ? 'closed' : 'active')}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {b.status === 'active'
                  ? isTa
                    ? 'மூடு'
                    : 'Close'
                  : isTa
                  ? 'செயல்படுத்து'
                  : 'Reopen'}
              </button>
            </div>
          ))}
        </div>
      ) : (
        <div className="space-y-3">
          {equipmentListings.map((e) => (
            <div
              key={e.id}
              className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm"
            >
              <div>
                <div className="font-semibold text-slate-900">
                  {e.title} ({e.equipment_type})
                </div>
                <div className="text-xs text-slate-600">
                  {e.profiles?.full_name || 'Owner'} · {e.district} ·{' '}
                  {e.is_available ? 'available' : 'hidden'}
                </div>
              </div>
              <button
                onClick={() => toggleEquipment(e)}
                className="rounded-xl border border-slate-200 px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
              >
                {e.is_available
                  ? isTa
                    ? 'மறை'
                    : 'Hide'
                  : isTa
                  ? 'காட்டு'
                  : 'Make Available'}
              </button>
            </div>
          ))}
        </div>
      )}
    </main>
  );
}
