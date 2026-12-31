import React, { useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Download } from 'lucide-react';
import {
  exportToCSV,
  exportToExcel,
  exportToPDF,
  formatCurrency,
  formatDate,
  getExpiryStatus,
  getStockStatus,
  isSameDay,
  isSameMonth,
  isSameYear,
  isWithinDays,
} from '../lib/format';
import { getDict } from '../lib/i18n';
import { todayISO } from '../lib/validation';
import type {
  ExpenseRecord,
  IncomeRecord,
  MedicineRecord,
  PurchaseRecord,
  SaleRecord,
  UserSettings,
} from '../types/models';

interface ReportsViewProps {
  expenses: ExpenseRecord[];
  income: IncomeRecord[];
  medicines: MedicineRecord[];
  purchases: PurchaseRecord[];
  sales: SaleRecord[];
  settings: UserSettings;
}

type ReportTab =
  | 'expense_daily'
  | 'expense_weekly'
  | 'expense_monthly'
  | 'expense_yearly'
  | 'expense_category'
  | 'med_stock'
  | 'med_expired'
  | 'med_near_expiry'
  | 'med_low_stock'
  | 'med_purchases'
  | 'med_sales'
  | 'med_profit'
  | 'med_category';

export const ReportsView: React.FC<ReportsViewProps> = ({
  expenses,
  income,
  medicines,
  purchases,
  sales,
  settings,
}) => {
  const t = getDict(settings.language);
  const [tab, setTab] = useState<ReportTab>('expense_category');

  const fmt = (n: number) => formatCurrency(n, settings.currency);
  const today = todayISO();
  const maxAlertDay = Math.max(
    ...(settings.expiryAlertDays.length ? settings.expiryAlertDays : [30]),
    settings.customAlertDays || 0,
  );

  const report = useMemo(() => {
    let title = '';
    let headers: string[] = [];
    let rows: (string | number)[][] = [];
    let chartData: { name: string; value: number }[] = [];

    switch (tab) {
      case 'expense_daily': {
        title = `${t.expenseReports} — ${t.daily}`;
        const items = expenses.filter((e) => isSameDay(e.date, today));
        headers = [t.date, t.title, t.category, t.paymentMethod, t.amount];
        rows = items.map((e) => [formatDate(e.date, settings.dateFormat), e.title, e.category, e.paymentMethod, e.amount]);
        break;
      }
      case 'expense_weekly': {
        title = `${t.expenseReports} — ${t.weekly}`;
        const items = expenses.filter((e) => isWithinDays(e.date, 6));
        headers = [t.date, t.title, t.category, t.paymentMethod, t.amount];
        rows = items.map((e) => [formatDate(e.date, settings.dateFormat), e.title, e.category, e.paymentMethod, e.amount]);
        break;
      }
      case 'expense_monthly': {
        title = `${t.expenseReports} — ${t.monthly}`;
        const items = expenses.filter((e) => isSameMonth(e.date));
        headers = [t.date, t.title, t.category, t.paymentMethod, t.amount];
        rows = items.map((e) => [formatDate(e.date, settings.dateFormat), e.title, e.category, e.paymentMethod, e.amount]);
        break;
      }
      case 'expense_yearly': {
        title = `${t.expenseReports} — ${t.yearly}`;
        const items = expenses.filter((e) => isSameYear(e.date));
        headers = [t.date, t.title, t.category, t.paymentMethod, t.amount];
        rows = items.map((e) => [formatDate(e.date, settings.dateFormat), e.title, e.category, e.paymentMethod, e.amount]);
        break;
      }
      case 'expense_category': {
        title = t.expenseByCategory;
        const map = new Map<string, number>();
        expenses.forEach((e) => map.set(e.category, (map.get(e.category) || 0) + e.amount));
        const sorted = Array.from(map.entries()).sort((a, b) => b[1] - a[1]);
        headers = [t.category, t.amount];
        rows = sorted.map(([k, v]) => [k, Number(v.toFixed(2))]);
        chartData = sorted.map(([name, value]) => ({ name, value: Number(value.toFixed(2)) }));
        break;
      }
      case 'med_stock': {
        title = t.totalMedicineItems;
        headers = [t.medicineName, t.category, t.batchNumber, t.quantity, t.unit, t.expiryDate, t.costPrice, t.sellingPrice];
        rows = medicines.map((m) => [
          m.name,
          m.category,
          m.batchNumber,
          m.quantity,
          m.unit,
          formatDate(m.expiryDate, settings.dateFormat),
          m.costPrice,
          m.sellingPrice,
        ]);
        break;
      }
      case 'med_expired': {
        title = t.expiredMedicines;
        headers = [t.medicineName, t.batchNumber, t.quantity, t.expiryDate, t.costPrice];
        rows = medicines
          .filter((m) => getExpiryStatus(m.expiryDate, maxAlertDay).status === 'expired')
          .map((m) => [m.name, m.batchNumber, m.quantity, formatDate(m.expiryDate, settings.dateFormat), m.costPrice]);
        break;
      }
      case 'med_near_expiry': {
        title = t.expiringSoon;
        headers = [t.medicineName, t.batchNumber, t.quantity, t.expiryDate, t.daysLeft];
        rows = medicines
          .map((m) => ({ m, ex: getExpiryStatus(m.expiryDate, maxAlertDay) }))
          .filter((x) => x.ex.status === 'expiring_soon')
          .map(({ m, ex }) => [m.name, m.batchNumber, m.quantity, formatDate(m.expiryDate, settings.dateFormat), ex.daysLeft]);
        break;
      }
      case 'med_low_stock': {
        title = t.lowStock;
        headers = [t.medicineName, t.batchNumber, t.quantity, t.unit, t.lowStockThreshold];
        rows = medicines
          .filter((m) => {
            const st = getStockStatus(m.quantity, m.lowStockThreshold ?? settings.lowStockThreshold);
            return st === 'low_stock' || st === 'out_of_stock';
          })
          .map((m) => [m.name, m.batchNumber, m.quantity, m.unit, m.lowStockThreshold ?? settings.lowStockThreshold]);
        break;
      }
      case 'med_purchases': {
        title = t.purchases;
        headers = [t.purchaseDate, t.medicineName, t.supplierName, t.batchNumber, t.quantity, t.totalAmount];
        rows = purchases.map((p) => [
          formatDate(p.purchaseDate, settings.dateFormat),
          p.medicineName,
          p.supplierName || '',
          p.batchNumber,
          p.quantity,
          p.totalAmount,
        ]);
        break;
      }
      case 'med_sales': {
        title = t.sales;
        headers = [t.date, t.medicineName, t.batchNumber, t.quantitySold, t.totalAmount, t.profit];
        rows = sales.map((s) => [
          formatDate(s.salesDate, settings.dateFormat),
          s.medicineName,
          s.batchNumber || '',
          s.quantitySold,
          s.totalAmount,
          s.profit,
        ]);
        break;
      }
      case 'med_profit': {
        title = t.profitReport;
        const totIncome = income.reduce((s, r) => s + r.amount, 0);
        const totExpense = expenses.reduce((s, r) => s + r.amount, 0);
        const totPur = purchases.reduce((s, r) => s + r.totalAmount, 0);
        const totSal = sales.reduce((s, r) => s + r.totalAmount, 0);
        const gross = sales.reduce((s, r) => s + r.profit, 0);
        const inv = medicines.reduce((s, m) => s + m.quantity * m.costPrice, 0);
        headers = ['Metric', 'Value'];
        rows = [
          [t.totalIncome, Number(totIncome.toFixed(2))],
          [t.totalExpenses, Number(totExpense.toFixed(2))],
          [t.totalBalance, Number((totIncome - totExpense).toFixed(2))],
          [t.totalPurchaseValue, Number(totPur.toFixed(2))],
          [t.totalSalesValue, Number(totSal.toFixed(2))],
          [t.grossProfit, Number(gross.toFixed(2))],
          [t.currentInventoryValue, Number(inv.toFixed(2))],
        ];
        chartData = [
          { name: t.totalIncome, value: Math.round(totIncome) },
          { name: t.totalExpenses, value: Math.round(totExpense) },
          { name: t.totalPurchaseValue, value: Math.round(totPur) },
          { name: t.totalSalesValue, value: Math.round(totSal) },
          { name: t.grossProfit, value: Math.round(gross) },
        ];
        break;
      }
      case 'med_category': {
        title = t.stockByCategory;
        const map = new Map<string, { qty: number; val: number }>();
        medicines.forEach((m) => {
          const prev = map.get(m.category) || { qty: 0, val: 0 };
          map.set(m.category, { qty: prev.qty + m.quantity, val: prev.val + m.quantity * m.costPrice });
        });
        headers = [t.category, t.quantity, t.currentInventoryValue];
        rows = Array.from(map.entries()).map(([cat, s]) => [cat, s.qty, Number(s.val.toFixed(2))]);
        chartData = Array.from(map.entries()).map(([name, s]) => ({ name, value: Number(s.val.toFixed(2)) }));
        break;
      }
    }

    return { title, headers, rows, chartData };
  }, [tab, expenses, income, medicines, purchases, sales, settings, t, today, maxAlertDay]);

  const tabGroups: { label: string; items: { key: ReportTab; label: string }[] }[] = [
    {
      label: t.expenseReports,
      items: [
        { key: 'expense_category', label: t.expenseByCategory },
        { key: 'expense_daily', label: t.daily },
        { key: 'expense_weekly', label: t.weekly },
        { key: 'expense_monthly', label: t.monthly },
        { key: 'expense_yearly', label: t.yearly },
      ],
    },
    {
      label: t.medicineReports,
      items: [
        { key: 'med_profit', label: t.profitReport },
        { key: 'med_stock', label: t.totalMedicineItems },
        { key: 'med_category', label: t.stockByCategory },
        { key: 'med_expired', label: t.expiredMedicines },
        { key: 'med_near_expiry', label: t.expiringSoon },
        { key: 'med_low_stock', label: t.lowStock },
        { key: 'med_purchases', label: t.purchases },
        { key: 'med_sales', label: t.sales },
      ],
    },
  ];

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.navReports}
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">{report.title}</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => exportToCSV(tab, report.headers, report.rows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C30] text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t.exportCSV}
          </button>
          <button
            type="button"
            onClick={() => exportToExcel(tab, report.title, report.headers, report.rows)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#111C30] text-xs font-medium text-slate-800 dark:text-slate-100 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t.exportExcel}
          </button>
          <button
            type="button"
            onClick={() =>
              exportToPDF(
                tab,
                report.title,
                `${t.appName} · ${formatDate(today, settings.dateFormat)}`,
                report.headers,
                report.rows,
              )
            }
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#0F2A4A] text-white text-xs font-medium cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" /> {t.exportPDF}
          </button>
        </div>
      </div>

      {/* Report Selector */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-4 space-y-3">
        {tabGroups.map((grp) => (
          <div key={grp.label} className="space-y-2">
            <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">{grp.label}</p>
            <div className="flex flex-wrap gap-1.5">
              {grp.items.map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setTab(item.key)}
                  className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors cursor-pointer ${
                    tab === item.key
                      ? 'bg-[#0F2A4A] text-white'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          </div>
        ))}
      </div>

      {/* Chart */}
      {report.chartData.length > 0 && (
        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">{report.title}</h2>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={report.chartData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#CBD5E1" opacity={0.4} vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={58} />
                <Tooltip formatter={(val: unknown) => fmt(Number(val) || 0)} />
                <Bar dataKey="value" fill="#15803D" radius={[4, 4, 0, 0]} maxBarSize={42} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      )}

      {/* Data Table */}
      <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 overflow-hidden">
        {report.rows.length === 0 ? (
          <p className="py-12 text-center text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm text-left">
              <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 text-xs text-slate-500 dark:text-slate-400">
                <tr>
                  {report.headers.map((h) => (
                    <th key={h} className="py-3 px-4 font-medium whitespace-nowrap">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {report.rows.map((row, idx) => (
                  <tr key={idx} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    {row.map((cell, ci) => (
                      <td
                        key={ci}
                        className={`py-3 px-4 whitespace-nowrap ${
                          typeof cell === 'number' ? 'font-mono tabular-nums text-slate-900 dark:text-white' : 'text-slate-700 dark:text-slate-300'
                        }`}
                      >
                        {String(cell)}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};
