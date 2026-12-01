import React, { useState } from 'react';
import {
  Bell,
  CheckCheck,
  FileBarChart2,
  LayoutDashboard,
  LogOut,
  Menu,
  Settings,
  User,
  X,
} from 'lucide-react';
import { Link, NavLink, useNavigate } from 'react-router-dom';
import { useApp } from '../../context/AppContext';
import { cn } from '../../utils/cn';
import { Logo } from '../ui/Logo';

interface NavItem {
  label: string;
  to: string;
  icon: React.ComponentType<{ className?: string }>;
  badge?: string | number;
}

export function DashboardLayout({
  title,
  subtitle,
  actions,
  children,
}: {
  role?: 'candidate';
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const {
    user,
    candidateProfile,
    notifications,
    reports,
    markNotificationRead,
    markAllNotificationsRead,
    logout,
  } = useApp();
  const navigate = useNavigate();
  const [sidebarOpen, setSidebarOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);

  const navItems: NavItem[] = [
    { label: 'Studio', to: '/candidate', icon: LayoutDashboard },
    {
      label: 'Reports & Sessions',
      to: '/candidate/reports',
      icon: FileBarChart2,
      badge: reports.length || undefined,
    },
    { label: 'Profile & History', to: '/candidate/profile', icon: User },
    { label: 'Settings', to: '/candidate/settings', icon: Settings },
  ];

  const unreadCount = notifications.filter((n) => !n.read).length;
  const displayName = user?.name || candidateProfile.name;
  const displayMeta = candidateProfile.title;
  const initials = candidateProfile.avatarInitials;

  const handleLogout = () => {
    logout();
    navigate('/login');
  };

  const SidebarContent = (
    <div className="flex h-full flex-col justify-between p-4">
      <div className="space-y-6">
        <div className="flex items-center justify-between px-2">
          <Logo to="/candidate" />
          <button
            type="button"
            onClick={() => setSidebarOpen(false)}
            aria-label="Close sidebar"
            className="rounded-lg p-1.5 text-[#94A3B8] hover:bg-white/10 hover:text-white lg:hidden cursor-pointer"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <nav aria-label="Candidate navigation" className="space-y-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            return (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.to === '/candidate'}
                onClick={() => setSidebarOpen(false)}
                className={({ isActive }) =>
                  cn(
                    'flex items-center justify-between rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all',
                    isActive
                      ? 'bg-gradient-to-r from-[#8B5CF6]/25 to-[#3B82F6]/20 text-[#F8FAFC] border border-[#8B5CF6]/40 shadow-sm shadow-purple-500/15'
                      : 'text-[#94A3B8] hover:bg-white/5 hover:text-[#F8FAFC] border border-transparent'
                  )
                }
              >
                <span className="flex items-center gap-3 min-w-0">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && (
                  <span className="ml-2 rounded-full bg-[#8B5CF6]/25 px-2 py-0.5 text-[11px] font-semibold text-[#C4B5FD]">
                    {item.badge}
                  </span>
                )}
              </NavLink>
            );
          })}
        </nav>
      </div>

      <div className="space-y-3 border-t border-white/10 pt-4">
        <div className="flex items-center gap-3 rounded-xl bg-white/[0.03] p-2.5">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-[#8B5CF6] to-[#3B82F6] text-xs font-bold text-white">
            {initials}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-[#F8FAFC]">{displayName}</p>
            <p className="truncate text-xs text-[#94A3B8]">{displayMeta}</p>
          </div>
        </div>
        <button
          type="button"
          onClick={handleLogout}
          className="flex w-full items-center gap-2.5 rounded-xl px-3.5 py-2 text-sm font-medium text-[#94A3B8] transition-colors hover:bg-[#EF4444]/10 hover:text-[#FCA5A5] cursor-pointer"
        >
          <LogOut className="h-4 w-4" />
          Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="flex min-h-dvh bg-[#080D1A] text-[#F8FAFC]">
      <aside className="no-print hidden w-72 shrink-0 border-r border-white/10 bg-[#10182B]/85 backdrop-blur-xl lg:block">
        <div className="sticky top-0 h-dvh overflow-y-auto [overscroll-behavior:contain]">
          {SidebarContent}
        </div>
      </aside>

      {sidebarOpen && (
        <div className="no-print fixed inset-0 z-50 flex lg:hidden">
          <div
            className="fixed inset-0 bg-black/65 backdrop-blur-sm"
            onClick={() => setSidebarOpen(false)}
          />
          <aside className="relative z-10 h-dvh w-72 overflow-y-auto border-r border-white/10 bg-[#10182B]">
            {SidebarContent}
          </aside>
        </div>
      )}

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="no-print sticky top-0 z-30 border-b border-white/10 bg-[#080D1A]/85 px-4 py-3.5 backdrop-blur-xl sm:px-6 lg:px-8">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-3 min-w-0">
              <button
                type="button"
                onClick={() => setSidebarOpen(true)}
                aria-label="Open navigation menu"
                className="rounded-xl border border-white/10 p-2 text-[#94A3B8] hover:text-white lg:hidden cursor-pointer"
              >
                <Menu className="h-5 w-5" />
              </button>
              <div className="min-w-0">
                <h1 className="truncate font-[family-name:var(--font-display)] text-xl font-bold text-[#F8FAFC]">
                  {title}
                </h1>
                {subtitle && <p className="truncate text-xs text-[#94A3B8] sm:text-sm">{subtitle}</p>}
              </div>
            </div>

            <div className="flex items-center gap-2.5">
              {actions}

              <div className="relative">
                <button
                  type="button"
                  onClick={() => setNotifOpen((v) => !v)}
                  aria-label="Toggle notifications"
                  className="relative rounded-xl border border-white/10 bg-[#141F36]/80 p-2.5 text-[#94A3B8] transition-colors hover:border-[#8B5CF6]/50 hover:text-white cursor-pointer"
                >
                  <Bell className="h-4 w-4" />
                  {unreadCount > 0 && (
                    <span className="absolute -right-1 -top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#8B5CF6] px-1 text-[10px] font-bold text-white">
                      {unreadCount}
                    </span>
                  )}
                </button>

                {notifOpen && (
                  <>
                    <div className="fixed inset-0 z-30" onClick={() => setNotifOpen(false)} />
                    <div className="glass-card glow-border absolute right-0 z-40 mt-2 w-80 overflow-hidden rounded-2xl shadow-2xl sm:w-96">
                      <div className="flex items-center justify-between border-b border-white/10 px-4 py-3">
                        <span className="text-sm font-semibold text-[#F8FAFC]">
                          Notifications ({unreadCount} unread)
                        </span>
                        <button
                          type="button"
                          onClick={markAllNotificationsRead}
                          className="inline-flex items-center gap-1 text-xs font-medium text-[#22D3EE] hover:underline cursor-pointer"
                        >
                          <CheckCheck className="h-3.5 w-3.5" />
                          Mark all read
                        </button>
                      </div>
                      <div className="max-h-80 divide-y divide-white/5 overflow-y-auto">
                        {notifications.length === 0 ? (
                          <p className="p-6 text-center text-sm text-[#94A3B8]">
                            No notifications yet. Complete a mock interview to generate your report!
                          </p>
                        ) : (
                          notifications.map((n) => (
                            <div
                              key={n.id}
                              onClick={() => {
                                markNotificationRead(n.id);
                                setNotifOpen(false);
                                if (n.link) navigate(n.link);
                              }}
                              className={cn(
                                'cursor-pointer px-4 py-3 transition-colors hover:bg-white/5',
                                !n.read && 'bg-[#8B5CF6]/8'
                              )}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <p className="text-xs font-semibold text-[#F8FAFC]">{n.title}</p>
                                <span className="shrink-0 text-[10px] text-[#94A3B8]">{n.timestamp}</span>
                              </div>
                              <p className="mt-1 text-xs text-[#94A3B8]">{n.message}</p>
                            </div>
                          ))
                        )}
                      </div>
                      <div className="border-t border-white/10 px-4 py-2 text-center">
                        <Link
                          to="/candidate/settings"
                          onClick={() => setNotifOpen(false)}
                          className="text-xs text-[#94A3B8] hover:text-[#F8FAFC]"
                        >
                          Notification preferences →
                        </Link>
                      </div>
                    </div>
                  </>
                )}
              </div>
            </div>
          </div>
        </header>

        <main className="mx-auto w-full max-w-7xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>
      </div>
    </div>
  );
}
