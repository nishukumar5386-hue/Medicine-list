import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import type { CurrencyCode, DateFormatCode } from '../types/models';

const CURRENCY_MAP: Record<CurrencyCode, { symbol: string; locale: string }> = {
  INR: { symbol: '₹', locale: 'en-IN' },
  USD: { symbol: '$', locale: 'en-US' },
  EUR: { symbol: '€', locale: 'de-DE' },
  GBP: { symbol: '£', locale: 'en-GB' },
};

export function formatCurrency(amount: number, currency: CurrencyCode = 'INR'): string {
  const cfg = CURRENCY_MAP[currency] || CURRENCY_MAP.INR;
  const safe = Number.isFinite(amount) ? amount : 0;
  return `${cfg.symbol}${safe.toLocaleString(cfg.locale, {
    minimumFractionDigits: safe % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  })}`;
}

export function formatCurrencySymbol(currency: CurrencyCode = 'INR'): string {
  return (CURRENCY_MAP[currency] || CURRENCY_MAP.INR).symbol;
}

export function formatDate(isoDate: string | undefined, format: DateFormatCode = 'DD/MM/YYYY'): string {
  if (!isoDate || !/^\d{4}-\d{2}-\d{2}/.test(isoDate)) return isoDate || '—';
  const [y, m, d] = isoDate.slice(0, 10).split('-');
  if (format === 'MM/DD/YYYY') return `${m}/${d}/${y}`;
  if (format === 'YYYY-MM-DD') return `${y}-${m}-${d}`;
  return `${d}/${m}/${y}`;
}

export function daysUntilDate(isoDate: string): number {
  if (!isoDate) return 9999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  const target = new Date(`${isoDate.slice(0, 10)}T00:00:00`);
  if (Number.isNaN(target.getTime())) return 9999;
  return Math.round((target.getTime() - today.getTime()) / (1000 * 60 * 60 * 24));
}

export type ExpiryStatus = 'expired' | 'expiring_soon' | 'valid';

export function getExpiryStatus(expiryDate: string, maxThresholdDays = 30): {
  status: ExpiryStatus;
  daysLeft: number;
} {
  const daysLeft = daysUntilDate(expiryDate);
  if (daysLeft < 0) return { status: 'expired', daysLeft };
  if (daysLeft <= maxThresholdDays) return { status: 'expiring_soon', daysLeft };
  return { status: 'valid', daysLeft };
}

export type StockStatus = 'out_of_stock' | 'low_stock' | 'in_stock';

export function getStockStatus(quantity: number, threshold = 10): StockStatus {
  if (quantity <= 0) return 'out_of_stock';
  if (quantity <= threshold) return 'low_stock';
  return 'in_stock';
}

export function isSameDay(a: string, b: string): boolean {
  return a.slice(0, 10) === b.slice(0, 10);
}

export function isWithinDays(isoDate: string, days: number): boolean {
  const d = daysUntilDate(isoDate);
  return d <= 0 && d >= -days;
}

export function isSameMonth(isoDate: string, ref = new Date()): boolean {
  const prefix = `${ref.getFullYear()}-${String(ref.getMonth() + 1).padStart(2, '0')}`;
  return isoDate.startsWith(prefix);
}

export function isSameYear(isoDate: string, ref = new Date()): boolean {
  return isoDate.startsWith(String(ref.getFullYear()));
}

export function exportToCSV(filename: string, headers: string[], rows: (string | number)[][]): void {
  const escape = (cell: string | number) => {
    const s = String(cell ?? '');
    if (s.includes(',') || s.includes('"') || s.includes('\n')) {
      return `"${s.replace(/"/g, '""')}"`;
    }
    return s;
  };
  const csv = [headers.map(escape).join(','), ...rows.map((r) => r.map(escape).join(','))].join('\n');
  const blob = new Blob([`\uFEFF${csv}`], { type: 'text/csv;charset=utf-8;' });
  triggerDownload(blob, `${filename}.csv`);
}

export function exportToExcel(filename: string, sheetName: string, headers: string[], rows: (string | number)[][]): void {
  const ws = XLSX.utils.aoa_to_sheet([headers, ...rows]);
  const wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, sheetName.slice(0, 31));
  XLSX.writeFile(wb, `${filename}.xlsx`);
}

export function exportToPDF(
  filename: string,
  title: string,
  subtitle: string,
  headers: string[],
  rows: (string | number)[][],
): void {
  const doc = new jsPDF({ orientation: headers.length > 6 ? 'landscape' : 'portrait' });
  doc.setFillColor(15, 42, 74);
  doc.rect(0, 0, doc.internal.pageSize.getWidth(), 24, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(14);
  doc.text(title, 14, 12);
  doc.setFontSize(9);
  doc.text(subtitle, 14, 18);

  autoTable(doc, {
    startY: 30,
    head: [headers],
    body: rows.map((r) => r.map((c) => String(c ?? ''))),
    styles: { fontSize: 8, cellPadding: 2.5 },
    headStyles: { fillColor: [15, 42, 74], textColor: [255, 255, 255] },
    alternateRowStyles: { fillColor: [244, 247, 251] },
  });

  doc.save(`${filename}.pdf`);
}

export function exportJsonBackup(filename: string, payload: unknown): void {
  const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
  triggerDownload(blob, `${filename}.json`);
}

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
