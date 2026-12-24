import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bell, CheckCheck, Globe, LogOut, Sprout, User } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { roleLabels } from '../i18n/translations';
import { apiRequest } from '../lib/api';

interface NotificationItem {
  id: string;
  title: string;
  body: string;
  is_read: boolean;
  created_at: string;
}

export function Navbar() {
  const { user, profile, signOut } = useAuth();
  const { language, toggleLanguage, t } = useLanguage();
  const isTa = language === 'ta';

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState<NotificationItem[]>([]);
  const [unread, setUnread] = useState(0);

  const loadNotifications = async () => {
    if (!user) return;
    try {
      const data = await apiRequest<{
        notifications: NotificationItem[];
        unread_count: number;
      }>('/api/notifications');
      setItems(data.notifications);
      setUnread(data.unread_count);
    } catch {
      // keep silent if backend offline or table not yet created
    }
  };

  useEffect(() => {
    if (user) {
      loadNotifications();
      const timer = window.setInterval(loadNotifications, 60000);
      return () => window.clearInterval(timer);
    } else {
      setItems([]);
      setUnread(0);
      setOpen(false);
    }
  }, [user?.id]);

  const handleMarkRead = async (id: string) => {
    try {
      await apiRequest(`/api/notifications/${id}/read`, { method: 'PATCH' });
      setItems((prev) => prev.map((n) => (n.id === id ? { ...n, is_read: true } : n)));
      setUnread((prev) => Math.max(0, prev - 1));
    } catch {
      // ignore
    }
  };

  const handleMarkAllRead = async () => {
    try {
      await apiRequest('/api/notifications/read-all', { method: 'PATCH' });
      setItems((prev) => prev.map((n) => ({ ...n, is_read: true })));
      setUnread(0);
    } catch {
      // ignore
    }
  };

  return (
    <header className="sticky top-0 z-30 border-b border-emerald-100 bg-white/95 backdrop-blur">
      <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
        <Link to="/" className="flex items-center gap-2 text-emerald-800">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-700 text-white">
            <Sprout className="h-5 w-5" />
          </div>
          <div className="leading-tight">
            <div className="text-base font-bold">{t.appName}</div>
            {profile && (
              <div className="text-xs font-medium text-emerald-700">
                {roleLabels[language][profile.role]}
              </div>
            )}
          </div>
        </Link>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleLanguage}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 bg-slate-50 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-100"
            aria-label="Toggle language"
          >
            <Globe className="h-4 w-4 text-emerald-700" />
            <span>{language === 'ta' ? 'EN' : 'தமிழ்'}</span>
          </button>

          {user && (
            <>
              <div className="relative">
                <button
                  type="button"
                  onClick={() => {
                    const next = !open;
                    setOpen(next);
                    if (next) loadNotifications();
                  }}
                  className="relative flex items-center justify-center rounded-lg border border-slate-200 px-2.5 py-1.5 text-slate-700 hover:bg-slate-50"
                  aria-label="Notifications"
                >
                  <Bell className="h-4 w-4" />
                  {unread > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                      {unread > 9 ? '9+' : unread}
                    </span>
                  )}
                </button>

                {open && (
                  <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-lg">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2.5">
                      <span className="text-xs font-bold text-slate-900">
                        {isTa ? 'அறிவிப்புகள்' : 'Notifications'}
                      </span>
                      {unread > 0 && (
                        <button
                          type="button"
                          onClick={handleMarkAllRead}
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-emerald-700 hover:text-emerald-900"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          <span>{isTa ? 'அனைத்தையும் படி' : 'Mark all read'}</span>
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100">
                      {items.length === 0 ? (
                        <div className="px-4 py-6 text-center text-xs text-slate-500">
                          {isTa ? 'அறிவிப்புகள் இல்லை.' : 'No notifications yet.'}
                        </div>
                      ) : (
                        items.map((n) => (
                          <button
                            key={n.id}
                            type="button"
                            onClick={() => !n.is_read && handleMarkRead(n.id)}
                            className={`block w-full px-4 py-2.5 text-left transition hover:bg-slate-50 ${
                              n.is_read ? 'opacity-70' : 'bg-emerald-50/40'
                            }`}
                          >
                            <div className="text-xs font-bold text-slate-900">{n.title}</div>
                            <div className="mt-0.5 text-xs text-slate-600">{n.body}</div>
                          </button>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              <Link
                to="/profile"
                className="flex items-center gap-1.5 rounded-lg border border-slate-200 px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50"
              >
                <User className="h-4 w-4" />
                <span className="hidden sm:inline">{t.profile}</span>
              </Link>
              <button
                type="button"
                onClick={signOut}
                className="flex items-center gap-1.5 rounded-lg bg-red-50 px-3 py-1.5 text-sm font-medium text-red-700 hover:bg-red-100"
              >
                <LogOut className="h-4 w-4" />
                <span className="hidden sm:inline">{t.logout}</span>
              </button>
            </>
          )}
        </div>
      </div>
    </header>
  );
}
