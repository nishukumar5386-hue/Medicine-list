import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Layers,
  Pencil,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import {
  createExpense,
  createMultipleExpenses,
  deleteExpense,
  updateExpense,
  uploadUserFile,
} from '../lib/firestoreService';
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
import { currentTimeHHMM, todayISO } from '../lib/validation';
import {
  EXPENSE_CATEGORIES,
  PAYMENT_METHODS,
  type ExpenseRecord,
  type UserSettings,
} from '../types/models';

interface ExpensesViewProps {
  uid: string;
  expenses: ExpenseRecord[];
  settings: UserSettings;
  globalSearch: string;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

interface BulkRow {
  title: string;
  amount: string;
  date: string;
  time: string;
  category: string;
  paymentMethod: string;
  notes: string;
}

const emptyRow = (): BulkRow => ({
  title: '',
  amount: '',
  date: todayISO(),
  time: currentTimeHHMM(),
  category: 'Food',
  paymentMethod: 'Cash',
  notes: '',
});

export const ExpensesView: React.FC<ExpensesViewProps> = ({
  uid,
  expenses,
  settings,
  globalSearch,
  onNotify,
}) => {
  const t = getDict(settings.language);
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [showForm, setShowForm] = useState(false);
  const [showBulk, setShowBulk] = useState(false);
  const [editing, setEditing] = useState<ExpenseRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<ExpenseRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [receiptFile, setReceiptFile] = useState<File | null>(null);

  const [form, setForm] = useState({
    title: '',
    amount: '',
    date: todayISO(),
    time: currentTimeHHMM(),
    category: 'Food',
    paymentMethod: 'UPI',
    notes: '',
    receiptUrl: '',
    receiptName: '',
  });

  const [bulkRows, setBulkRows] = useState<BulkRow[]>([emptyRow(), emptyRow()]);

  const activeQuery = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    return [...expenses]
      .filter((r) => {
        if (catFilter !== 'all' && r.category !== catFilter) return false;
        if (dateFrom && r.date < dateFrom) return false;
        if (dateTo && r.date > dateTo) return false;
        if (activeQuery) {
          const hay = `${r.title} ${r.category} ${r.paymentMethod} ${r.notes || ''}`.toLowerCase();
          if (!hay.includes(activeQuery)) return false;
        }
        return true;
      })
      .sort((a, b) => `${b.date} ${b.time || ''}`.localeCompare(`${a.date} ${a.time || ''}`));
  }, [expenses, catFilter, dateFrom, dateTo, activeQuery]);

  const periodTotals = useMemo(() => {
    const today = todayISO();
    return {
      daily: expenses.filter((e) => isSameDay(e.date, today)).reduce((s, e) => s + e.amount, 0),
      weekly: expenses.filter((e) => isWithinDays(e.date, 6)).reduce((s, e) => s + e.amount, 0),
      monthly: expenses.filter((e) => isSameMonth(e.date)).reduce((s, e) => s + e.amount, 0),
      yearly: expenses.filter((e) => isSameYear(e.date)).reduce((s, e) => s + e.amount, 0),
    };
  }, [expenses]);

  const categoryTotals = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of filtered) {
      map.set(r.category, (map.get(r.category) || 0) + r.amount);
    }
    return Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
  }, [filtered]);

  const fmt = (n: number) => formatCurrency(n, settings.currency);

  const openAdd = () => {
    setEditing(null);
    setReceiptFile(null);
    setForm({
      title: '',
      amount: '',
      date: todayISO(),
      time: currentTimeHHMM(),
      category: 'Food',
      paymentMethod: 'UPI',
      notes: '',
      receiptUrl: '',
      receiptName: '',
    });
    setShowForm(true);
  };

  const openEdit = (rec: ExpenseRecord) => {
    setEditing(rec);
    setReceiptFile(null);
    setForm({
      title: rec.title,
      amount: String(rec.amount),
      date: rec.date,
      time: rec.time || '',
      category: rec.category,
      paymentMethod: rec.paymentMethod,
      notes: rec.notes || '',
      receiptUrl: rec.receiptUrl || '',
      receiptName: rec.receiptName || '',
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const amountNum = Number(form.amount);
    if (!form.title.trim() || !Number.isFinite(amountNum) || amountNum <= 0) {
      onNotify('Please enter a valid title and amount greater than 0.', 'error');
      return;
    }
    setSaving(true);
    try {
      let receiptUrl = form.receiptUrl;
      let receiptName = form.receiptName;
      let uploadedAt = editing?.uploadedAt || '';
      if (receiptFile) {
        try {
          const uploaded = await uploadUserFile(uid, 'receipts', receiptFile);
          receiptUrl = uploaded.url;
          receiptName = uploaded.name;
          uploadedAt = new Date().toISOString();
        } catch {
          onNotify('Receipt upload requires Firebase Storage enabled. Saving expense without file.', 'error');
        }
      }
      const payload = {
        title: form.title,
        amount: amountNum,
        date: form.date,
        time: form.time,
        category: form.category,
        paymentMethod: form.paymentMethod,
        notes: form.notes,
        receiptUrl,
        receiptName,
        uploadedAt,
      };
      if (editing) {
        await updateExpense(uid, editing.id, payload);
        onNotify(settings.language === 'hi' ? 'खर्च अपडेट हुआ।' : 'Expense updated.');
      } else {
        await createExpense(uid, payload);
        onNotify(settings.language === 'hi' ? 'खर्च जोड़ा गया।' : 'Expense added.');
      }
      setShowForm(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save expense.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleBulkSave = async (e: React.FormEvent) => {
    e.preventDefault();
    const valid = bulkRows.filter((r) => r.title.trim() && Number(r.amount) > 0);
    if (valid.length === 0) {
      onNotify('Add at least one valid expense row.', 'error');
      return;
    }
    setSaving(true);
    try {
      await createMultipleExpenses(
        uid,
        valid.map((r) => ({
          title: r.title,
          amount: Number(r.amount),
          date: r.date,
          time: r.time,
          category: r.category,
          paymentMethod: r.paymentMethod,
          notes: r.notes,
        })),
      );
      setShowBulk(false);
      setBulkRows([emptyRow(), emptyRow()]);
      onNotify(`${valid.length} expenses saved.`);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Bulk save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteExpense(uid, deleteTarget.id);
      setDeleteTarget(null);
      onNotify(settings.language === 'hi' ? 'खर्च हटाया गया।' : 'Expense deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const exportRows = filtered.map((r) => [
    formatDate(r.date, settings.dateFormat),
    r.time || '',
    r.title,
    r.category,
    r.paymentMethod,
    r.amount,
    r.notes || '',
  ]);
  const headers = [t.date, t.time, t.title, t.category, t.paymentMethod, t.amount, t.notes];

  return (
    <div className="space-y-5">
      {/* Header & Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.navExpenses}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {filtered.length} records · {t.total}: {fmt(filtered.reduce((s, r) => s + r.amount, 0))}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setShowBulk(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C30] text-slate-800 dark:text-slate-100 text-xs font-medium hover:bg-slate-50 dark:hover:bg-slate-800 min-h-[40px] whitespace-nowrap cursor-pointer"
          >
            <Layers className="w-4 h-4" />
            <span>{t.addMultipleExpenses}</span>
          </button>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2A4A] hover:bg-[#173A63] text-white text-xs font-medium min-h-[40px] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addExpense}</span>
          </button>
        </div>
      </div>

      {/* Period Summaries */}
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
            <p className="mt-1 text-lg font-bold font-mono tabular-nums text-red-700 dark:text-red-400">
              {fmt(p.value)}
            </p>
          </div>
        ))}
      </div>

      {/* Filters & Exports */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          <div className="relative lg:col-span-2">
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
            {EXPENSE_CATEGORIES.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <input
            type="date"
            value={dateFrom}
            onChange={(e) => setDateFrom(e.target.value)}
            aria-label="From date"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[40px]"
          />
          <input
            type="date"
            value={dateTo}
            onChange={(e) => setDateTo(e.target.value)}
            aria-label="To date"
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[40px]"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCatFilter('all');
              setDateFrom('');
              setDateTo('');
            }}
            className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            {t.resetFilters}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportToCSV('expenses', headers, exportRows)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> {t.exportCSV}
            </button>
            <button
              type="button"
              onClick={() => exportToExcel('expenses', 'Expenses', headers, exportRows)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> {t.exportExcel}
            </button>
            <button
              type="button"
              onClick={() =>
                exportToPDF('expenses', t.navExpenses, `Exported ${formatDate(todayISO(), settings.dateFormat)}`, headers, exportRows)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> {t.exportPDF}
            </button>
          </div>
        </div>
      </div>

      {/* Category Breakdown Strip */}
      {categoryTotals.length > 0 && (
        <div className="flex flex-wrap gap-x-5 gap-y-2 px-1 text-xs text-slate-600 dark:text-slate-300">
          {categoryTotals.map(([cat, total]) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCatFilter(catFilter === cat ? 'all' : cat)}
              className={`hover:underline tabular-nums cursor-pointer ${
                catFilter === cat ? 'font-bold text-[#0F2A4A] dark:text-blue-400' : ''
              }`}
            >
              {cat}: <span className="font-mono font-semibold">{fmt(total)}</span>
            </button>
          ))}
        </div>
      )}

      {/* Table */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {filtered.length === 0 ? (
          <div className="py-14 text-center space-y-3">
            <p className="text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
            <button
              type="button"
              onClick={openAdd}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2A4A] text-white text-xs font-medium cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{t.addExpense}</span>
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
                  <th className="py-3 px-4 font-medium">{t.paymentMethod}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.amount}</th>
                  <th className="py-3 px-4 font-medium text-right">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((rec) => (
                  <tr key={rec.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-white">{rec.title}</p>
                      {(rec.notes || rec.receiptUrl) && (
                        <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {rec.notes && <span className="truncate max-w-[220px]">{rec.notes}</span>}
                          {rec.receiptUrl && (
                            <a
                              href={rec.receiptUrl}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#0F2A4A] dark:text-blue-400 hover:underline shrink-0"
                            >
                              <ExternalLink className="w-3 h-3" /> {t.receipt}
                            </a>
                          )}
                        </div>
                      )}
                    </td>
                    <td className="py-3 px-4 text-slate-700 dark:text-slate-300 whitespace-nowrap">{rec.category}</td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap font-mono tabular-nums text-xs">
                      {formatDate(rec.date, settings.dateFormat)}
                      {rec.time ? ` · ${rec.time}` : ''}
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-400 whitespace-nowrap">{rec.paymentMethod}</td>
                    <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-red-700 dark:text-red-400 whitespace-nowrap">
                      {fmt(rec.amount)}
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

      {/* Single Expense Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 shadow-xl my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {editing ? t.editExpense : t.addExpense}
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
                  {t.expenseTitle} *
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[42px]"
                  placeholder="e.g. Electricity bill, Grocery"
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
                    {t.category}
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[42px]"
                  >
                    {EXPENSE_CATEGORIES.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.date} *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.date}
                    onChange={(e) => setForm({ ...form, date: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.time}
                  </label>
                  <input
                    type="time"
                    value={form.time}
                    onChange={(e) => setForm({ ...form, time: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[42px]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.paymentMethod}
                  </label>
                  <select
                    value={form.paymentMethod}
                    onChange={(e) => setForm({ ...form, paymentMethod: e.target.value })}
                    className="w-full px-2.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[42px]"
                  >
                    {PAYMENT_METHODS.map((m) => (
                      <option key={m} value={m}>{m}</option>
                    ))}
                  </select>
                </div>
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
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.receipt}
                </label>
                <label className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 cursor-pointer">
                  <Upload className="w-4 h-4" />
                  <span>{receiptFile ? receiptFile.name : form.receiptName || t.uploadReceipt}</span>
                  <input
                    type="file"
                    accept="image/*,application/pdf"
                    className="hidden"
                    onChange={(e) => setReceiptFile(e.target.files?.[0] || null)}
                  />
                </label>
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
                  className="px-5 py-2 rounded-lg bg-[#0F2A4A] hover:bg-[#173A63] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                >
                  {saving ? '...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Bulk Multiple Expenses Modal */}
      {showBulk && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-4xl rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 shadow-xl my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {t.addMultipleExpenses}
              </h2>
              <button
                type="button"
                onClick={() => setShowBulk(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleBulkSave} className="p-6 space-y-4">
              <div className="space-y-3 max-h-[55vh] overflow-y-auto pr-1">
                {bulkRows.map((row, i) => (
                  <div
                    key={i}
                    className="grid grid-cols-1 sm:grid-cols-12 gap-2 p-3 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 items-center"
                  >
                    <input
                      type="text"
                      placeholder={t.expenseTitle}
                      value={row.title}
                      onChange={(e) => {
                        const next = [...bulkRows];
                        next[i] = { ...row, title: e.target.value };
                        setBulkRows(next);
                      }}
                      className="sm:col-span-3 px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                    <input
                      type="number"
                      min="0.01"
                      step="0.01"
                      placeholder={t.amount}
                      value={row.amount}
                      onChange={(e) => {
                        const next = [...bulkRows];
                        next[i] = { ...row, amount: e.target.value };
                        setBulkRows(next);
                      }}
                      className="sm:col-span-2 px-2.5 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs font-mono text-slate-900 dark:text-white"
                    />
                    <select
                      value={row.category}
                      onChange={(e) => {
                        const next = [...bulkRows];
                        next[i] = { ...row, category: e.target.value };
                        setBulkRows(next);
                      }}
                      className="sm:col-span-2 px-2 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    >
                      {EXPENSE_CATEGORIES.map((c) => (
                        <option key={c} value={c}>{c}</option>
                      ))}
                    </select>
                    <select
                      value={row.paymentMethod}
                      onChange={(e) => {
                        const next = [...bulkRows];
                        next[i] = { ...row, paymentMethod: e.target.value };
                        setBulkRows(next);
                      }}
                      className="sm:col-span-2 px-2 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    >
                      {PAYMENT_METHODS.map((m) => (
                        <option key={m} value={m}>{m}</option>
                      ))}
                    </select>
                    <input
                      type="date"
                      value={row.date}
                      onChange={(e) => {
                        const next = [...bulkRows];
                        next[i] = { ...row, date: e.target.value };
                        setBulkRows(next);
                      }}
                      className="sm:col-span-2 px-2 py-2 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      onClick={() => setBulkRows(bulkRows.filter((_, idx) => idx !== i))}
                      disabled={bulkRows.length === 1}
                      className="sm:col-span-1 p-2 rounded-md text-slate-500 hover:text-red-700 disabled:opacity-40 flex justify-center cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                ))}
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setBulkRows([...bulkRows, emptyRow()])}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  <Plus className="w-4 h-4" /> {t.addRow}
                </button>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowBulk(false)}
                    className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
                  >
                    {t.cancel}
                  </button>
                  <button
                    type="submit"
                    disabled={saving}
                    className="px-5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-sm font-medium disabled:opacity-60 cursor-pointer"
                  >
                    {saving ? '...' : t.saveAll}
                  </button>
                </div>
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
