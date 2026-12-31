/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */
import React, { useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, sendEmailVerification, signOut, type User } from 'firebase/auth';
import { doc, onSnapshot } from 'firebase/firestore';
import {
  AlertTriangle,
  BarChart3,
  Bell,
  FolderOpen,
  Languages,
  LayoutDashboard,
  LogOut,
  Menu,
  Moon,
  Pill,
  Receipt,
  Repeat,
  Search,
  Settings,
  Sun,
  TrendingUp,
  X,
} from 'lucide-react';
import { AlertsView, computeDerivedAlerts } from './components/AlertsView';
import { AuthScreen } from './components/AuthScreen';
import { CategoriesView } from './components/CategoriesView';
import { DashboardView } from './components/DashboardView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { ExpensesView } from './components/ExpensesView';
import { IncomeView } from './components/IncomeView';
import { MedicinesView } from './components/MedicinesView';
import { OfflineIndicator, PWAInstallButton } from './components/PWAInstallButton';
import { ReportsView } from './components/ReportsView';
import { SettingsView } from './components/SettingsView';
import { TransactionsView } from './components/TransactionsView';
import { auth, db, handleFirestoreError, OperationType } from './lib/firebase';
import {
  ensureUserInitialized,
  saveUserSettings,
  userScopedQuery,
} from './lib/firestoreService';
import { getDict } from './lib/i18n';
import {
  DEFAULT_SETTINGS,
  type ExpenseRecord,
  type IncomeRecord,
  type LanguageCode,
  type MedicineBatchRecord,
  type MedicineCategory,
  type MedicineRecord,
  type NavSection,
  type NotificationRecord,
  type PurchaseRecord,
  type SaleRecord,
  type SupplierRecord,
  type UserProfile,
  type UserSettings,
} from './types/models';

interface ToastState {
  message: string;
  type: 'success' | 'error';
}

