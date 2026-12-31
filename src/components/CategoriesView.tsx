import React, { useMemo, useState } from 'react';
import { ArrowLeft, FolderOpen, Pencil, Plus, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import {
  createMedicineCategory,
  deleteMedicineCategory,
  seedDefaultMedicineCategories,
  updateMedicineCategory,
} from '../lib/firestoreService';
import { formatCurrency, formatDate, getExpiryStatus } from '../lib/format';
import { getDict } from '../lib/i18n';
import type { MedicineCategory, MedicineRecord, UserSettings } from '../types/models';

interface CategoriesViewProps {
  uid: string;
  categories: MedicineCategory[];
  medicines: MedicineRecord[];
  settings: UserSettings;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

export const CategoriesView: React.FC<CategoriesViewProps> = ({
  uid,
  categories,
  medicines,
  settings,
  onNotify,
}) => {
  const t = getDict(settings.language);
  const [selectedCat, setSelectedCat] = useState<string | null>(null);
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MedicineCategory | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MedicineCategory | null>(null);
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [saving, setSaving] = useState(false);

  const maxAlertDay = Math.max(
    ...(settings.expiryAlertDays.length ? settings.expiryAlertDays : [30]),
    settings.customAlertDays || 0,
  );

  const countByCat = useMemo(() => {
    const map = new Map<string, { items: number; qty: number; value: number }>();
    for (const m of medicines) {
      const prev = map.get(m.category) || { items: 0, qty: 0, value: 0 };
      map.set(m.category, {
        items: prev.items + 1,
        qty: prev.qty + m.quantity,
        value: prev.value + m.quantity * m.costPrice,
      });
    }
    return map;
  }, [medicines]);

  const selectedMeds = useMemo(
    () => (selectedCat ? medicines.filter((m) => m.category === selectedCat) : []),
    [selectedCat, medicines],
  );

  const fmt = (n: number) => formatCurrency(n, settings.currency);

  const openAdd = () => {
    setEditing(null);
    setName('');
    setDescription('');
    setShowForm(true);
  };

  const openEdit = (cat: MedicineCategory) => {
    setEditing(cat);
    setName(cat.name);
    setDescription(cat.description || '');
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSaving(true);
    try {
      if (editing) {
        await updateMedicineCategory(uid, editing.id, name, description);
        onNotify('Category updated.');
      } else {
        await createMedicineCategory(uid, name, description);
        onNotify('Category created.');
      }
      setShowForm(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Save failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleSeedDefaults = async () => {
    setSaving(true);
    try {
      await seedDefaultMedicineCategories(uid);
      onNotify('Default categories loaded.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Seed failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      await deleteMedicineCategory(uid, deleteTarget.id);
      setDeleteTarget(null);
      onNotify('Category deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  if (selectedCat) {
    return (
      <div className="space-y-5">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => setSelectedCat(null)}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C30] text-slate-700 dark:text-slate-200 hover:bg-slate-50 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div>
            <h1 className="text-xl font-bold text-slate-900 dark:text-white">{selectedCat}</h1>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              {selectedMeds.length} {t.itemsCount}
            </p>
          </div>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 overflow-hidden">
          {selectedMeds.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">{t.medicineName}</th>
                    <th className="py-3 px-4 font-medium">{t.batchNumber}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.quantity}</th>
                    <th className="py-3 px-4 font-medium">{t.expiryDate}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.costPrice}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.sellingPrice}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {selectedMeds.map((m) => {
                    const ex = getExpiryStatus(m.expiryDate, maxAlertDay);
                    return (
                      <tr key={m.id}>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{m.name}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">{m.batchNumber}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-900 dark:text-white">
                          {m.quantity} {m.unit}
                        </td>
                        <td className={`py-3 px-4 font-mono text-xs ${ex.status === 'expired' ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-slate-600 dark:text-slate-300'}`}>
                          {formatDate(m.expiryDate, settings.dateFormat)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300">
                          {fmt(m.costPrice)}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#15803D] dark:text-[#4ADE80]">
                          {fmt(m.sellingPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.navCategories}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {categories.length} categories
          </p>
        </div>
        <div className="flex items-center gap-2">
          {categories.length === 0 && (
            <button
              type="button"
              onClick={handleSeedDefaults}
              disabled={saving}
              className="px-3.5 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C30] text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
            >
              {t.seedDefaultCategories}
            </button>
          )}
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#0F2A4A] hover:bg-[#173A63] text-white text-xs font-medium min-h-[40px] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addCategory}</span>
          </button>
        </div>
      </div>

      {categories.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 py-14 text-center space-y-3">
          <FolderOpen className="w-8 h-8 mx-auto text-slate-400" />
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
          <button
            type="button"
            onClick={handleSeedDefaults}
            disabled={saving}
            className="px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-medium cursor-pointer"
          >
            {t.seedDefaultCategories}
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {categories.map((cat) => {
            const stats = countByCat.get(cat.name) || { items: 0, qty: 0, value: 0 };
            return (
              <div
                key={cat.id}
                className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between"
              >
                <button
                  type="button"
                  onClick={() => setSelectedCat(cat.name)}
                  className="text-left cursor-pointer group"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="font-semibold text-slate-900 dark:text-white group-hover:text-[#0F2A4A] dark:group-hover:text-blue-400">
                      {cat.name}
                    </h3>
                    <FolderOpen className="w-4 h-4 text-slate-400" />
                  </div>
                  {cat.description && (
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                      {cat.description}
                    </p>
                  )}
                  <div className="mt-3 flex items-center gap-3 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                    <span>{stats.items} {t.itemsCount}</span>
                    <span aria-hidden="true">·</span>
                    <span>{stats.qty} qty</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{fmt(stats.value)}</span>
                  </div>
                </button>
                <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-1">
                  <button
                    type="button"
                    onClick={() => openEdit(cat)}
                    aria-label={t.edit}
                    className="p-1.5 rounded-md text-slate-500 hover:text-[#0F2A4A] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                  >
                    <Pencil className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeleteTarget(cat)}
                    aria-label={t.delete}
                    className="p-1.5 rounded-md text-slate-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4">
          <div className="w-full max-w-md rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 shadow-xl">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                {editing ? t.editCategory : t.addCategory}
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
                  {t.categoryName} *
                </label>
                <input
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.description}
                </label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div className="flex justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowForm(false)}
                  className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm text-slate-700 dark:text-slate-200 cursor-pointer"
                >
                  {t.cancel}
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-5 py-2 rounded-lg bg-[#0F2A4A] text-white text-sm font-medium cursor-pointer"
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
        message={`${t.deleteWarning} (${deleteTarget?.name || ''})`}
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
