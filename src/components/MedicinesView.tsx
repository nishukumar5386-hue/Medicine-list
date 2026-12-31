import React, { useMemo, useState } from 'react';
import {
  Download,
  ExternalLink,
  Grid3X3,
  List,
  Pencil,
  Pill,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import {
  createMedicine,
  deleteMedicine,
  updateMedicine,
  uploadUserFile,
} from '../lib/firestoreService';
import {
  exportToCSV,
  exportToExcel,
  exportToPDF,
  formatCurrency,
  formatDate,
  getExpiryStatus,
  getStockStatus,
} from '../lib/format';
import { getDict } from '../lib/i18n';
import { todayISO } from '../lib/validation';
import {
  DEFAULT_MEDICINE_CATEGORIES,
  MEDICINE_TYPES,
  MEDICINE_UNITS,
  type MedicineBatchRecord,
  type MedicineCategory,
  type MedicineRecord,
  type UserSettings,
} from '../types/models';

interface MedicinesViewProps {
  uid: string;
  medicines: MedicineRecord[];
  batches: MedicineBatchRecord[];
  categories: MedicineCategory[];
  settings: UserSettings;
  globalSearch: string;
  initialCategory?: string;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type SortKey =
  | 'name_asc'
  | 'name_desc'
  | 'newest'
  | 'oldest'
  | 'expiry'
  | 'qty_desc'
  | 'qty_asc'
  | 'cost_desc'
  | 'sell_desc';

export const MedicinesView: React.FC<MedicinesViewProps> = ({
  uid,
  medicines,
  batches,
  categories,
  settings,
  globalSearch,
  initialCategory = 'all',
  onNotify,
}) => {
  const t = getDict(settings.language);
  const [viewMode, setViewMode] = useState<'list' | 'grid'>('list');
  const [search, setSearch] = useState('');
  const [catFilter, setCatFilter] = useState(initialCategory);
  const [expiryFilter, setExpiryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all');
  const [typeFilter, setTypeFilter] = useState('all');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [purchaseDateFilter, setPurchaseDateFilter] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('name_asc');
  const [showForm, setShowForm] = useState(false);
  const [editing, setEditing] = useState<MedicineRecord | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<MedicineRecord | null>(null);
  const [saving, setSaving] = useState(false);
  const [imageFile, setImageFile] = useState<File | null>(null);
  const [docFile, setDocFile] = useState<File | null>(null);

  const categoryOptions = useMemo(() => {
    const names = categories.length
      ? categories.map((c) => c.name)
      : [...DEFAULT_MEDICINE_CATEGORIES];
    return Array.from(new Set(names));
  }, [categories]);

  const supplierOptions = useMemo(() => {
    return Array.from(
      new Set(medicines.map((m) => m.supplierName?.trim()).filter(Boolean) as string[]),
    ).sort();
  }, [medicines]);

  const maxAlertDay = Math.max(
    ...(settings.expiryAlertDays.length ? settings.expiryAlertDays : [30]),
    settings.customAlertDays || 0,
  );

  const emptyForm = () => ({
    name: '',
    brand: '',
    genericName: '',
    category: categoryOptions[0] || 'Tablets',
    medicineType: 'Allopathic',
    batchNumber: '',
    numItems: '1',
    quantity: '',
    unit: 'Strip',
    size: '',
    weight: '',
    purchaseDate: todayISO(),
    mfgDate: '',
    expiryDate: '',
    costPrice: '',
    sellingPrice: '',
    supplierName: '',
    rackLocation: '',
    imageUrl: '',
    documentUrl: '',
    documentName: '',
    description: '',
    lowStockThreshold: String(settings.lowStockThreshold ?? 10),
  });

  const [form, setForm] = useState(emptyForm);

  const activeQuery = (search || globalSearch).trim().toLowerCase();

  const filtered = useMemo(() => {
    const list = medicines.filter((m) => {
      if (catFilter !== 'all' && m.category !== catFilter) return false;
      if (typeFilter !== 'all' && m.medicineType !== typeFilter) return false;
      if (supplierFilter !== 'all' && m.supplierName !== supplierFilter) return false;
      if (purchaseDateFilter && m.purchaseDate !== purchaseDateFilter) return false;

      const ex = getExpiryStatus(m.expiryDate, maxAlertDay);
      if (expiryFilter === 'expired' && ex.status !== 'expired') return false;
      if (expiryFilter === 'soon' && ex.status !== 'expiring_soon') return false;
      if (expiryFilter === 'valid' && ex.status !== 'valid') return false;

      const st = getStockStatus(m.quantity, m.lowStockThreshold ?? settings.lowStockThreshold);
      if (stockFilter === 'low' && st !== 'low_stock') return false;
      if (stockFilter === 'out' && st !== 'out_of_stock') return false;
      if (stockFilter === 'in' && st !== 'in_stock') return false;

      if (activeQuery) {
        const hay = `${m.name} ${m.brand || ''} ${m.genericName || ''} ${m.batchNumber} ${m.category} ${m.expiryDate} ${m.supplierName || ''}`.toLowerCase();
        if (!hay.includes(activeQuery)) return false;
      }
      return true;
    });

    list.sort((a, b) => {
      switch (sortBy) {
        case 'name_asc':
          return a.name.localeCompare(b.name);
        case 'name_desc':
          return b.name.localeCompare(a.name);
        case 'newest':
          return (b.createdAt?.toMillis() || 0) - (a.createdAt?.toMillis() || 0);
        case 'oldest':
          return (a.createdAt?.toMillis() || 0) - (b.createdAt?.toMillis() || 0);
        case 'expiry':
          return (a.expiryDate || '').localeCompare(b.expiryDate || '');
        case 'qty_desc':
          return b.quantity - a.quantity;
        case 'qty_asc':
          return a.quantity - b.quantity;
        case 'cost_desc':
          return b.costPrice - a.costPrice;
        case 'sell_desc':
          return b.sellingPrice - a.sellingPrice;
        default:
          return 0;
      }
    });
    return list;
  }, [
    medicines,
    catFilter,
    typeFilter,
    supplierFilter,
    purchaseDateFilter,
    expiryFilter,
    stockFilter,
    activeQuery,
    sortBy,
    maxAlertDay,
    settings.lowStockThreshold,
  ]);

  const fmt = (n: number) => formatCurrency(n, settings.currency);

  const openAdd = () => {
    setEditing(null);
    setImageFile(null);
    setDocFile(null);
    setForm(emptyForm());
    setShowForm(true);
  };

  const openEdit = (m: MedicineRecord) => {
    setEditing(m);
    setImageFile(null);
    setDocFile(null);
    setForm({
      name: m.name,
      brand: m.brand || '',
      genericName: m.genericName || '',
      category: m.category,
      medicineType: m.medicineType || 'Allopathic',
      batchNumber: m.batchNumber,
      numItems: String(m.numItems),
      quantity: String(m.quantity),
      unit: m.unit,
      size: m.size || '',
      weight: m.weight || '',
      purchaseDate: m.purchaseDate || '',
      mfgDate: m.mfgDate || '',
      expiryDate: m.expiryDate,
      costPrice: String(m.costPrice),
      sellingPrice: String(m.sellingPrice),
      supplierName: m.supplierName || '',
      rackLocation: m.rackLocation || '',
      imageUrl: m.imageUrl || '',
      documentUrl: m.documentUrl || '',
      documentName: m.documentName || '',
      description: m.description || '',
      lowStockThreshold: String(m.lowStockThreshold ?? settings.lowStockThreshold),
    });
    setShowForm(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!form.name.trim() || !form.batchNumber.trim() || !form.expiryDate) {
      onNotify('Medicine name, batch number, and expiry date are required.', 'error');
      return;
    }
    setSaving(true);
    try {
      let imageUrl = form.imageUrl;
      let documentUrl = form.documentUrl;
      let documentName = form.documentName;
      let uploadedAt = editing?.uploadedAt || '';

      if (imageFile) {
        try {
          const up = await uploadUserFile(uid, 'medicines', imageFile);
          imageUrl = up.url;
          uploadedAt = new Date().toISOString();
        } catch {
          onNotify('Image upload requires Firebase Storage enabled. Saving without image.', 'error');
        }
      }
      if (docFile) {
        try {
          const up = await uploadUserFile(uid, 'documents', docFile);
          documentUrl = up.url;
          documentName = up.name;
          uploadedAt = new Date().toISOString();
        } catch {
          onNotify('Document upload requires Firebase Storage enabled. Saving without document.', 'error');
        }
      }

      const payload = {
        name: form.name,
        brand: form.brand,
        genericName: form.genericName,
        category: form.category,
        medicineType: form.medicineType,
        batchNumber: form.batchNumber,
        numItems: Number(form.numItems || 1),
        quantity: Number(form.quantity || 0),
        unit: form.unit,
        size: form.size,
        weight: form.weight,
        purchaseDate: form.purchaseDate,
        mfgDate: form.mfgDate,
        expiryDate: form.expiryDate,
        costPrice: Number(form.costPrice || 0),
        sellingPrice: Number(form.sellingPrice || 0),
        supplierName: form.supplierName,
        rackLocation: form.rackLocation,
        imageUrl,
        documentUrl,
        documentName,
        description: form.description,
        lowStockThreshold: Number(form.lowStockThreshold || settings.lowStockThreshold),
        uploadedAt,
      };

      if (editing) {
        await updateMedicine(uid, editing.id, payload);
        onNotify('Medicine updated.');
      } else {
        await createMedicine(uid, payload);
        onNotify('Medicine added with initial batch.');
      }
      setShowForm(false);
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Failed to save medicine.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      const relatedBatchIds = batches
        .filter((b) => b.medicineId === deleteTarget.id)
        .map((b) => b.id);
      await deleteMedicine(uid, deleteTarget.id, relatedBatchIds);
      setDeleteTarget(null);
      onNotify('Medicine deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const headers = [
    t.medicineName,
    t.brandName,
    t.genericName,
    t.category,
    t.batchNumber,
    t.quantity,
    t.unit,
    t.expiryDate,
    t.costPrice,
    t.sellingPrice,
    t.supplierName,
  ];
  const exportRows = filtered.map((m) => [
    m.name,
    m.brand || '',
    m.genericName || '',
    m.category,
    m.batchNumber,
    m.quantity,
    m.unit,
    formatDate(m.expiryDate, settings.dateFormat),
    m.costPrice,
    m.sellingPrice,
    m.supplierName || '',
  ]);

  const totalPurchaseVal = Number(form.quantity || 0) * Number(form.costPrice || 0);
  const totalSellingVal = Number(form.quantity || 0) * Number(form.sellingPrice || 0);

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.navMedicines}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 tabular-nums">
            {filtered.length} {t.itemsCount} · {t.totalMedicineQty}:{' '}
            {filtered.reduce((s, m) => s + m.quantity, 0)}
          </p>
        </div>
        <div className="flex items-center gap-2">
          <div className="inline-flex rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#111C30] p-0.5">
            <button
              type="button"
              onClick={() => setViewMode('list')}
              aria-label={t.listView}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                viewMode === 'list'
                  ? 'bg-[#0F2A4A] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <List className="w-3.5 h-3.5" /> {t.listView}
            </button>
            <button
              type="button"
              onClick={() => setViewMode('grid')}
              aria-label={t.gridView}
              className={`px-2.5 py-1.5 rounded-md text-xs font-medium inline-flex items-center gap-1 cursor-pointer ${
                viewMode === 'grid'
                  ? 'bg-[#0F2A4A] text-white'
                  : 'text-slate-600 dark:text-slate-300'
              }`}
            >
              <Grid3X3 className="w-3.5 h-3.5" /> {t.gridView}
            </button>
          </div>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium min-h-[40px] whitespace-nowrap cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addMedicine}</span>
          </button>
        </div>
      </div>

      {/* Filters & Sorting */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
          <div className="relative sm:col-span-2">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={`${t.searchPlaceholder}`}
              className="w-full pl-9 pr-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[40px]"
            />
          </div>
          <select
            value={catFilter}
            onChange={(e) => setCatFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[40px]"
          >
            <option value="all">{t.all} {t.category}</option>
            {categoryOptions.map((c) => (
              <option key={c} value={c}>{c}</option>
            ))}
          </select>
          <select
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortKey)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-sm text-slate-900 dark:text-white min-h-[40px]"
          >
            <option value="name_asc">Name A–Z</option>
            <option value="name_desc">Name Z–A</option>
            <option value="newest">Newest Added</option>
            <option value="oldest">Oldest Added</option>
            <option value="expiry">Expiry Date</option>
            <option value="qty_desc">Highest Quantity</option>
            <option value="qty_asc">Lowest Quantity</option>
            <option value="cost_desc">Cost Price (High–Low)</option>
            <option value="sell_desc">Selling Price (High–Low)</option>
          </select>
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2.5">
          <select
            value={expiryFilter}
            onChange={(e) => setExpiryFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">Expiry: {t.all}</option>
            <option value="expired">{t.expired}</option>
            <option value="soon">{t.expiringSoon}</option>
            <option value="valid">Valid</option>
          </select>
          <select
            value={stockFilter}
            onChange={(e) => setStockFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">Stock: {t.all}</option>
            <option value="in">{t.inStock}</option>
            <option value="low">{t.lowStock}</option>
            <option value="out">{t.outOfStock}</option>
          </select>
          <select
            value={typeFilter}
            onChange={(e) => setTypeFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">Type: {t.all}</option>
            {MEDICINE_TYPES.map((mt) => (
              <option key={mt} value={mt}>{mt}</option>
            ))}
          </select>
          <select
            value={supplierFilter}
            onChange={(e) => setSupplierFilter(e.target.value)}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
          >
            <option value="all">Supplier: {t.all}</option>
            {supplierOptions.map((s) => (
              <option key={s} value={s}>{s}</option>
            ))}
          </select>
          <input
            type="date"
            value={purchaseDateFilter}
            onChange={(e) => setPurchaseDateFilter(e.target.value)}
            aria-label={t.purchaseDate}
            className="px-3 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs text-slate-900 dark:text-white"
          />
        </div>
        <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
          <button
            type="button"
            onClick={() => {
              setSearch('');
              setCatFilter('all');
              setExpiryFilter('all');
              setStockFilter('all');
              setTypeFilter('all');
              setSupplierFilter('all');
              setPurchaseDateFilter('');
            }}
            className="text-xs text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white cursor-pointer"
          >
            {t.resetFilters}
          </button>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => exportToCSV('medicines', headers, exportRows)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> {t.exportCSV}
            </button>
            <button
              type="button"
              onClick={() => exportToExcel('medicines', 'Medicines', headers, exportRows)}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> {t.exportExcel}
            </button>
            <button
              type="button"
              onClick={() =>
                exportToPDF('medicines', t.navMedicines, `Exported ${formatDate(todayISO(), settings.dateFormat)}`, headers, exportRows)
              }
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-md border border-slate-200 dark:border-slate-700 text-xs font-medium text-slate-700 dark:text-slate-200 cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" /> {t.exportPDF}
            </button>
          </div>
        </div>
      </div>

      {/* Empty State */}
      {filtered.length === 0 ? (
        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 py-14 text-center space-y-3">
          <Pill className="w-8 h-8 mx-auto text-slate-400" />
          <p className="text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
          <button
            type="button"
            onClick={openAdd}
            className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#15803D] text-white text-xs font-medium cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addMedicine}</span>
          </button>
        </div>
      ) : viewMode === 'list' ? (
        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 overflow-hidden">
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
                  <th className="py-3 px-4 font-medium text-right">{t.actions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {filtered.map((m) => {
                  const ex = getExpiryStatus(m.expiryDate, maxAlertDay);
                  const st = getStockStatus(m.quantity, m.lowStockThreshold ?? settings.lowStockThreshold);
                  return (
                    <tr
                      key={m.id}
                      className={
                        ex.status === 'expired'
                          ? 'bg-red-50/40 dark:bg-red-950/20'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }
                    >
                      <td className="py-3 px-4">
                        <div className="flex items-center gap-3">
                          {m.imageUrl ? (
                            <img
                              src={m.imageUrl}
                              alt={m.name}
                              referrerPolicy="no-referrer"
                              className="w-9 h-9 rounded-lg object-cover border border-slate-200 dark:border-slate-700 shrink-0"
                            />
                          ) : (
                            <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-800 text-[#0F2A4A] dark:text-blue-300 flex items-center justify-center shrink-0">
                              <Pill className="w-4 h-4" />
                            </div>
                          )}
                          <div className="min-w-0">
                            <p className="font-medium text-slate-900 dark:text-white truncate">{m.name}</p>
                            <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                              {m.category}
                              {m.brand ? ` · ${m.brand}` : ''}
                              {m.genericName ? ` · ${m.genericName}` : ''}
                            </p>
                          </div>
                        </div>
                      </td>
                      <td className="py-3 px-4 text-xs font-mono text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {m.batchNumber}
                        {m.rackLocation ? ` · ${m.rackLocation}` : ''}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <p className="font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                          {m.quantity} {m.unit}
                        </p>
                        {st === 'out_of_stock' && (
                          <p className="text-[11px] font-medium text-red-700 dark:text-red-400">{t.outOfStock}</p>
                        )}
                        {st === 'low_stock' && (
                          <p className="text-[11px] font-medium text-amber-700 dark:text-amber-400">{t.lowStock}</p>
                        )}
                      </td>
                      <td className="py-3 px-4 whitespace-nowrap">
                        <p className="font-mono tabular-nums text-xs text-slate-700 dark:text-slate-300">
                          {formatDate(m.expiryDate, settings.dateFormat)}
                        </p>
                        <p
                          className={`text-[11px] font-medium ${
                            ex.status === 'expired'
                              ? 'text-red-700 dark:text-red-400'
                              : ex.status === 'expiring_soon'
                                ? 'text-amber-700 dark:text-amber-400'
                                : 'text-[#15803D] dark:text-[#4ADE80]'
                          }`}
                        >
                          {ex.status === 'expired'
                            ? `${t.expired} · ${t.excludedFromSale}`
                            : ex.status === 'expiring_soon'
                              ? `${ex.daysLeft} ${t.daysLeft}`
                              : `${ex.daysLeft} ${t.daysLeft}`}
                        </p>
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums text-slate-700 dark:text-slate-300 whitespace-nowrap">
                        {fmt(m.costPrice)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#15803D] dark:text-[#4ADE80] whitespace-nowrap">
                        {fmt(m.sellingPrice)}
                      </td>
                      <td className="py-3 px-4 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-1">
                          {m.documentUrl && (
                            <a
                              href={m.documentUrl}
                              target="_blank"
                              rel="noreferrer"
                              aria-label={t.billDocument}
                              className="p-2 rounded-lg text-slate-500 hover:text-[#0F2A4A] hover:bg-slate-100 dark:hover:bg-slate-800"
                            >
                              <ExternalLink className="w-4 h-4" />
                            </a>
                          )}
                          <button
                            type="button"
                            onClick={() => openEdit(m)}
                            aria-label={t.edit}
                            className="p-2 rounded-lg text-slate-500 hover:text-[#0F2A4A] hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeleteTarget(m)}
                            aria-label={t.delete}
                            className="p-2 rounded-lg text-slate-500 hover:text-red-700 hover:bg-red-50 dark:hover:bg-red-950/50 cursor-pointer"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {filtered.map((m) => {
            const ex = getExpiryStatus(m.expiryDate, maxAlertDay);
            const st = getStockStatus(m.quantity, m.lowStockThreshold ?? settings.lowStockThreshold);
            return (
              <div
                key={m.id}
                className={`rounded-xl border p-4 flex flex-col justify-between bg-white dark:bg-[#111C30] ${
                  ex.status === 'expired'
                    ? 'border-red-300 dark:border-red-900'
                    : 'border-slate-200 dark:border-slate-800'
                }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <h3 className="font-semibold text-slate-900 dark:text-white truncate">{m.name}</h3>
                      <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                        {m.category}
                        {m.brand ? ` · ${m.brand}` : ''}
                      </p>
                    </div>
                    <span
                      className={`text-xs font-semibold shrink-0 ${
                        ex.status === 'expired'
                          ? 'text-red-700 dark:text-red-400'
                          : ex.status === 'expiring_soon'
                            ? 'text-amber-700 dark:text-amber-400'
                            : 'text-[#15803D] dark:text-[#4ADE80]'
                      }`}
                    >
                      {ex.status === 'expired' ? t.expired : `${ex.daysLeft}d`}
                    </span>
                  </div>
                  <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 grid grid-cols-2 gap-y-2 text-xs">
                    <div>
                      <span className="text-slate-400 block">{t.batchNumber}</span>
                      <span className="font-mono text-slate-800 dark:text-slate-200">{m.batchNumber}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{t.quantity}</span>
                      <span
                        className={`font-mono font-semibold tabular-nums ${
                          st === 'out_of_stock'
                            ? 'text-red-700 dark:text-red-400'
                            : st === 'low_stock'
                              ? 'text-amber-700 dark:text-amber-400'
                              : 'text-slate-900 dark:text-white'
                        }`}
                      >
                        {m.quantity} {m.unit}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{t.costPrice}</span>
                      <span className="font-mono tabular-nums text-slate-800 dark:text-slate-200">{fmt(m.costPrice)}</span>
                    </div>
                    <div>
                      <span className="text-slate-400 block">{t.sellingPrice}</span>
                      <span className="font-mono tabular-nums font-semibold text-[#15803D] dark:text-[#4ADE80]">
                        {fmt(m.sellingPrice)}
                      </span>
                    </div>
                  </div>
                </div>
                <div className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs">
                  <span className="text-slate-500 dark:text-slate-400 font-mono">
                    {formatDate(m.expiryDate, settings.dateFormat)}
                  </span>
                  <div className="inline-flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => openEdit(m)}
                      className="px-2.5 py-1 rounded-md text-[#0F2A4A] dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800 font-medium cursor-pointer"
                    >
                      {t.edit}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(m)}
                      className="px-2.5 py-1 rounded-md text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/50 font-medium cursor-pointer"
                    >
                      {t.delete}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Add / Edit Medicine Modal */}
      {showForm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-3xl rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 shadow-xl my-6 max-h-[90vh] flex flex-col">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div>
                <h2 className="text-base font-semibold text-slate-900 dark:text-white">
                  {editing ? t.editMedicine : t.addMedicine}
                </h2>
                <p className="text-xs text-slate-500 dark:text-slate-400">{t.autoIdNote}</p>
              </div>
              <button
                type="button"
                onClick={() => setShowForm(false)}
                className="p-1.5 rounded-lg text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSave} className="p-6 space-y-4 overflow-y-auto">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.medicineName} *
                  </label>
                  <input
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.brandName}
                  </label>
                  <input
                    value={form.brand}
                    onChange={(e) => setForm({ ...form, brand: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.genericName}
                  </label>
                  <input
                    value={form.genericName}
                    onChange={(e) => setForm({ ...form, genericName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.category} *
                  </label>
                  <select
                    value={form.category}
                    onChange={(e) => setForm({ ...form, category: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    {categoryOptions.map((c) => (
                      <option key={c} value={c}>{c}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.medicineType}
                  </label>
                  <select
                    value={form.medicineType}
                    onChange={(e) => setForm({ ...form, medicineType: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    {MEDICINE_TYPES.map((mt) => (
                      <option key={mt} value={mt}>{mt}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.batchNumber} *
                  </label>
                  <input
                    required
                    value={form.batchNumber}
                    onChange={(e) => setForm({ ...form, batchNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.numItems}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.numItems}
                    onChange={(e) => setForm({ ...form, numItems: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.quantity} *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="any"
                    value={form.quantity}
                    onChange={(e) => setForm({ ...form, quantity: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.unit}
                  </label>
                  <select
                    value={form.unit}
                    onChange={(e) => setForm({ ...form, unit: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  >
                    {MEDICINE_UNITS.map((u) => (
                      <option key={u} value={u}>{u}</option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.size}
                  </label>
                  <input
                    value={form.size}
                    onChange={(e) => setForm({ ...form, size: e.target.value })}
                    placeholder="e.g. 100ml"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.weight}
                  </label>
                  <input
                    value={form.weight}
                    onChange={(e) => setForm({ ...form, weight: e.target.value })}
                    placeholder="e.g. 500mg"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.purchaseDate}
                  </label>
                  <input
                    type="date"
                    value={form.purchaseDate}
                    onChange={(e) => setForm({ ...form, purchaseDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.mfgDate}
                  </label>
                  <input
                    type="date"
                    value={form.mfgDate}
                    onChange={(e) => setForm({ ...form, mfgDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.expiryDate} *
                  </label>
                  <input
                    type="date"
                    required
                    value={form.expiryDate}
                    onChange={(e) => setForm({ ...form, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.costPrice} *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={form.costPrice}
                    onChange={(e) => setForm({ ...form, costPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.sellingPrice} *
                  </label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={form.sellingPrice}
                    onChange={(e) => setForm({ ...form, sellingPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.supplierName}
                  </label>
                  <input
                    value={form.supplierName}
                    onChange={(e) => setForm({ ...form, supplierName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.rackLocation}
                  </label>
                  <input
                    value={form.rackLocation}
                    onChange={(e) => setForm({ ...form, rackLocation: e.target.value })}
                    placeholder="e.g. Rack A2"
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                  />
                </div>
              </div>

              <div className="flex flex-wrap gap-6 py-2.5 px-4 rounded-lg bg-slate-50 dark:bg-slate-900/60 border border-slate-200 dark:border-slate-800 text-xs">
                <span>
                  {t.totalPurchaseValue}:{' '}
                  <strong className="font-mono tabular-nums text-slate-900 dark:text-white">
                    {fmt(totalPurchaseVal)}
                  </strong>
                </span>
                <span>
                  {t.totalSalesValue}:{' '}
                  <strong className="font-mono tabular-nums text-[#15803D] dark:text-[#4ADE80]">
                    {fmt(totalSellingVal)}
                  </strong>
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.lowStockThreshold}
                  </label>
                  <input
                    type="number"
                    min="0"
                    value={form.lowStockThreshold}
                    onChange={(e) => setForm({ ...form, lowStockThreshold: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono text-slate-900 dark:text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.medicineImage}
                  </label>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer truncate">
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{imageFile ? imageFile.name : 'Upload image'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={(e) => setImageFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.billDocument}
                  </label>
                  <label className="flex items-center gap-2 px-3 py-2 rounded-lg border border-dashed border-slate-300 dark:border-slate-700 text-xs text-slate-600 dark:text-slate-300 cursor-pointer truncate">
                    <Upload className="w-3.5 h-3.5 shrink-0" />
                    <span className="truncate">{docFile ? docFile.name : form.documentName || 'Upload bill'}</span>
                    <input
                      type="file"
                      accept="image/*,application/pdf"
                      className="hidden"
                      onChange={(e) => setDocFile(e.target.files?.[0] || null)}
                    />
                  </label>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                  {t.description}
                </label>
                <textarea
                  rows={2}
                  value={form.description}
                  onChange={(e) => setForm({ ...form, description: e.target.value })}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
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
