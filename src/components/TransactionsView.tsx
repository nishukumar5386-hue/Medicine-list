import React, { useMemo, useState } from 'react';
import { Plus, Trash2, X } from 'lucide-react';
import { ConfirmDialog } from './ConfirmDialog';
import {
  deletePurchase,
  deleteSale,
  recordPurchase,
  recordSale,
} from '../lib/firestoreService';
import { formatCurrency, formatDate, getExpiryStatus } from '../lib/format';
import { getDict } from '../lib/i18n';
import { todayISO } from '../lib/validation';
import type {
  MedicineBatchRecord,
  MedicineRecord,
  PurchaseRecord,
  SaleRecord,
  SupplierRecord,
  UserSettings,
} from '../types/models';

interface TransactionsViewProps {
  uid: string;
  medicines: MedicineRecord[];
  batches: MedicineBatchRecord[];
  purchases: PurchaseRecord[];
  sales: SaleRecord[];
  suppliers: SupplierRecord[];
  settings: UserSettings;
  onNotify: (msg: string, type?: 'success' | 'error') => void;
}

type Tab = 'sales' | 'purchases' | 'batches';

export const TransactionsView: React.FC<TransactionsViewProps> = ({
  uid,
  medicines,
  batches,
  purchases,
  sales,
  suppliers,
  settings,
  onNotify,
}) => {
  const t = getDict(settings.language);
  const [tab, setTab] = useState<Tab>('sales');
  const [showPurchaseModal, setShowPurchaseModal] = useState(false);
  const [showSaleModal, setShowSaleModal] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{ kind: 'purchase' | 'sale'; id: string; label: string } | null>(null);
  const [saving, setSaving] = useState(false);

  const [purchaseForm, setPurchaseForm] = useState({
    medicineId: '',
    supplierName: '',
    batchNumber: '',
    quantity: '',
    costPrice: '',
    sellingPrice: '',
    purchaseDate: todayISO(),
    mfgDate: '',
    expiryDate: '',
    notes: '',
  });

  const [saleForm, setSaleForm] = useState({
    medicineId: '',
    batchId: '',
    quantitySold: '',
    sellingPrice: '',
    customerName: '',
    salesDate: todayISO(),
    notes: '',
  });

  const fmt = (n: number) => formatCurrency(n, settings.currency);

  const summary = useMemo(() => {
    const totalPurchase = purchases.reduce((s, p) => s + p.totalAmount, 0);
    const totalSales = sales.reduce((s, r) => s + r.totalAmount, 0);
    const grossProfit = sales.reduce((s, r) => s + r.profit, 0);
    const inventoryValue = medicines.reduce((s, m) => s + m.quantity * m.costPrice, 0);
    return { totalPurchase, totalSales, grossProfit, inventoryValue };
  }, [purchases, sales, medicines]);

  // Only allow selling non-expired medicines with stock > 0
  const sellableMedicines = useMemo(
    () =>
      medicines.filter((m) => {
        const ex = getExpiryStatus(m.expiryDate, 0);
        return ex.status !== 'expired' && m.quantity > 0;
      }),
    [medicines],
  );

  const selectedSaleMed = medicines.find((m) => m.id === saleForm.medicineId);
  const availableBatchesForSale = useMemo(() => {
    if (!saleForm.medicineId) return [];
    return batches.filter(
      (b) =>
        b.medicineId === saleForm.medicineId &&
        b.quantity > 0 &&
        getExpiryStatus(b.expiryDate, 0).status !== 'expired',
    );
  }, [batches, saleForm.medicineId]);
  const selectedSaleBatch = availableBatchesForSale.find((b) => b.id === saleForm.batchId);

  const handleOpenPurchase = () => {
    const first = medicines[0];
    setPurchaseForm({
      medicineId: first?.id || '',
      supplierName: first?.supplierName || suppliers[0]?.name || '',
      batchNumber: '',
      quantity: '',
      costPrice: first ? String(first.costPrice) : '',
      sellingPrice: first ? String(first.sellingPrice) : '',
      purchaseDate: todayISO(),
      mfgDate: '',
      expiryDate: '',
      notes: '',
    });
    setShowPurchaseModal(true);
  };

  const handleOpenSale = () => {
    const first = sellableMedicines[0];
    const firstBatch = first
      ? batches.find(
          (b) =>
            b.medicineId === first.id &&
            b.quantity > 0 &&
            getExpiryStatus(b.expiryDate, 0).status !== 'expired',
        )
      : undefined;
    setSaleForm({
      medicineId: first?.id || '',
      batchId: firstBatch?.id || '',
      quantitySold: '1',
      sellingPrice: first ? String(firstBatch?.sellingPrice ?? first.sellingPrice) : '',
      customerName: '',
      salesDate: todayISO(),
      notes: '',
    });
    setShowSaleModal(true);
  };

  const handleRecordPurchase = async (e: React.FormEvent) => {
    e.preventDefault();
    const med = medicines.find((m) => m.id === purchaseForm.medicineId);
    if (!med) {
      onNotify('Select a medicine first.', 'error');
      return;
    }
    const qty = Number(purchaseForm.quantity);
    if (!Number.isFinite(qty) || qty <= 0 || !purchaseForm.batchNumber.trim() || !purchaseForm.expiryDate) {
      onNotify('Provide valid batch, quantity, and expiry date.', 'error');
      return;
    }
    setSaving(true);
    try {
      await recordPurchase(
        uid,
        {
          medicine: med,
          supplierName: purchaseForm.supplierName,
          batchNumber: purchaseForm.batchNumber,
          quantity: qty,
          costPrice: Number(purchaseForm.costPrice || med.costPrice),
          sellingPrice: Number(purchaseForm.sellingPrice || med.sellingPrice),
          purchaseDate: purchaseForm.purchaseDate,
          mfgDate: purchaseForm.mfgDate,
          expiryDate: purchaseForm.expiryDate,
          notes: purchaseForm.notes,
        },
        batches,
      );
      setShowPurchaseModal(false);
      onNotify('Purchase recorded & stock updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Purchase failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleRecordSale = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedSaleMed) {
      onNotify('Select a valid non-expired medicine.', 'error');
      return;
    }
    if (getExpiryStatus(selectedSaleMed.expiryDate, 0).status === 'expired' && !selectedSaleBatch) {
      onNotify(t.cannotSellExpired, 'error');
      return;
    }
    const qty = Number(saleForm.quantitySold);
    const maxStock = selectedSaleBatch ? selectedSaleBatch.quantity : selectedSaleMed.quantity;
    if (!Number.isFinite(qty) || qty <= 0) {
      onNotify('Enter a valid quantity.', 'error');
      return;
    }
    if (qty > maxStock) {
      onNotify(`${t.insufficientStock} (${t.availableStock}: ${maxStock})`, 'error');
      return;
    }
    setSaving(true);
    try {
      await recordSale(uid, {
        medicine: selectedSaleMed,
        batch: selectedSaleBatch,
        quantitySold: qty,
        sellingPrice: Number(saleForm.sellingPrice || selectedSaleMed.sellingPrice),
        customerName: saleForm.customerName,
        salesDate: saleForm.salesDate,
        notes: saleForm.notes,
      });
      setShowSaleModal(false);
      onNotify('Sale recorded & stock updated.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Sale failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    setSaving(true);
    try {
      if (deleteTarget.kind === 'purchase') await deletePurchase(uid, deleteTarget.id);
      else await deleteSale(uid, deleteTarget.id);
      setDeleteTarget(null);
      onNotify('Transaction deleted.');
    } catch (err) {
      onNotify(err instanceof Error ? err.message : 'Delete failed.', 'error');
    } finally {
      setSaving(false);
    }
  };

  const maxAlertDay = Math.max(
    ...(settings.expiryAlertDays.length ? settings.expiryAlertDays : [30]),
    settings.customAlertDays || 0,
  );

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.navTransactions}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            {t.availableStock}: {sellableMedicines.length} medicines
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={handleOpenPurchase}
            disabled={medicines.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2A4A] hover:bg-[#173A63] text-white text-xs font-medium min-h-[40px] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.recordPurchase}</span>
          </button>
          <button
            type="button"
            onClick={handleOpenSale}
            disabled={sellableMedicines.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium min-h-[40px] disabled:opacity-50 cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.recordSale}</span>
          </button>
        </div>
      </div>

      {/* Summary KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="p-4 rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.totalPurchaseValue}</p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#0F2A4A] dark:text-blue-300">
            {fmt(summary.totalPurchase)}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.totalSalesValue}</p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-[#15803D] dark:text-[#4ADE80]">
            {fmt(summary.totalSales)}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.grossProfit}</p>
          <p className={`mt-1 text-lg font-bold font-mono tabular-nums ${summary.grossProfit >= 0 ? 'text-[#15803D] dark:text-[#4ADE80]' : 'text-red-700 dark:text-red-400'}`}>
            {fmt(summary.grossProfit)}
          </p>
        </div>
        <div className="p-4 rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800">
          <p className="text-xs text-slate-500 dark:text-slate-400">{t.currentInventoryValue}</p>
          <p className="mt-1 text-lg font-bold font-mono tabular-nums text-slate-900 dark:text-white">
            {fmt(summary.inventoryValue)}
          </p>
        </div>
      </div>

      {/* Tabs */}
      <div className="inline-flex rounded-lg bg-slate-200/70 dark:bg-slate-800 p-1">
        {(['sales', 'purchases', 'batches'] as Tab[]).map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setTab(k)}
            className={`px-4 py-1.5 rounded-md text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              tab === k
                ? 'bg-white dark:bg-[#111C30] text-slate-900 dark:text-white shadow-xs'
                : 'text-slate-600 dark:text-slate-400'
            }`}
          >
            {k === 'sales' ? t.sales : k === 'purchases' ? t.purchases : t.batches}
          </button>
        ))}
      </div>

      {/* Content */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {tab === 'sales' && (
          sales.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">{t.medicineName}</th>
                    <th className="py-3 px-4 font-medium">{t.batchNumber}</th>
                    <th className="py-3 px-4 font-medium">{t.date}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.quantitySold}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.totalAmount}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.profit}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[...sales].sort((a, b) => b.salesDate.localeCompare(a.salesDate)).map((s) => (
                    <tr key={s.id}>
                      <td className="py-3 px-4">
                        <p className="font-medium text-slate-900 dark:text-white">{s.medicineName}</p>
                        {s.customerName && <p className="text-xs text-slate-500 dark:text-slate-400">{s.customerName}</p>}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">{s.batchNumber || '—'}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {formatDate(s.salesDate, settings.dateFormat)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{s.quantitySold}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-slate-900 dark:text-white">
                        {fmt(s.totalAmount)}
                      </td>
                      <td className={`py-3 px-4 text-right font-mono tabular-nums font-semibold ${s.profit >= 0 ? 'text-[#15803D] dark:text-[#4ADE80]' : 'text-red-700 dark:text-red-400'}`}>
                        {fmt(s.profit)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'sale', id: s.id, label: s.medicineName })}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'purchases' && (
          purchases.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">{t.medicineName}</th>
                    <th className="py-3 px-4 font-medium">{t.supplierName}</th>
                    <th className="py-3 px-4 font-medium">{t.batchNumber}</th>
                    <th className="py-3 px-4 font-medium">{t.purchaseDate}</th>
                    <th className="py-3 px-4 font-medium">{t.expiryDate}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.quantity}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.totalAmount}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.actions}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[...purchases].sort((a, b) => b.purchaseDate.localeCompare(a.purchaseDate)).map((p) => (
                    <tr key={p.id}>
                      <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{p.medicineName}</td>
                      <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{p.supplierName || '—'}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">{p.batchNumber}</td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {formatDate(p.purchaseDate, settings.dateFormat)}
                      </td>
                      <td className="py-3 px-4 font-mono text-xs text-slate-600 dark:text-slate-300">
                        {formatDate(p.expiryDate, settings.dateFormat)}
                      </td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums">{p.quantity}</td>
                      <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold text-[#0F2A4A] dark:text-blue-300">
                        {fmt(p.totalAmount)}
                      </td>
                      <td className="py-3 px-4 text-right">
                        <button
                          type="button"
                          onClick={() => setDeleteTarget({ kind: 'purchase', id: p.id, label: p.medicineName })}
                          className="p-1.5 rounded-md text-slate-500 hover:text-red-700 cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" />
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )
        )}

        {tab === 'batches' && (
          batches.length === 0 ? (
            <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full text-sm text-left">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                  <tr>
                    <th className="py-3 px-4 font-medium">{t.medicineName}</th>
                    <th className="py-3 px-4 font-medium">{t.batchNumber}</th>
                    <th className="py-3 px-4 font-medium">{t.expiryDate}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.availableStock}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.costPrice}</th>
                    <th className="py-3 px-4 font-medium text-right">{t.sellingPrice}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {[...batches].sort((a, b) => a.expiryDate.localeCompare(b.expiryDate)).map((b) => {
                    const ex = getExpiryStatus(b.expiryDate, maxAlertDay);
                    return (
                      <tr key={b.id} className={ex.status === 'expired' ? 'bg-red-50/40 dark:bg-red-950/20' : ''}>
                        <td className="py-3 px-4 font-medium text-slate-900 dark:text-white">{b.medicineName}</td>
                        <td className="py-3 px-4 font-mono text-xs text-slate-700 dark:text-slate-300">{b.batchNumber}</td>
                        <td className={`py-3 px-4 font-mono text-xs ${ex.status === 'expired' ? 'text-red-700 dark:text-red-400 font-semibold' : ex.status === 'expiring_soon' ? 'text-amber-700 dark:text-amber-400' : 'text-slate-700 dark:text-slate-300'}`}>
                          {formatDate(b.expiryDate, settings.dateFormat)}
                          {ex.status === 'expired' ? ` · ${t.expired}` : ` (${ex.daysLeft}d)`}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums font-semibold">
                          {b.quantity} / {b.initialQuantity}
                        </td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums">{fmt(b.costPrice)}</td>
                        <td className="py-3 px-4 text-right font-mono tabular-nums text-[#15803D] dark:text-[#4ADE80]">
                          {fmt(b.sellingPrice)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )
        )}
      </div>

      {/* Purchase Modal */}
      {showPurchaseModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 shadow-xl my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t.recordPurchase}</h2>
              <button type="button" onClick={() => setShowPurchaseModal(false)} className="p-1.5 rounded-lg text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRecordPurchase} className="p-6 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.medicineName} *</label>
                <select
                  required
                  value={purchaseForm.medicineId}
                  onChange={(e) => {
                    const m = medicines.find((x) => x.id === e.target.value);
                    setPurchaseForm({
                      ...purchaseForm,
                      medicineId: e.target.value,
                      costPrice: m ? String(m.costPrice) : '',
                      sellingPrice: m ? String(m.sellingPrice) : '',
                      supplierName: m?.supplierName || purchaseForm.supplierName,
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {medicines.map((m) => (
                    <option key={m.id} value={m.id}>{m.name} ({m.quantity} {m.unit})</option>
                  ))}
                </select>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.batchNumber} *</label>
                  <input
                    required
                    value={purchaseForm.batchNumber}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, batchNumber: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.supplierName}</label>
                  <input
                    value={purchaseForm.supplierName}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, supplierName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.quantity} *</label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    step="any"
                    value={purchaseForm.quantity}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, quantity: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.costPrice} *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={purchaseForm.costPrice}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, costPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.sellingPrice}</label>
                  <input
                    type="number"
                    min="0"
                    step="0.01"
                    value={purchaseForm.sellingPrice}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, sellingPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.purchaseDate} *</label>
                  <input
                    type="date"
                    required
                    value={purchaseForm.purchaseDate}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, purchaseDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.expiryDate} *</label>
                  <input
                    type="date"
                    required
                    value={purchaseForm.expiryDate}
                    onChange={(e) => setPurchaseForm({ ...purchaseForm, expiryDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                {t.totalAmount}: <strong>{fmt(Number(purchaseForm.quantity || 0) * Number(purchaseForm.costPrice || 0))}</strong>
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowPurchaseModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer">
                  {t.cancel}
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#0F2A4A] text-white text-sm font-medium cursor-pointer">
                  {saving ? '...' : t.save}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Sale Modal */}
      {showSaleModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/50 p-4 overflow-y-auto">
          <div className="w-full max-w-lg rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 shadow-xl my-auto">
            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800">
              <h2 className="text-base font-semibold text-slate-900 dark:text-white">{t.recordSale}</h2>
              <button type="button" onClick={() => setShowSaleModal(false)} className="p-1.5 rounded-lg text-slate-500 cursor-pointer">
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleRecordSale} className="p-6 space-y-3.5">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.medicineName} *</label>
                <select
                  required
                  value={saleForm.medicineId}
                  onChange={(e) => {
                    const m = sellableMedicines.find((x) => x.id === e.target.value);
                    const b = m
                      ? batches.find(
                          (x) =>
                            x.medicineId === m.id &&
                            x.quantity > 0 &&
                            getExpiryStatus(x.expiryDate, 0).status !== 'expired',
                        )
                      : undefined;
                    setSaleForm({
                      ...saleForm,
                      medicineId: e.target.value,
                      batchId: b?.id || '',
                      sellingPrice: m ? String(b?.sellingPrice ?? m.sellingPrice) : '',
                    });
                  }}
                  className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                >
                  {sellableMedicines.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.name} ({t.availableStock}: {m.quantity} {m.unit})
                    </option>
                  ))}
                </select>
              </div>
              {availableBatchesForSale.length > 0 && (
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.batchNumber}</label>
                  <select
                    value={saleForm.batchId}
                    onChange={(e) => {
                      const b = availableBatchesForSale.find((x) => x.id === e.target.value);
                      setSaleForm({
                        ...saleForm,
                        batchId: e.target.value,
                        sellingPrice: b ? String(b.sellingPrice) : saleForm.sellingPrice,
                      });
                    }}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                  >
                    {availableBatchesForSale.map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.batchNumber} · Exp {formatDate(b.expiryDate, settings.dateFormat)} · Qty {b.quantity}
                      </option>
                    ))}
                  </select>
                </div>
              )}
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">
                    {t.quantitySold} * (Max {selectedSaleBatch?.quantity ?? selectedSaleMed?.quantity ?? 0})
                  </label>
                  <input
                    type="number"
                    required
                    min="0.01"
                    max={selectedSaleBatch?.quantity ?? selectedSaleMed?.quantity ?? 0}
                    step="any"
                    value={saleForm.quantitySold}
                    onChange={(e) => setSaleForm({ ...saleForm, quantitySold: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.sellingPrice} *</label>
                  <input
                    type="number"
                    required
                    min="0"
                    step="0.01"
                    value={saleForm.sellingPrice}
                    onChange={(e) => setSaleForm({ ...saleForm, sellingPrice: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-mono"
                  />
                </div>
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.customerName}</label>
                  <input
                    value={saleForm.customerName}
                    onChange={(e) => setSaleForm({ ...saleForm, customerName: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1">{t.date} *</label>
                  <input
                    type="date"
                    required
                    value={saleForm.salesDate}
                    onChange={(e) => setSaleForm({ ...saleForm, salesDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm"
                  />
                </div>
              </div>
              <p className="text-xs text-slate-600 dark:text-slate-300 font-mono">
                {t.totalAmount}: <strong>{fmt(Number(saleForm.quantitySold || 0) * Number(saleForm.sellingPrice || 0))}</strong>
                {' · '}
                {t.profit}:{' '}
                <strong className="text-[#15803D] dark:text-[#4ADE80]">
                  {fmt(
                    Number(saleForm.quantitySold || 0) *
                      (Number(saleForm.sellingPrice || 0) -
                        Number(selectedSaleBatch?.costPrice ?? selectedSaleMed?.costPrice ?? 0)),
                  )}
                </strong>
              </p>
              <div className="flex justify-end gap-2 pt-2">
                <button type="button" onClick={() => setShowSaleModal(false)} className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm cursor-pointer">
                  {t.cancel}
                </button>
                <button type="submit" disabled={saving} className="px-5 py-2 rounded-lg bg-[#15803D] text-white text-sm font-medium cursor-pointer">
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
        message={`${t.deleteWarning} (${deleteTarget?.label || ''})`}
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        busy={saving}
        onConfirm={handleDelete}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
