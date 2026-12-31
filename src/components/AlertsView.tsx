import React, { useMemo, useState } from 'react';
import { Bell, CheckCheck, RefreshCw, ShieldAlert } from 'lucide-react';
import {
  markNotificationRead,
  saveNotification,
  saveUserSettings,
} from '../lib/firestoreService';
import { formatDate, getExpiryStatus, getStockStatus } from '../lib/format';
import { getDict } from '../lib/i18n';
import {
  EXPIRY_ALERT_OPTIONS,
  type DerivedAlert,
  type MedicineBatchRecord,
  type MedicineRecord,
  type NotificationRecord,
  type UserSettings,
} from '../types/models';

interface AlertsViewProps {
  uid: string;
  medicines: MedicineRecord[];
  batches: MedicineBatchRecord[];
  notifications: NotificationRecord[];
  settings: UserSettings;
  onSettingsChange: (next: UserSettings) => void;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export function computeDerivedAlerts(
  medicines: MedicineRecord[],
  batches: MedicineBatchRecord[],
  settings: UserSettings,
): DerivedAlert[] {
  const alerts: DerivedAlert[] = [];
  const activeThresholds = [
    ...settings.expiryAlertDays,
    ...(settings.customAlertDays && settings.customAlertDays > 0 ? [settings.customAlertDays] : []),
  ];
  const maxDays = activeThresholds.length ? Math.max(...activeThresholds) : 30;

  for (const m of medicines) {
    const ex = getExpiryStatus(m.expiryDate, maxDays);
    if (ex.status === 'expired') {
      alerts.push({
        id: `expired_${m.id}_${m.batchNumber}`,
        type: 'expired',
        severity: 'critical',
        title: `${m.name} — Expired`,
        message: `Batch ${m.batchNumber} expired ${Math.abs(ex.daysLeft)} days ago (${m.expiryDate}). Excluded from sale.`,
        medicineId: m.id,
        medicineName: m.name,
        batchNumber: m.batchNumber,
        daysLeft: ex.daysLeft,
        quantity: m.quantity,
        expiryDate: m.expiryDate,
      });
    } else if (ex.status === 'expiring_soon') {
      alerts.push({
        id: `upcoming_expiry_${m.id}_${m.batchNumber}`,
        type: 'upcoming_expiry',
        severity: ex.daysLeft <= 15 ? 'critical' : 'warning',
        title: `${m.name} — Expiring in ${ex.daysLeft}d`,
        message: `Batch ${m.batchNumber} expires on ${m.expiryDate}. Qty: ${m.quantity} ${m.unit}.`,
        medicineId: m.id,
        medicineName: m.name,
        batchNumber: m.batchNumber,
        daysLeft: ex.daysLeft,
        quantity: m.quantity,
        expiryDate: m.expiryDate,
      });
    }

    const thresh = m.lowStockThreshold ?? settings.lowStockThreshold;
    const st = getStockStatus(m.quantity, thresh);
    if (st === 'out_of_stock') {
      alerts.push({
        id: `out_of_stock_${m.id}`,
        type: 'out_of_stock',
        severity: 'critical',
        title: `${m.name} — Out of Stock`,
        message: `0 ${m.unit} remaining. Restock immediately.`,
        medicineId: m.id,
        medicineName: m.name,
        batchNumber: m.batchNumber,
        quantity: 0,
      });
    } else if (st === 'low_stock') {
      alerts.push({
        id: `low_stock_${m.id}`,
        type: 'low_stock',
        severity: 'warning',
        title: `${m.name} — Low Stock`,
        message: `${m.quantity} ${m.unit} remaining (threshold: ${thresh}).`,
        medicineId: m.id,
        medicineName: m.name,
        batchNumber: m.batchNumber,
        quantity: m.quantity,
      });
    }
  }

  for (const b of batches) {
    if (b.quantity <= 0) continue;
    const ex = getExpiryStatus(b.expiryDate, Math.min(maxDays, 30));
    if (ex.status === 'expiring_soon' || ex.status === 'expired') {
      const existsAlready = alerts.some(
        (a) => a.medicineId === b.medicineId && a.batchNumber === b.batchNumber && (a.type === 'expired' || a.type === 'upcoming_expiry'),
      );
      if (!existsAlready) {
        alerts.push({
          id: `batch_alert_${b.id}`,
          type: 'batch_alert',
          severity: ex.status === 'expired' ? 'critical' : 'warning',
          title: `Batch ${b.batchNumber} (${b.medicineName})`,
          message:
            ex.status === 'expired'
              ? `Expired on ${b.expiryDate}. Qty: ${b.quantity}.`
              : `Expires in ${ex.daysLeft} days (${b.expiryDate}). Qty: ${b.quantity}.`,
          medicineId: b.medicineId,
          medicineName: b.medicineName,
          batchNumber: b.batchNumber,
          daysLeft: ex.daysLeft,
          quantity: b.quantity,
          expiryDate: b.expiryDate,
        });
      }
    }
  }

  return alerts.sort((a, b) => {
    const score = (s: string) => (s === 'critical' ? 0 : s === 'warning' ? 1 : 2);
    return score(a.severity) - score(b.severity) || (a.daysLeft ?? 999) - (b.daysLeft ?? 999);
  });
}

export const AlertsView: React.FC<AlertsViewProps> = ({
  uid,
  medicines,
  batches,
  notifications,
  settings,
  onSettingsChange,
  onNotify,
}) => {
  const t = getDict(settings.language);
  const [filterType, setFilterType] = useState('all');
  const [customInput, setCustomInput] = useState(String(settings.customAlertDays || ''));
  const [busy, setBusy] = useState(false);

  const liveAlerts = useMemo(
    () => computeDerivedAlerts(medicines, batches, settings),
    [medicines, batches, settings],
  );

  const filtered = useMemo(() => {
    if (filterType === 'all') return liveAlerts;
    return liveAlerts.filter((a) => a.type === filterType);
  }, [liveAlerts, filterType]);

  const toggleDay = async (day: number) => {
    const has = settings.expiryAlertDays.includes(day);
    const nextDays = has
      ? settings.expiryAlertDays.filter((d) => d !== day)
      : [...settings.expiryAlertDays, day].sort((a, b) => b - a);
    const updated = { ...settings, expiryAlertDays: nextDays };
    onSettingsChange(updated);
    try {
      await saveUserSettings(uid, updated);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to update settings.', 'error');
    }
  };

  const saveCustomDay = async () => {
    const num = Math.max(0, Math.min(730, Number(customInput) || 0));
    const updated = { ...settings, customAlertDays: num };
    onSettingsChange(updated);
    try {
      await saveUserSettings(uid, updated);
      onNotify(`Custom alert set to ${num} days.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    }
  };

  const syncToCloud = async () => {
    setBusy(true);
    try {
      for (const a of liveAlerts.slice(0, 25)) {
        await saveNotification(uid, {
          type: a.type,
          severity: a.severity,
          title: a.title,
          message: a.message,
          medicineId: a.medicineId,
          medicineName: a.medicineName,
          batchNumber: a.batchNumber,
          read: false,
        });
      }
      onNotify(`Synced ${Math.min(liveAlerts.length, 25)} alerts to cloud.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sync failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const markAllRead = async () => {
    setBusy(true);
    try {
      for (const n of notifications.filter((x) => !x.read)) {
        await markNotificationRead(uid, n.id, true);
      }
      onNotify('All saved alerts marked as read.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Update failed.', 'error');
    } finally {
      setBusy(false);
    }
  };

  const requestPush = async () => {
    if (!('Notification' in window)) {
      onNotify('Browser notifications are not supported on this device.', 'error');
      return;
    }
    const perm = await Notification.requestPermission();
    if (perm === 'granted') {
      new Notification(t.appName, {
        body: `Push alerts enabled. ${liveAlerts.length} active alert(s).`,
        icon: '/pwa-192x192.png',
      });
      onNotify('Push notifications enabled.');
    } else {
      onNotify('Notification permission was not granted.', 'error');
    }
  };

  const typeLabel = (tp: string) => {
    switch (tp) {
      case 'expired':
        return t.expiredMedicines;
      case 'upcoming_expiry':
        return t.upcomingExpiry;
      case 'low_stock':
        return t.lowStock;
      case 'out_of_stock':
        return t.outOfStock;
      case 'batch_alert':
        return t.batchAlert;
      default:
        return t.all;
    }
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.navAlerts}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {liveAlerts.length} active alert(s)
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={requestPush}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C30] text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <Bell className="w-3.5 h-3.5" /> {t.enableBrowserAlerts}
          </button>
          <button
            type="button"
            onClick={syncToCloud}
            disabled={busy || liveAlerts.length === 0}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F2A4A] text-white text-xs font-medium disabled:opacity-50 cursor-pointer"
          >
            <RefreshCw className="w-3.5 h-3.5" /> {t.syncAlerts}
          </button>
          {notifications.some((n) => !n.read) && (
            <button
              type="button"
              onClick={markAllRead}
              disabled={busy}
              className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium cursor-pointer"
            >
              <CheckCheck className="w-3.5 h-3.5" /> {t.markAllRead}
            </button>
          )}
        </div>
      </div>

      {/* Threshold Settings Card */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5 space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t.alertSettings}</h2>
        <div className="flex flex-wrap gap-2">
          {EXPIRY_ALERT_OPTIONS.map((d) => {
            const active = settings.expiryAlertDays.includes(d);
            return (
              <button
                key={d}
                type="button"
                onClick={() => toggleDay(d)}
                className={`px-3 py-1.5 rounded-lg text-xs font-medium border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F2A4A] border-[#0F2A4A] text-white'
                    : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                }`}
              >
                {d}d
              </button>
            );
          })}
        </div>
        <div className="flex flex-wrap items-center gap-2 pt-2">
          <label className="text-xs text-slate-600 dark:text-slate-400">{t.customDays}:</label>
          <input
            type="number"
            min="0"
            max="730"
            value={customInput}
            onChange={(e) => setCustomInput(e.target.value)}
            placeholder="e.g. 45"
            className="w-24 px-2.5 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono"
          />
          <button
            type="button"
            onClick={saveCustomDay}
            className="px-3 py-1.5 rounded-lg bg-[#15803D] text-white text-xs font-medium cursor-pointer"
          >
            {t.save}
          </button>
        </div>
      </div>

      {/* Filter Bar */}
      <div className="flex flex-wrap gap-1.5">
        {['all', 'expired', 'upcoming_expiry', 'low_stock', 'out_of_stock', 'batch_alert'].map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setFilterType(k)}
            className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
              filterType === k
                ? 'bg-[#0F2A4A] text-white'
                : 'bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300'
            }`}
          >
            {typeLabel(k)}
          </button>
        ))}
      </div>

      {/* Alerts List */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 text-center space-y-2">
            <ShieldAlert className="w-8 h-8 mx-auto text-[#15803D] dark:text-[#4ADE80]" />
            <p className="text-sm font-medium text-slate-700 dark:text-slate-200">
              {settings.language === 'hi' ? 'कोई सक्रिय अलर्ट नहीं है।' : 'No active alerts in this category.'}
            </p>
          </div>
        ) : (
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {filtered.map((a) => (
              <div key={a.id} className="p-4 flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span
                      className={`text-xs font-semibold ${
                        a.severity === 'critical'
                          ? 'text-red-700 dark:text-red-400'
                          : 'text-amber-700 dark:text-amber-400'
                      }`}
                    >
                      {typeLabel(a.type)}
                    </span>
                    <span aria-hidden="true" className="text-slate-300">·</span>
                    <span className="text-sm font-semibold text-slate-900 dark:text-white">
                      {a.title}
                    </span>
                  </div>
                  <p className="text-xs text-slate-600 dark:text-slate-300 mt-1">{a.message}</p>
                </div>
                {a.expiryDate && (
                  <span className="text-xs font-mono text-slate-500 dark:text-slate-400 shrink-0">
                    {formatDate(a.expiryDate, settings.dateFormat)}
                  </span>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
};
