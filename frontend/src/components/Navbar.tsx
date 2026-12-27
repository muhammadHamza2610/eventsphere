import React, { useEffect, useState } from 'react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import {
  Sparkles,
  Sun,
  Moon,
  Menu,
  X,
  Bell,
  LogOut,
  LayoutDashboard,
  QrCode,
  Heart,
  ChevronDown,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import { useAuth, getDashboardPathForRole } from '../context/AuthContext';
import { api } from '../services/api';
import { NotificationItem } from '../types';

export function Navbar() {
  const { theme, toggleTheme } = useTheme();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);

  useEffect(() => {
    if (!user) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }
    api.get('/notifications')
      .then(({ data }) => {
        setNotifications(data.data.notifications || []);
        setUnreadCount(data.data.unread_count || 0);
      })
      .catch(() => {});
  }, [user]);

  const markAllRead = async () => {
    try {
      await api.patch('/notifications/read-all');
      setNotifications((prev) => prev.map((n) => ({ ...n, is_read: 1 })));
      setUnreadCount(0);
    } catch {
      // ignore
    }
  };

  const handleLogout = async () => {
    setMenuOpen(false);
    await logout();
    navigate('/');
  };

  const navLinkClass = ({ isActive }: { isActive: boolean }) =>
    `text-sm font-medium transition-colors ${isActive ? 'text-indigo-700 dark:text-indigo-400' : 'text-slate-600 hover:text-slate-900 dark:text-slate-300 dark:hover:text-white'}`;

  return (
    <header className="glass-nav sticky top-0 z-40 border-b border-slate-200/70 dark:border-slate-800/80">
      <div className="mx-auto flex h-16 max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8">
        {/* Brand */}
        <Link to="/" className="flex items-center gap-2.5">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-indigo-700 via-blue-600 to-cyan-500 text-white shadow-sm">
            <Sparkles className="h-5 w-5" />
          </div>
          <div className="leading-none">
            <span className="font-display text-lg font-extrabold tracking-tight text-slate-900 dark:text-white">
              Event<span className="text-indigo-700 dark:text-indigo-400">Sphere</span>
            </span>
          </div>
        </Link>

        {/* Desktop links */}
        <nav className="hidden items-center gap-7 md:flex">
          <NavLink to="/" end className={navLinkClass}>Home</NavLink>
          <NavLink to="/events" className={navLinkClass}>Explore Events</NavLink>
          <NavLink to="/about" className={navLinkClass}>About</NavLink>
          <NavLink to="/contact" className={navLinkClass}>Contact</NavLink>
          {user && ['staff', 'organizer', 'super_admin'].includes(user.role) && (
            <NavLink to="/scanner" className={navLinkClass}>
              <span className="inline-flex items-center gap-1"><QrCode className="h-3.5 w-3.5" /> Scanner</span>
            </NavLink>
          )}
        </nav>

        {/* Actions */}
        <div className="flex items-center gap-2">
          <button
            onClick={toggleTheme}
            aria-label="Toggle theme"
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
          >
            {theme === 'dark' ? <Sun className="h-4 w-4 text-amber-400" /> : <Moon className="h-4 w-4" />}
          </button>

          {user ? (
            <>
              {/* Notifications */}
              <div className="relative">
                <button
                  onClick={() => { setNotifOpen((v) => !v); setMenuOpen(false); }}
                  aria-label="Notifications"
                  className="relative flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-[16px] items-center justify-center rounded-full bg-red-600 px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>
                {notifOpen && (
                  <div className="absolute right-0 mt-2 w-80 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 dark:border-slate-800">
                      <span className="text-sm font-bold text-slate-900 dark:text-white">Notifications</span>
                      {unreadCount > 0 && (
                        <button onClick={markAllRead} className="text-xs font-semibold text-indigo-600 hover:underline dark:text-indigo-400">
                          Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-72 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800">
                      {notifications.length === 0 ? (
                        <p className="p-4 text-center text-xs text-slate-500">No notifications yet.</p>
                      ) : (
                        notifications.slice(0, 8).map((n) => (
                          <div
                            key={n.id}
                            onClick={() => {
                              setNotifOpen(false);
                              if (!n.is_read) api.patch(`/notifications/${n.id}/read`).catch(() => {});
                              if (n.link) navigate(n.link);
                            }}
                            className={`cursor-pointer px-4 py-3 text-xs transition hover:bg-slate-50 dark:hover:bg-slate-800 ${!n.is_read ? 'bg-indigo-50/50 dark:bg-indigo-500/10' : ''}`}
                          >
                            <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                            <p className="mt-0.5 text-slate-500 dark:text-slate-400">{n.message}</p>
                          </div>
                        ))
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* User menu */}
              <div className="relative hidden sm:block">
                <button
                  onClick={() => { setMenuOpen((v) => !v); setNotifOpen(false); }}
                  className="flex items-center gap-2 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 text-sm font-semibold text-slate-800 transition hover:border-indigo-300 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-100"
                >
                  <div className="flex h-6 w-6 items-center justify-center rounded-lg bg-indigo-700 text-xs font-bold text-white">
                    {user.full_name.charAt(0).toUpperCase()}
                  </div>
                  <span className="max-w-[110px] truncate">{user.full_name.split(' ')[0]}</span>
                  <ChevronDown className="h-3.5 w-3.5 text-slate-400" />
                </button>
                {menuOpen && (
                  <div className="absolute right-0 mt-2 w-56 overflow-hidden rounded-2xl border border-slate-200 bg-white p-1.5 shadow-xl dark:border-slate-700 dark:bg-slate-900">
                    <div className="border-b border-slate-100 px-3 py-2 dark:border-slate-800">
                      <p className="truncate text-sm font-bold text-slate-900 dark:text-white">{user.full_name}</p>
                      <p className="truncate text-xs text-slate-500">{user.role.replace('_', ' ').toUpperCase()}</p>
                    </div>
                    <Link
                      to={getDashboardPathForRole(user.role)}
                      onClick={() => setMenuOpen(false)}
                      className="mt-1 flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <LayoutDashboard className="h-4 w-4 text-indigo-600" /> Dashboard
                    </Link>
                    <Link
                      to="/dashboard?tab=wishlist"
                      onClick={() => setMenuOpen(false)}
                      className="flex items-center gap-2.5 rounded-xl px-3 py-2 text-sm text-slate-700 hover:bg-slate-100 dark:text-slate-200 dark:hover:bg-slate-800"
                    >
                      <Heart className="h-4 w-4 text-rose-500" /> Saved Events
                    </Link>
                    <button
                      onClick={handleLogout}
                      className="mt-1 flex w-full items-center gap-2.5 rounded-xl px-3 py-2 text-left text-sm font-medium text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-500/10"
                    >
                      <LogOut className="h-4 w-4" /> Sign Out
                    </button>
                  </div>
                )}
              </div>
            </>
          ) : (
            <div className="hidden items-center gap-2 sm:flex">
              <Link to="/login" className="btn-ghost">Sign In</Link>
              <Link to="/register" className="btn-primary py-2">Get Started</Link>
            </div>
          )}

          {/* Mobile toggle */}
          <button
            onClick={() => setMobileOpen((v) => !v)}
            className="flex h-9 w-9 items-center justify-center rounded-xl border border-slate-200 text-slate-600 md:hidden dark:border-slate-700 dark:text-slate-300"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile menu */}
      {mobileOpen && (
        <div className="border-t border-slate-200 bg-white px-4 pb-5 pt-3 md:hidden dark:border-slate-800 dark:bg-slate-900">
          <div className="flex flex-col gap-1.5">
            <Link to="/" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800">Home</Link>
            <Link to="/events" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800">Explore Events</Link>
            <Link to="/about" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800">About</Link>
            <Link to="/contact" onClick={() => setMobileOpen(false)} className="rounded-xl px-3 py-2.5 text-sm font-medium hover:bg-slate-100 dark:hover:bg-slate-800">Contact</Link>
            {user ? (
              <>
                <Link to={getDashboardPathForRole(user.role)} onClick={() => setMobileOpen(false)} className="btn-primary mt-2">My Dashboard</Link>
                {['staff', 'organizer', 'super_admin'].includes(user.role) && (
                  <Link to="/scanner" onClick={() => setMobileOpen(false)} className="btn-secondary mt-1">QR Scanner</Link>
                )}
                <button onClick={() => { setMobileOpen(false); handleLogout(); }} className="mt-1 rounded-xl px-3 py-2.5 text-left text-sm font-semibold text-red-600">Sign Out</button>
              </>
            ) : (
              <div className="mt-3 grid grid-cols-2 gap-2">
                <Link to="/login" onClick={() => setMobileOpen(false)} className="btn-secondary">Sign In</Link>
                <Link to="/register" onClick={() => setMobileOpen(false)} className="btn-primary">Register</Link>
              </div>
            )}
          </div>
        </div>
      )}
    </header>
  );
}
