'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import {
  Bell,
  Clock,
  Download,
  FileText,
  FolderOpen,
  LayoutDashboard,
  LogOut,
  Menu,
  Mic,
  Moon,
  Search,
  Settings,
  Shield,
  Sparkles,
  Sun,
  Tag,
  X,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { useTranslation } from '@/lib/i18n';
import { usePwaInstall } from '@/hooks/use-pwa-install';
import { apiRequest } from '@/services/api';
import { useAuthStore } from '@/store/auth-store';
import { Button } from '@/components/ui/button';
import { LanguageSwitcher } from '@/components/ui/language-switcher';

const NAV_ITEMS = [
  { href: '/dashboard', labelKey: 'dashboard', icon: LayoutDashboard, testId: 'nav-dashboard' },
  { href: '/notes', labelKey: 'myNotes', icon: FileText, testId: 'nav-notes' },
  { href: '/recorder', labelKey: 'voiceRecorder', icon: Mic, testId: 'nav-recorder' },
  { href: '/search', labelKey: 'aiSearch', icon: Search, testId: 'nav-search' },
  { href: '/folders', labelKey: 'folders', icon: FolderOpen, testId: 'nav-folders' },
  { href: '/tags', labelKey: 'tags', icon: Tag, testId: 'nav-tags' },
  { href: '/reminders', labelKey: 'reminders', icon: Clock, testId: 'nav-reminders' },
  { href: '/notifications', labelKey: 'notifications', icon: Bell, testId: 'nav-notifications' },
  { href: '/settings', labelKey: 'settings', icon: Settings, testId: 'nav-settings' },
];

export function AppShell({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);
  const { user, theme, toggleTheme, clearAuth, accessToken } = useAuthStore();
  const { t } = useTranslation();
  const { canInstall, installApp } = usePwaInstall();

  const { data: notifData } = useQuery({
    queryKey: ['notifications'],
    queryFn: () => apiRequest<{ unreadCount: number }>('/notifications'),
    enabled: Boolean(accessToken),
  });

  const handleLogout = async () => {
    try {
      await apiRequest('/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    clearAuth();
    router.push('/login');
  };

  const unreadCount = notifData?.unreadCount || 0;

  return (
    <div className="min-h-screen bg-background flex flex-col lg:flex-row">
      <a
        href="#main-content"
        className="sr-only focus:not-sr-only focus:absolute focus:z-50 focus:p-3 focus:bg-primary focus:text-white"
      >
        Skip to content
      </a>

      {/* Mobile Top Bar */}
      <header className="lg:hidden flex items-center justify-between px-4 h-14 border-b bg-card sticky top-0 z-40">
        <div className="flex items-center gap-2 font-bold text-lg">
          <Sparkles className="h-5 w-5 text-primary" />
          <span>{t('appName')}</span>
        </div>
        <div className="flex items-center gap-2">
          <LanguageSwitcher compact />
          <Button
            variant="ghost"
            size="icon"
            aria-label="Toggle color theme"
            data-testid="theme-toggle-mobile"
            onClick={toggleTheme}
          >
            {theme === 'dark' ? <Sun className="h-5 w-5" /> : <Moon className="h-5 w-5" />}
          </Button>
          <Button
            variant="ghost"
            size="icon"
            aria-label="Open navigation menu"
            data-testid="mobile-menu-toggle"
            onClick={() => setMobileOpen(!mobileOpen)}
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </Button>
        </div>
      </header>

      {/* Sidebar */}
      <aside
        aria-label="Primary navigation"
        className={cn(
          'fixed inset-y-0 left-0 z-50 w-64 border-r bg-card flex flex-col transition-transform duration-200 lg:static lg:translate-x-0',
          mobileOpen ? 'translate-x-0' : '-translate-x-full',
        )}
      >
        <div className="h-16 px-5 flex items-center justify-between border-b">
          <Link href="/dashboard" className="flex items-center gap-2.5 font-bold text-lg tracking-tight">
            <div className="h-8 w-8 rounded-lg bg-primary flex items-center justify-center text-white">
              <Sparkles className="h-4 w-4" />
            </div>
            <span>{t('appName')}</span>
          </Link>
        </div>

        <nav className="flex-1 overflow-y-auto p-3 space-y-1">
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = pathname === item.href || pathname.startsWith(`${item.href}/`);
            return (
              <Link
                key={item.href}
                href={item.href}
                data-testid={item.testId}
                onClick={() => setMobileOpen(false)}
                className={cn(
                  'flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium transition-colors',
                  active
                    ? 'bg-primary text-primary-foreground shadow-sm'
                    : 'text-muted-foreground hover:bg-muted hover:text-foreground',
                )}
              >
                <span className="flex items-center gap-3">
                  <Icon className="h-4 w-4" />
                  {t(item.labelKey)}
                </span>
                {item.href === '/notifications' && unreadCount > 0 && (
                  <span
                    data-testid="unread-notification-badge"
                    className={cn(
                      'text-xs px-2 py-0.5 rounded-full font-semibold',
                      active ? 'bg-white/20 text-white' : 'bg-primary/15 text-primary',
                    )}
                  >
                    {unreadCount}
                  </span>
                )}
              </Link>
            );
          })}

          {user?.role === 'ADMIN' && (
            <Link
              href="/admin"
              data-testid="nav-admin"
              onClick={() => setMobileOpen(false)}
              className={cn(
                'flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors mt-4 border-t pt-4',
                pathname.startsWith('/admin')
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-foreground',
              )}
            >
              <Shield className="h-4 w-4" />
              {t('adminConsole')}
            </Link>
          )}
        </nav>

        <div className="p-3 border-t space-y-2.5">
          <LanguageSwitcher />

          {canInstall && (
            <Button
              variant="secondary"
              size="sm"
              className="w-full justify-start"
              data-testid="btn-install-app"
              onClick={installApp}
            >
              <Download className="h-4 w-4" />
              {t('installApp')}
            </Button>
          )}

          <div className="flex items-center justify-between px-2 py-1">
            <div className="min-w-0">
              <p className="text-sm font-medium truncate" data-testid="sidebar-user-name">
                {user?.name || 'Guest User'}
              </p>
              <p className="text-xs text-muted-foreground truncate">{user?.email || ''}</p>
            </div>
            <Button
              variant="ghost"
              size="icon"
              aria-label="Toggle theme"
              data-testid="theme-toggle"
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Sun className="h-4 w-4" /> : <Moon className="h-4 w-4" />}
            </Button>
          </div>
          <Button
            variant="outline"
            className="w-full justify-start text-destructive hover:text-destructive"
            data-testid="logout-button"
            onClick={handleLogout}
          >
            <LogOut className="h-4 w-4" />
            {t('signOut')}
          </Button>
        </div>
      </aside>

      {mobileOpen && (
        <div
          className="fixed inset-0 bg-black/40 z-40 lg:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      <main id="main-content" className="flex-1 min-w-0 p-4 md:p-6 lg:p-8 max-w-7xl w-full mx-auto">
        {children}
      </main>
    </div>
  );
}
