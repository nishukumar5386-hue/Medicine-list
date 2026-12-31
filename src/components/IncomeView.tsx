import React, { useMemo, useState } from 'react';
import { Download, Pencil, Plus, Search, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import { createIncome, deleteIncome, updateIncome } from '../lib/firestoreService';
import {
  exportToCSV,
  exportToExcel,
  exportToPDF,
  formatCurrency,
  formatDate,
  isSameDay,
  isSameMonth,
  isSameYear,
  isWithinDays,
} from '../lib/format';
import { getDict } from '../lib/i18n';
import { todayISO } from '../lib/validation';
import { INCOME_CATEGORIES, type IncomeRecord, type UserSettings } from '../types/models';

interface IncomeViewProps {
  uid: string;
  income: IncomeRecord[];
  settings: UserSettings;
  globalSearch: string;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const IncomeView: React.FC<IncomeViewProps> = ({
  uid,
  income,
  settings,
  globalSearch,
  onNotify,
}) => {
  const t = getDict(settings.language);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<IncomeRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<IncomeRecord | null>(null);
  const [saving, setSaving] = useState(false);

  const [form, setForm] = useState({
    title: '',
    amount: '',
    date: todayISO(),
    category: 'Salary',
    notes: '',
  });

  const activeQuery = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return [...income]
      .filter((r) => {
        if (catFilter !== 'all' && r.category !== catFilter) return false;
        if (activeQuery) {
          const hay = `${r.title} ${r.category} ${r.notes || ''}`.toLowerCase();
          if (!hay.includes(activeQuery)) return false;
        }
        return true;
      })
      .sort((a, b) => b.date.localeCompare(a.date));
  }, [income, catFilter, activeQuery]);

  const periodTotals = useMemo(() => {
    const today = todayISO();
    return {
      daily: income.filter((e) => isSameDay(e.date, today)).reduce((s, e) => s + e.amount, 0),
      weekly: income.filter((e) => isWithinDays(e.date, 6)).reduce((s, e) => s + e.amount, 0),
      monthly: income.filter((e) => isSameMonth(e.date)).reduce((s, e) => s + e.amount, 0),
      yearly: income.filter((e) => isSameYear(e.date)).reduce((s, e) => s + e.amount, 0),
    };
  }, [income]);

  const fmt = (n: number) => formatCurrency(n, settings.currency);

  const openAdd = () => {
    setEditing(null);
    setForm({ title: '', amount: '', date: todayISO(), category: 'Salary', notes: '' });
    setShowForm(true);
  };

  const openEdit = (rec: IncomeRecord) => {
    setEditing(rec);
    setForm({
      title: rec.title,
      amount: String(rec.amount),
      date: rec.date,
      category: rec.category,
      notes: rec.notes || '',
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(form.amount);
    if (!form.title.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      onNotify('Enter a valid income title and amount.', 'error');
      return;
    }
    setSaving(true);
    try {
      const payload = {
        title: form.title,
        amount: amountNum,
        date: form.date,
        category: form.category,
        notes: form.notes,
      };
      if (editing) {
        await updateIncome(uid, editing.id, payload);
        onNotify('Income updated.');
      } else {
        await createIncome(uid, payload);
        onNotify('Income added.');
      }
      setShowForm(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteIncome(uid, deleteTarget.id);
      setDeleteTarget(null);
      onNotify('Income deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const headers = [t.date, t.title, t.category, t.amount, t.notes];
  const exportRows = filtered.map((r) => [
    formatDate(r.date, settings.dateFormat),
    r.title,
    r.category,
    r.amount,
    r.notes || '',
  ]);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.navIncome}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {filtered.length} records · {t.total}: {fmt(filtered.reduce((s, r) => s + r.amount, 0))}
          </p>
        </div>
        <button
          type="button"
          onClick={openAdd}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium min-h-[40px] cursor-pointer"
        >
          <Plus className="w-4 h-4" />
          <span>{t.addIncome}</span>
        </button>
      </div>

      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        {[
          { label: t.daily, value: periodTotals.daily },
          { label: t.weekly, value: periodTotals.weekly },
          { label: t.monthly, value: periodTotals.monthly },
          { label: t.yearly, value: periodTotals.yearly },
        ].map((p) => (
          <div
            key={p.label}
            className="p-4 rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800"
          >
            <p className="text-xs text-slate-500 dark:text-slate-400">{p.label}</p>
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#15803D] dark:text-[#4ADE80]">
              {fmt(p.value)}
            </p>
          </div>
        ))}
      </div>

      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[220px]">
          <div className="relative flex-1 min-w-[180px]">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`${t.search}...`}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[40px]"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[40px]"
          >
            <option value="all">{t.all} {t.category}</option>
            {INCOME_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportToCSV('income', headers, exportRows)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t.exportCSV}
          </button>
          <button
            type="button"
            onClick={() => exportToExcel('income', 'Income', headers, exportRows)}
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t.exportExcel}
          </button>
          <button
            type="button"
            onClick={() =>
              exportToPDF('income', t.navIncome, `Exported ${formatDate(todayISO(), settings.dateFormat)}`, headers, exportRows)
            }
            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t.exportPDF}
          </button>
        </div>
      </div>

      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addIncome}</span>
            </button>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-medium">{t.title}</th>
                  <th className="py-3 px-4 font-medium">{t.category}</th>
                  <th className="py-3 px-4 font-medium">{t.date}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.amount}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-white">{rec.title}</p>
                      {rec.notes && <p className="text-xs text-slate-500 dark:text-slate-400 truncate max-w-xs">{rec.notes}</p>}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300">{rec.category}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 font-mono tabular-nums text-xs">
                      {formatDate(rec.date, settings.dateFormat)}
                    </td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#15803D] dark:text-[#4ADE80]">
                      +{fmt(rec.amount)}
                    </td>
                    <td className="py-3 px-4 text-right whitespace-nowrap">
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => openEdit(rec)}
                          aria-label={t.edit}
                          className="p-2 rounded-lg text-slate-500 hover:text-[#0F2A4A] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeleteTarget(rec)}
                          aria-label={t.delete}
                          className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {editing ? t.editIncome : t.addIncome}
              </h2>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.incomeTitle} *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[42px]"
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.amount} *
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="0.01"
                    value={form.amount}
                    onChange={(e) => setForm({ ...form, amount: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.date} *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[42px]"
                  />
                </div>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.category}
                </label>
                <select
                  value={form.category}
                  onChange={(e) => setForm({ ...form, category: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[42px]"
                >
                  {INCOME_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.notes}
                </label>
                <textarea
                  rows={2}
                  value={form.notes}
                  onChange={(e) => setForm({ ...form, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  {saving ? '...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      <ConfirmDialog
        open={Boolean(deleteTarget)}
        title={t.confirmDelete}
        message={`${t.deleteWarning} (${deleteTarget?.title || ''})`}
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
