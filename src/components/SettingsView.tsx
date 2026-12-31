import React, { useState } from 'react';
import { sendPasswordResetEmail, signOut, type User } from 'firebase/auth';
import {
  Database,
  Download,
  LogOut,
  Moon,
  Plus,
  Smartphone,
  Sun,
  Trash2,
} from 'lucide-react';
import { PWAInstallButton } from './PWAInstallButton';
import { auth } from '../lib/firebase';
import {
  createSupplier,
  deleteSupplier,
  saveUserSettings,
  updateUserProfile,
} from '../lib/firestoreService';
import { exportJsonBackup } from '../lib/format';
import { getDict } from '../lib/i18n';
import type {
  CurrencyCode,
  DateFormatCode,
  ExpenseRecord,
  IncomeRecord,
  LanguageCode,
  MedicineBatchRecord,
  MedicineCategory,
  MedicineRecord,
  PurchaseRecord,
  SaleRecord,
  SupplierRecord,
  UserProfile,
  UserSettings,
} from '../types/models';

interface SettingsViewProps {
  user: User;
  profile: UserProfile | null;
  settings: UserSettings;
  suppliers: SupplierRecord[];
  backupData: {
    expenses: ExpenseRecord[];
    income: IncomeRecord[];
    categories: MedicineCategory[];
    medicines: MedicineRecord[];
    batches: MedicineBatchRecord[];
    purchases: PurchaseRecord[];
    sales: SaleRecord[];
    suppliers: SupplierRecord[];
  };
  onSettingsChange: (next: UserSettings) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const SettingsView: React.FC<SettingsViewProps> = ({
  user,
  profile,
  settings,
  suppliers,
  backupData,
  onSettingsChange,
  onNotify,
}) => {
  const t = getDict(settings.language);
  const [displayName, setDisplayName] = useState(profile?.displayName || user.displayName || '');
  const [phone, setPhone] = useState(profile?.phone || '');
  const [businessName, setBusinessName] = useState(profile?.businessName || '');
  const [saving, setSaving] = useState(false);

  const [supName, setSupName] = useState('');
  const [supPhone, setSupPhone] = useState('');
  const [supAddress, setSupAddress] = useState('');

  const handleSaveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateUserProfile(user.uid, { displayName, phone, businessName });
      onNotify('Profile saved.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Profile save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const patchSettings = async (patch: Partial<UserSettings>) => {
    const next: UserSettings = { ...settings, ...patch };
    onSettingsChange(next);
    try {
      await saveUserSettings(user.uid, next);
      onNotify('Settings updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Settings update failed.', 'error');
    }
  };

  const handleBackup = async () => {
    const stamp = new Date().toISOString();
    exportJsonBackup(`expmed-backup-${stamp.slice(0, 10)}`, {
      exportedAt: stamp,
      user: { uid: user.uid, email: user.email, displayName },
      settings,
      ...backupData,
    });
    await patchSettings({ lastBackupAt: stamp });
  };

  const handlePasswordReset = async () => {
    if (!user.email) return;
    try {
      await sendPasswordResetEmail(auth, user.email);
      onNotify(t.resetSent);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Reset failed.', 'error');
    }
  };

  const handleAddSupplier = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supName.trim()) return;
    try {
      await createSupplier(user.uid, { name: supName, phone: supPhone, address: supAddress });
      setSupName('');
      setSupPhone('');
      setSupAddress('');
      onNotify('Supplier added.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to add supplier.', 'error');
    }
  };

  return (
    <div className="space-y-6 max-w-4xl">
      <div>
        <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
          {t.navSettings}
        </h1>
        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
          {t.accountInfo}: {user.email}
        </p>
      </div>

      {/* Profile Settings */}
      <form
        onSubmit={handleSaveProfile}
        className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5 space-y-4"
      >
        <div className="flex items-center gap-4">
          {user.photoURL ? (
            <img
              src={user.photoURL}
              alt={displayName}
              referrerPolicy="no-referrer"
              className="w-12 h-12 rounded-full object-cover border border-slate-200 dark:border-slate-700"
            />
          ) : (
            <div className="w-12 h-12 rounded-full bg-[#0F2A4A] text-white flex items-center justify-center font-semibold">
              {(displayName || user.email || 'U')[0].toUpperCase()}
            </div>
          )}
          <div>
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t.profileSettings}</h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">{user.email}</p>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.displayName}
            </label>
            <input
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.phone}
            </label>
            <input
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.businessName}
            </label>
            <input
              value={businessName}
              onChange={(e) => setBusinessName(e.target.value)}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            />
          </div>
        </div>
        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#0F2A4A] text-white text-xs font-medium cursor-pointer"
          >
            {saving ? '...' : t.save}
          </button>
        </div>
      </form>

      {/* Localization & Theme */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
          {t.language} · {t.currency} · {t.theme}
        </h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.language}</label>
            <select
              value={settings.language}
              onChange={(e) => patchSettings({ language: e.target.value as LanguageCode })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="en">English</option>
              <option value="hi">हिन्दी (Hindi)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.currency}</label>
            <select
              value={settings.currency}
              onChange={(e) => patchSettings({ currency: e.target.value as CurrencyCode })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="INR">Indian Rupee (₹)</option>
              <option value="USD">US Dollar ($)</option>
              <option value="EUR">Euro (€)</option>
              <option value="GBP">British Pound (£)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.dateFormat}</label>
            <select
              value={settings.dateFormat}
              onChange={(e) => patchSettings({ dateFormat: e.target.value as DateFormatCode })}
              className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
            >
              <option value="DD/MM/YYYY">DD/MM/YYYY</option>
              <option value="MM/DD/YYYY">MM/DD/YYYY</option>
              <option value="YYYY-MM-DD">YYYY-MM-DD</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.theme}</label>
            <div className="grid grid-cols-2 gap-1.5">
              <button
                type="button"
                onClick={() => patchSettings({ theme: 'light' })}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                  settings.theme === 'light'
                    ? 'bg-[#0F2A4A] border-[#0F2A4A] text-white'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Sun className="w-3.5 h-3.5" /> Light
              </button>
              <button
                type="button"
                onClick={() => patchSettings({ theme: 'dark' })}
                className={`inline-flex items-center justify-center gap-1.5 py-2 rounded-lg border text-xs font-medium cursor-pointer ${
                  settings.theme === 'dark'
                    ? 'bg-[#0F2A4A] border-[#0F2A4A] text-white'
                    : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                <Moon className="w-3.5 h-3.5" /> Dark
              </button>
            </div>
          </div>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
          <div>
            <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
              {t.lowStockThreshold}
            </label>
            <input
              type="number"
              min="0"
              value={settings.lowStockThreshold}
              onChange={(e) => patchSettings({ lowStockThreshold: Number(e.target.value) || 0 })}
              className="w-36 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-slate-700 dark:text-slate-300 mt-4 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.notificationsEnabled}
              onChange={(e) => patchSettings({ notificationsEnabled: e.target.checked })}
              className="w-4 h-4 accent-[#15803D]"
            />
            <span>{t.notificationSettings}</span>
          </label>
        </div>
      </div>

      {/* Suppliers Directory */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t.suppliers}</h2>
        <form onSubmit={handleAddSupplier} className="grid grid-cols-1 sm:grid-cols-4 gap-2">
          <input
            required
            placeholder={t.supplierName}
            value={supName}
            onChange={(e) => setSupName(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
          <input
            placeholder={t.phone}
            value={supPhone}
            onChange={(e) => setSupPhone(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
          <input
            placeholder="Address"
            value={supAddress}
            onChange={(e) => setSupAddress(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs"
          />
          <button
            type="submit"
            className="inline-flex items-center justify-center gap-1 px-3 py-2 rounded-lg bg-[#15803D] text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" /> {t.addSupplier}
          </button>
        </form>
        {suppliers.length > 0 && (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {suppliers.map((s) => (
              <div key={s.id} className="py-2.5 flex items-center justify-between gap-2 text-xs">
                <div>
                  <p className="font-medium text-slate-900 dark:text-white">{s.name}</p>
                  <p className="text-slate-500 dark:text-slate-400">
                    {s.phone || '—'} · {s.address || '—'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => deleteSupplier(user.uid, s.id)}
                  className="p-1.5 rounded text-slate-400 hover:text-red-700 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Cloud Backup & Android/PWA */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Database className="w-4 h-4 text-[#0F2A4A] dark:text-blue-400" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t.cloudBackup}</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            All records sync automatically to Cloud Firestore.
            {settings.lastBackupAt ? ` Last JSON backup: ${settings.lastBackupAt.slice(0, 10)}.` : ''}
          </p>
          <button
            type="button"
            onClick={handleBackup}
            className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-[#0F2A4A] text-white text-xs font-medium cursor-pointer"
          >
            <Download className="w-4 h-4" /> {t.downloadBackup}
          </button>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Smartphone className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" />
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t.androidInstallTitle}</h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
            {t.androidInstallDesc}
          </p>
          <div className="flex flex-wrap items-center gap-2">
            <PWAInstallButton label={t.installApp} />
          </div>
        </div>
      </div>

      {/* Account Actions */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={handlePasswordReset}
          className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
        >
          {t.sendResetEmail}
        </button>
        <button
          type="button"
          onClick={() => signOut(auth)}
          className="inline-flex items-center gap-2 px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-medium cursor-pointer"
        >
          <LogOut className="w-4 h-4" /> {t.logout}
        </button>
      </div>
    </div>
  );
};