function AppInner() {
  const [user, setUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [activeNav, setActiveNav] = useState<NavSection>('dashboard');
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [globalSearch, setGlobalSearch] = useState('');
  const [toast, setToast] = useState<ToastState | null>(null);
  const [dataReady, setDataReady] = useState(false);

  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [settings, setSettings] = useState<UserSettings>({
    userId: '',
    ...DEFAULT_SETTINGS,
  });

  const [expenses, setExpenses] = useState<ExpenseRecord[]>([]);
  const [income, setIncome] = useState<IncomeRecord[]>([]);
  const [categories, setCategories] = useState<MedicineCategory[]>([]);
  const [medicines, setMedicines] = useState<MedicineRecord[]>([]);
  const [batches, setBatches] = useState<MedicineBatchRecord[]>([]);
  const [purchases, setPurchases] = useState<PurchaseRecord[]>([]);
  const [sales, setSales] = useState<SaleRecord[]>([]);
  const [suppliers, setSuppliers] = useState<SupplierRecord[]>([]);
  const [notifications, setNotifications] = useState<NotificationRecord[]>([]);

  const t = getDict(settings.language);

  const notify = (message: string, type: 'success' | 'error' = 'success') => {
    setToast({ message, type });
    window.setTimeout(() => {
      setToast((curr) => (curr?.message === message ? null : curr));
    }, 3800);
  };

  // Sync Tailwind dark mode class with settings.theme
  useEffect(() => {
    const root = document.documentElement;
    if (settings.theme === 'dark') {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [settings.theme]);

  // Auth listener
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (u) => {
      setUser(u);
      if (!u) {
        setProfile(null);
        setExpenses([]);
        setIncome([]);
        setCategories([]);
        setMedicines([]);
        setBatches([]);
        setPurchases([]);
        setSales([]);
        setSuppliers([]);
        setNotifications([]);
        setDataReady(false);
        setAuthReady(true);
        return;
      }
      if (u.emailVerified) {
        try {
          await ensureUserInitialized(u.uid, {
            displayName: u.displayName || u.email?.split('@')[0] || 'User',
            email: u.email || '',
            photoURL: u.photoURL || '',
          });
        } catch (err) {
          console.error('Init error:', err);
        }
      }
      setAuthReady(true);
    });
    return unsub;
  }, []);

  // Scoped Firestore listeners (only after auth is ready & user signed in)
  const uid = user?.uid;
  useEffect(() => {
    if (!authReady || !uid) return;

    const unsubs: (() => void)[] = [];

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid),
        (snap) => {
          if (snap.exists()) setProfile(snap.data() as UserProfile);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}`),
      ),
    );

    unsubs.push(
      onSnapshot(
        doc(db, 'users', uid, 'settings', 'preferences'),
        (snap) => {
          if (snap.exists()) {
            const data = snap.data() as UserSettings;
            setSettings({
              ...DEFAULT_SETTINGS,
              ...data,
              userId: uid,
              expiryAlertDays: Array.isArray(data.expiryAlertDays)
                ? data.expiryAlertDays
                : DEFAULT_SETTINGS.expiryAlertDays,
            });
          }
          setDataReady(true);
        },
        (err) => handleFirestoreError(err, OperationType.GET, `users/${uid}/settings/preferences`),
      ),
    );

    const bind = <T extends { id: string }>(
      sub: string,
      setter: React.Dispatch<React.SetStateAction<T[]>>,
      maxItems = 250,
    ) => {
      unsubs.push(
        onSnapshot(
          userScopedQuery(uid, sub, maxItems),
          (snap) => {
            setter(snap.docs.map((d) => ({ id: d.id, ...(d.data() as Omit<T, 'id'>) }) as T));
          },
          (err) => handleFirestoreError(err, OperationType.LIST, `users/${uid}/${sub}`),
        ),
      );
    };

    bind<ExpenseRecord>('expenses', setExpenses);
    bind<IncomeRecord>('income', setIncome);
    bind<MedicineCategory>('medicineCategories', setCategories, 100);
    bind<MedicineRecord>('medicines', setMedicines);
    bind<MedicineBatchRecord>('medicineBatches', setBatches, 300);
    bind<PurchaseRecord>('purchases', setPurchases);
    bind<SaleRecord>('sales', setSales);
    bind<SupplierRecord>('suppliers', setSuppliers, 100);
    bind<NotificationRecord>('notifications', setNotifications, 100);

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [authReady, uid]);

  const activeAlerts = useMemo(
    () => computeDerivedAlerts(medicines, batches, settings),
    [medicines, batches, settings],
  );

  const toggleLanguage = async () => {
    const nextLang: LanguageCode = settings.language === 'en' ? 'hi' : 'en';
    const next = { ...settings, language: nextLang };
    setSettings(next);
    if (uid && user?.emailVerified) {
      try {
        await saveUserSettings(uid, next);
      } catch (err) {
        console.error(err);
      }
    }
  };

  const toggleTheme = async () => {
    const nextTheme = settings.theme === 'light' ? 'dark' : 'light';
    const next = { ...settings, theme: nextTheme as 'light' | 'dark' };
    setSettings(next);
    if (uid && user?.emailVerified) {
      try {
        await saveUserSettings(uid, next);
      } catch (err) {
        console.error(err);
      }
    }
  };

  if (!authReady) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-[#F4F7FB] dark:bg-[#0B1220]">
        <div className="text-center space-y-2">
          <div className="w-10 h-10 mx-auto rounded-xl bg-[#0F2A4A] flex items-center justify-center">
            <Pill className="w-5 h-5 text-[#4ADE80]" />
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-300">{t.loading}</p>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <AuthScreen
        language={settings.language}
        onLanguageChange={(lang) => setSettings((s) => ({ ...s, language: lang }))}
      />
    );
  }

  const navItems: { key: NavSection; label: string; icon: React.ComponentType<{ className?: string }>; badge?: number }[] = [
    { key: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
    { key: 'expenses', label: t.navExpenses, icon: Receipt },
    { key: 'income', label: t.navIncome, icon: TrendingUp },
    { key: 'medicines', label: t.navMedicines, icon: Pill },
    { key: 'categories', label: t.navCategories, icon: FolderOpen },
    { key: 'transactions', label: t.navTransactions, icon: Repeat },
    { key: 'alerts', label: t.navAlerts, icon: AlertTriangle, badge: activeAlerts.length },
    { key: 'reports', label: t.navReports, icon: BarChart3 },
    { key: 'settings', label: t.navSettings, icon: Settings },
  ];

  const mobileTabs: { key: NavSection; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
    { key: 'dashboard', label: t.navDashboard, icon: LayoutDashboard },
    { key: 'expenses', label: t.navExpenses, icon: Receipt },
    { key: 'medicines', label: t.navMedicines, icon: Pill },
    { key: 'transactions', label: t.navTransactions, icon: Repeat },
    { key: 'reports', label: t.navReports, icon: BarChart3 },
  ];

  const handleNav = (key: NavSection) => {
    setActiveNav(key);
    setMobileMenuOpen(false);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  return (
    <div className="min-h-screen flex bg-[#F4F7FB] dark:bg-[#0B1220] text-slate-900 dark:text-slate-100">
      {/* Desktop Sidebar */}
      <aside className="hidden lg:flex lg:flex-col lg:w-60 lg:fixed lg:inset-y-0 bg-[#0F2A4A] text-white border-r border-slate-800/40 z-30">
        <div className="h-16 px-5 flex items-center gap-2.5 border-b border-white/10 shrink-0">
          <div className="w-8 h-8 rounded-lg bg-white/10 flex items-center justify-center shrink-0">
            <Pill className="w-4 h-4 text-[#4ADE80]" />
          </div>
          <span className="font-semibold text-sm tracking-tight truncate">{t.appName}</span>
        </div>

        <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeNav === item.key;
            return (
              <button
                key={item.key}
                type="button"
                onClick={() => handleNav(item.key)}
                className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  active
                    ? 'bg-white/15 text-white'
                    : 'text-slate-300 hover:bg-white/8 hover:text-white'
                }`}
              >
                <span className="flex items-center gap-2.5 truncate">
                  <Icon className={`w-4 h-4 shrink-0 ${active ? 'text-[#4ADE80]' : ''}`} />
                  <span className="truncate">{item.label}</span>
                </span>
                {item.badge !== undefined && item.badge > 0 && (
                  <span className="text-[11px] font-mono tabular-nums px-1.5 py-0.5 rounded bg-red-600 text-white shrink-0">
                    {item.badge}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="p-3 border-t border-white/10 space-y-2">
          <div className="flex items-center gap-2.5 px-2 py-1.5">
            {user.photoURL ? (
              <img
                src={user.photoURL}
                alt={user.displayName || 'User'}
                referrerPolicy="no-referrer"
                className="w-8 h-8 rounded-full object-cover shrink-0"
              />
            ) : (
              <div className="w-8 h-8 rounded-full bg-[#15803D] text-white text-xs font-semibold flex items-center justify-center shrink-0">
                {(profile?.displayName || user.displayName || user.email || 'U')[0].toUpperCase()}
              </div>
            )}
            <div className="min-w-0">
              <p className="text-xs font-medium text-white truncate">
                {profile?.displayName || user.displayName || 'Account'}
              </p>
              <p className="text-[11px] text-slate-400 truncate">{user.email}</p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => signOut(auth)}
            className="w-full flex items-center gap-2 px-3 py-2 rounded-lg text-xs text-slate-300 hover:bg-white/10 hover:text-white cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5" />
            <span>{t.logout}</span>
          </button>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col lg:pl-60 min-w-0">
        {/* Top Bar */}
        <header className="sticky top-0 z-20 h-14 bg-white/95 dark:bg-[#111C30]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800 px-3 sm:px-6 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 flex-1 min-w-0">
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open menu"
              className="lg:hidden p-2 rounded-lg text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center cursor-pointer"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="relative flex-1 max-w-md">
              <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={globalSearch}
                onChange={(e) => setGlobalSearch(e.target.value)}
                placeholder={t.searchPlaceholder}
                className="w-full pl-9 pr-3 py-1.5 rounded-lg bg-slate-100 dark:bg-slate-900 border border-transparent focus:border-[#0F2A4A] dark:focus:border-blue-500 text-xs sm:text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <div className="hidden sm:block">
              <PWAInstallButton label={t.installApp} compact />
            </div>
            <button
              type="button"
              onClick={toggleLanguage}
              title={t.language}
              className="px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 inline-flex items-center gap-1 whitespace-nowrap shrink-0 cursor-pointer"
            >
              <Languages className="w-3.5 h-3.5" />
              <span>{settings.language === 'en' ? 'HI' : 'EN'}</span>
            </button>
            <button
              type="button"
              onClick={toggleTheme}
              aria-label={t.theme}
              className="p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              {settings.theme === 'dark' ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            <button
              type="button"
              onClick={() => handleNav('alerts')}
              aria-label={t.navAlerts}
              className="relative p-2 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Bell className="w-4 h-4" />
              {activeAlerts.length > 0 && (
                <span className="absolute -top-0.5 -right-0.5 min-w-[16px] h-4 px-1 rounded-full bg-red-600 text-white text-[10px] font-mono flex items-center justify-center">
                  {activeAlerts.length > 99 ? '99+' : activeAlerts.length}
                </span>
              )}
            </button>
          </div>
        </header>

        {/* Email verification notice if needed */}
        {!user.emailVerified && (
          <div className="bg-amber-50 dark:bg-amber-950/50 border-b border-amber-200 dark:border-amber-900 px-4 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs text-amber-900 dark:text-amber-200">
            <span>{t.emailVerifyBanner}</span>
            <button
              type="button"
              onClick={async () => {
                try {
                  await sendEmailVerification(user);
                  notify(t.verificationSent);
                } catch (err) {
                  notify(err instanceof Error ? err.message : 'Failed to send email.', 'error');
                }
              }}
              className="font-semibold underline cursor-pointer"
            >
              {t.resendVerification}
            </button>
          </div>
        )}

        {/* Viewport Content */}
        <main className="flex-1 p-4 sm:p-6 pb-24 lg:pb-8 max-w-7xl w-full mx-auto">
          {!dataReady ? (
            <div className="space-y-4">
              <div className="h-8 w-48 rounded-lg bg-slate-200 dark:bg-slate-800 animate-pulse" />
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {Array.from({ length: 8 }).map((_, i) => (
                  <div key={i} className="h-24 rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 animate-pulse" />
                ))}
              </div>
            </div>
          ) : (
            <>
              {activeNav === 'dashboard' && (
                <DashboardView
                  expenses={expenses}
                  income={income}
                  medicines={medicines}
                  purchases={purchases}
                  sales={sales}
                  settings={settings}
                  onNavigate={handleNav}
                />
              )}
              {activeNav === 'expenses' && (
                <ExpensesView
                  uid={user.uid}
                  expenses={expenses}
                  settings={settings}
                  globalSearch={globalSearch}
                  onNotify={notify}
                />
              )}
              {activeNav === 'income' && (
                <IncomeView
                  uid={user.uid}
                  income={income}
                  settings={settings}
                  globalSearch={globalSearch}
                  onNotify={notify}
                />
              )}
              {activeNav === 'medicines' && (
                <MedicinesView
                  uid={user.uid}
                  medicines={medicines}
                  batches={batches}
                  categories={categories}
                  settings={settings}
                  globalSearch={globalSearch}
                  onNotify={notify}
                />
              )}
              {activeNav === 'categories' && (
                <CategoriesView
                  uid={user.uid}
                  categories={categories}
                  medicines={medicines}
                  settings={settings}
                  onNotify={notify}
                />
              )}
              {activeNav === 'transactions' && (
                <TransactionsView
                  uid={user.uid}
                  medicines={medicines}
                  batches={batches}
                  purchases={purchases}
                  sales={sales}
                  suppliers={suppliers}
                  settings={settings}
                  onNotify={notify}
                />
              )}
              {activeNav === 'alerts' && (
                <AlertsView
                  uid={user.uid}
                  medicines={medicines}
                  batches={batches}
                  notifications={notifications}
                  settings={settings}
                  onSettingsChange={setSettings}
                  onNotify={notify}
                />
              )}
              {activeNav === 'reports' && (
                <ReportsView
                  expenses={expenses}
                  income={income}
                  medicines={medicines}
                  purchases={purchases}
                  sales={sales}
                  settings={settings}
                />
              )}
              {activeNav === 'settings' && (
                <SettingsView
                  user={user}
                  profile={profile}
                  settings={settings}
                  suppliers={suppliers}
                  backupData={{
                    expenses,
                    income,
                    categories,
                    medicines,
                    batches,
                    purchases,
                    sales,
                    suppliers,
                  }}
                  onSettingsChange={setSettings}
                  onNotify={notify}
                />
              )}
            </>
          )}
        </main>
      </div>

      {/* Mobile Drawer Menu */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="fixed inset-0 bg-slate-950/50" onClick={() => setMobileMenuOpen(false)} />
          <div className="relative w-72 max-w-[82vw] bg-[#0F2A4A] text-white h-full flex flex-col z-10 shadow-xl">
            <div className="h-14 px-4 flex items-center justify-between border-b border-white/10">
              <span className="font-semibold text-sm">{t.appName}</span>
              <button
                type="button"
                onClick={() => setMobileMenuOpen(false)}
                className="p-2 rounded-lg text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 p-3 space-y-1 overflow-y-auto">
              {navItems.map((item) => {
                const Icon = item.icon;
                const active = activeNav === item.key;
                return (
                  <button
                    key={item.key}
                    type="button"
                    onClick={() => handleNav(item.key)}
                    className={`w-full flex items-center justify-between px-3 py-3 rounded-lg text-sm font-medium min-h-[44px] cursor-pointer ${
                      active ? 'bg-white/15 text-white' : 'text-slate-300 hover:bg-white/10'
                    }`}
                  >
                    <span className="flex items-center gap-3">
                      <Icon className="w-4 h-4" />
                      <span>{item.label}</span>
                    </span>
                    {item.badge !== undefined && item.badge > 0 && (
                      <span className="text-[11px] font-mono px-1.5 py-0.5 rounded bg-red-600 text-white">
                        {item.badge}
                      </span>
                    )}
                  </button>
                );
              })}
            </nav>
            <div className="p-3 border-t border-white/10 space-y-2">
              <PWAInstallButton label={t.installApp} />
              <button
                type="button"
                onClick={() => signOut(auth)}
                className="w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-xs text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>{t.logout}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Mobile Bottom Navigation */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 bg-white/95 dark:bg-[#111C30]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 grid grid-cols-5 h-16 pb-safe">
        {mobileTabs.map((item) => {
          const Icon = item.icon;
          const active = activeNav === item.key;
          return (
            <button
              key={item.key}
              type="button"
              onClick={() => handleNav(item.key)}
              className={`flex flex-col items-center justify-center gap-1 min-h-[44px] cursor-pointer ${
                active ? 'text-[#0F2A4A] dark:text-[#4ADE80]' : 'text-slate-500 dark:text-slate-400'
              }`}
            >
              <Icon className="w-5 h-5" />
              <span className="text-[10px] font-medium truncate max-w-[68px]">{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Toast Notification */}
      {toast && (
        <div
          className={`fixed bottom-20 lg:bottom-5 right-4 z-50 px-4 py-2.5 rounded-lg text-xs font-medium text-white shadow-lg max-w-sm ${
            toast.type === 'error' ? 'bg-red-700' : 'bg-[#15803D]'
          }`}
        >
          {toast.message}
        </div>
      )}

      <OfflineIndicator label={t.offlineMode} />
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AppInner />
    </ErrorBoundary>
  );
}
