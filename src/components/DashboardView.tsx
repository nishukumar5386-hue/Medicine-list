import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight, Plus } from 'lucide-react';
import { formatCurrency, formatDate, getExpiryStatus, getStockStatus, isSameDay, isSameMonth } from '../lib/format';
import { getDict } from '../lib/i18n';
import { todayISO } from '../lib/validation';
import type {
  ExpenseRecord,
  IncomeRecord,
  MedicineRecord,
  NavSection,
  PurchaseRecord,
  SaleRecord,
  UserSettings,
} from '../types/models';

interface DashboardViewProps {
  expenses: ExpenseRecord[];
  income: IncomeRecord[];
  medicines: MedicineRecord[];
  purchases: PurchaseRecord[];
  sales: SaleRecord[];
  settings: UserSettings;
  onNavigate: (section: NavSection) => void;
}

const CHART_COLORS = ['#0F2A4A', '#15803D', '#2563EB', '#0D9488', '#D97706', '#64748B', '#B91C1C', '#4F46E5'];

export const DashboardView: React.FC<DashboardViewProps> = ({
  expenses,
  income,
  medicines,
  purchases,
  sales,
  settings,
  onNavigate,
}) => {
  const t = getDict(settings.language);
  const today = todayISO();
  const maxAlertDay = Math.max(
    ...(settings.expiryAlertDays.length ? settings.expiryAlertDays : [30]),
    settings.customAlertDays || 0,
  );

  const metrics = useMemo(() => {
    const totalIncome = income.reduce((s, r) => s + r.amount, 0);
    const totalExpenses = expenses.reduce((s, r) => s + r.amount, 0);
    const todayExpenses = expenses.filter((r) => isSameDay(r.date, today)).reduce((s, r) => s + r.amount, 0);
    const monthlyExpenses = expenses.filter((r) => isSameMonth(r.date)).reduce((s, r) => s + r.amount, 0);
    const totalMedicineItems = medicines.length;
    const totalMedicineQty = medicines.reduce((s, m) => s + m.quantity, 0);
    let lowStockCount = 0;
    let expiredCount = 0;
    let expiringSoonCount = 0;
    let inventoryCostValue = 0;

    for (const m of medicines) {
      const thresh = m.lowStockThreshold ?? settings.lowStockThreshold;
      const st = getStockStatus(m.quantity, thresh);
      if (st === 'low_stock' || st === 'out_of_stock') lowStockCount++;
      const ex = getExpiryStatus(m.expiryDate, maxAlertDay);
      if (ex.status === 'expired') expiredCount++;
      else if (ex.status === 'expiring_soon') expiringSoonCount++;
      inventoryCostValue += m.quantity * m.costPrice;
    }

    const totalPurchaseValue =
      purchases.length > 0
        ? purchases.reduce((s, p) => s + p.totalAmount, 0)
        : medicines.reduce((s, m) => s + m.totalPurchaseValue, 0);
    const totalSalesValue = sales.reduce((s, r) => s + r.totalAmount, 0);
    const grossProfit = sales.reduce((s, r) => s + r.profit, 0);

    return {
      totalIncome,
      totalExpenses,
      totalBalance: totalIncome - totalExpenses,
      todayExpenses,
      monthlyExpenses,
      totalMedicineItems,
      totalMedicineQty,
      lowStockCount,
      expiredCount,
      expiringSoonCount,
      totalPurchaseValue,
      totalSalesValue,
      grossProfit,
      inventoryCostValue,
    };
  }, [expenses, income, medicines, purchases, sales, settings.lowStockThreshold, maxAlertDay, today]);

  const monthlyChartData = useMemo(() => {
    const months: { key: string; label: string; income: number; expense: number }[] = [];
    const now = new Date();
    for (let i = 5; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleDateString(settings.language === 'hi' ? 'hi-IN' : 'en-IN', {
        month: 'short',
      });
      months.push({ key, label, income: 0, expense: 0 });
    }
    for (const r of income) {
      const m = months.find((x) => r.date.startsWith(x.key));
      if (m) m.income += r.amount;
    }
    for (const r of expenses) {
      const m = months.find((x) => r.date.startsWith(x.key));
      if (m) m.expense += r.amount;
    }
    return months;
  }, [expenses, income, settings.language]);

  const categoryChartData = useMemo(() => {
    const map = new Map<string, number>();
    for (const r of expenses) {
      map.set(r.category, (map.get(r.category) || 0) + r.amount);
    }
    return Array.from(map.entries())
      .map(([name, value]) => ({ name, value }))
      .sort((a, b) => b.value - a.value)
      .slice(0, 7);
  }, [expenses]);

  const recentExpenses = useMemo(
    () => [...expenses].sort((a, b) => b.date.localeCompare(a.date)).slice(0, 5),
    [expenses],
  );

  const watchlist = useMemo(() => {
    return medicines
      .map((m) => ({ med: m, ex: getExpiryStatus(m.expiryDate, maxAlertDay) }))
      .filter((x) => x.ex.status !== 'valid')
      .sort((a, b) => a.ex.daysLeft - b.ex.daysLeft)
      .slice(0, 6);
  }, [medicines, maxAlertDay]);

  const fmt = (n: number) => formatCurrency(n, settings.currency);

  const kpis = [
    { label: t.totalIncome, value: fmt(metrics.totalIncome), tone: 'green', go: 'income' as NavSection },
    { label: t.totalExpenses, value: fmt(metrics.totalExpenses), tone: 'red', go: 'expenses' as NavSection },
    {
      label: t.totalBalance,
      value: fmt(metrics.totalBalance),
      tone: metrics.totalBalance >= 0 ? 'navy' : 'red',
      go: 'reports' as NavSection,
    },
    { label: t.todayExpenses, value: fmt(metrics.todayExpenses), tone: 'neutral', go: 'expenses' as NavSection },
    { label: t.monthlyExpenses, value: fmt(metrics.monthlyExpenses), tone: 'neutral', go: 'expenses' as NavSection },
    {
      label: t.totalMedicineItems,
      value: String(metrics.totalMedicineItems),
      tone: 'navy',
      go: 'medicines' as NavSection,
    },
    {
      label: t.totalMedicineQty,
      value: metrics.totalMedicineQty.toLocaleString('en-IN'),
      tone: 'navy',
      go: 'medicines' as NavSection,
    },
    {
      label: t.lowStock,
      value: String(metrics.lowStockCount),
      tone: metrics.lowStockCount > 0 ? 'amber' : 'green',
      go: 'alerts' as NavSection,
    },
    {
      label: t.expiredMedicines,
      value: String(metrics.expiredCount),
      tone: metrics.expiredCount > 0 ? 'red' : 'green',
      go: 'alerts' as NavSection,
    },
    {
      label: t.expiringSoon,
      value: String(metrics.expiringSoonCount),
      tone: metrics.expiringSoonCount > 0 ? 'amber' : 'green',
      go: 'alerts' as NavSection,
    },
    {
      label: t.totalPurchaseValue,
      value: fmt(metrics.totalPurchaseValue),
      tone: 'navy',
      go: 'transactions' as NavSection,
    },
    {
      label: t.totalSalesValue,
      value: fmt(metrics.totalSalesValue),
      tone: 'green',
      go: 'transactions' as NavSection,
    },
  ];

  const toneClass = (tone: string) => {
    if (tone === 'green') return 'text-[#15803D] dark:text-[#4ADE80]';
    if (tone === 'red') return 'text-red-700 dark:text-red-400';
    if (tone === 'amber') return 'text-amber-700 dark:text-amber-400';
    if (tone === 'navy') return 'text-[#0F2A4A] dark:text-blue-300';
    return 'text-slate-900 dark:text-white';
  };

  return (
    <div className="space-y-6">
      {/* Quick Action Bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl sm:text-2xl font-bold text-slate-900 dark:text-white tracking-tight">
            {t.navDashboard}
          </h1>
          <p className="text-sm text-slate-500 dark:text-slate-400 mt-0.5">{t.tagline}</p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => onNavigate('expenses')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#0F2A4A] hover:bg-[#173A63] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addExpense}</span>
          </button>
          <button
            type="button"
            onClick={() => onNavigate('medicines')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-xs font-medium transition-colors whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            <span>{t.addMedicine}</span>
          </button>
        </div>
      </div>

      {/* 12 KPI Summary Grid */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-3 sm:gap-4">
        {kpis.map((kpi) => (
          <button
            key={kpi.label}
            type="button"
            onClick={() => onNavigate(kpi.go)}
            className="text-left p-4 rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 hover:border-[#0F2A4A]/40 dark:hover:border-blue-400/40 transition-colors cursor-pointer"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400 truncate">
              {kpi.label}
            </p>
            <p className={`mt-2 text-lg sm:text-xl font-bold font-mono tabular-nums truncate ${toneClass(kpi.tone)}`}>
              {kpi.value}
            </p>
          </button>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
              {t.incomeVsExpense}
            </h2>
            <div className="flex items-center gap-4 text-xs text-slate-500 dark:text-slate-400">
              <span>{t.totalIncome} (Green)</span>
              <span aria-hidden="true">·</span>
              <span>{t.totalExpenses} (Navy)</span>
            </div>
          </div>
          <div className="h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyChartData} margin={{ top: 4, right: 8, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#CBD5E1" opacity={0.4} vertical={false} />
                <XAxis dataKey="label" tick={{ fontSize: 12, fill: '#64748B' }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: '#64748B' }} axisLine={false} tickLine={false} width={54} />
                <Tooltip
                  formatter={(val: unknown) => fmt(Number(val) || 0)}
                  contentStyle={{
                    borderRadius: '8px',
                    border: '1px solid #CBD5E1',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="income" name={t.totalIncome} fill="#15803D" radius={[4, 4, 0, 0]} maxBarSize={28} />
                <Bar dataKey="expense" name={t.totalExpenses} fill="#0F2A4A" radius={[4, 4, 0, 0]} maxBarSize={28} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5 flex flex-col">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white mb-4">
            {t.expenseByCategory}
          </h2>
          {categoryChartData.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center py-10">
              <p className="text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
              <button
                type="button"
                onClick={() => onNavigate('expenses')}
                className="mt-3 text-xs font-semibold text-[#0F2A4A] dark:text-blue-400 hover:underline cursor-pointer"
              >
                {t.addExpense}
              </button>
            </div>
          ) : (
            <>
              <div className="h-44 w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categoryChartData}
                      dataKey="value"
                      nameKey="name"
                      innerRadius={42}
                      outerRadius={70}
                      paddingAngle={2}
                    >
                      {categoryChartData.map((entry, idx) => (
                        <Cell key={entry.name} fill={CHART_COLORS[idx % CHART_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip formatter={(val: unknown) => fmt(Number(val) || 0)} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-3 space-y-1.5 text-xs">
                {categoryChartData.slice(0, 5).map((item, idx) => (
                  <div key={item.name} className="flex items-center justify-between gap-2">
                    <span className="truncate text-slate-700 dark:text-slate-300 flex items-center gap-2">
                      <span
                        className="w-2.5 h-2.5 rounded-xs shrink-0"
                        style={{ backgroundColor: CHART_COLORS[idx % CHART_COLORS.length] }}
                      />
                      {item.name}
                    </span>
                    <span className="font-mono tabular-nums text-slate-900 dark:text-white shrink-0">
                      {fmt(item.value)}
                    </span>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>

      {/* Bottom Split: Recent Expenses & Expiry Watchlist */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t.recentExpenses}</h2>
            <button
              type="button"
              onClick={() => onNavigate('expenses')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2A4A] dark:text-blue-400 hover:underline cursor-pointer"
            >
              <span>{t.all}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {recentExpenses.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">{t.noData}</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {recentExpenses.map((exp) => (
                <div key={exp.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{exp.title}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {exp.category} · {exp.paymentMethod} · {formatDate(exp.date, settings.dateFormat)}
                    </p>
                  </div>
                  <span className="font-mono tabular-nums text-sm font-semibold text-red-700 dark:text-red-400 shrink-0">
                    -{fmt(exp.amount)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-5">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white">{t.expiryWatchlist}</h2>
            <button
              type="button"
              onClick={() => onNavigate('alerts')}
              className="inline-flex items-center gap-1 text-xs font-medium text-[#0F2A4A] dark:text-blue-400 hover:underline cursor-pointer"
            >
              <span>{t.navAlerts}</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>
          </div>
          {watchlist.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {settings.language === 'hi'
                ? 'कोई एक्सपायरी या जल्द एक्सपायर होने वाली दवा नहीं है।'
                : 'No expired or near-expiry medicines found.'}
            </p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {watchlist.map(({ med, ex }) => (
                <div key={med.id} className="py-3 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-sm font-medium text-slate-900 dark:text-white truncate">{med.name}</p>
                    <p className="text-xs text-slate-500 dark:text-slate-400 truncate">
                      {med.batchNumber} · {formatDate(med.expiryDate, settings.dateFormat)} · {med.quantity} {med.unit}
                    </p>
                  </div>
                  <span
                    className={`text-xs font-semibold shrink-0 tabular-nums ${
                      ex.status === 'expired'
                        ? 'text-red-700 dark:text-red-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {ex.status === 'expired'
                      ? `${t.expired} (${Math.abs(ex.daysLeft)}d)`
                      : `${ex.daysLeft} ${t.daysLeft}`}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Profit Strip */}
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
          <span className="text-sm text-slate-600 dark:text-slate-300">{t.grossProfit}</span>
          <span className={`font-mono tabular-nums text-lg font-bold ${metrics.grossProfit >= 0 ? 'text-[#15803D] dark:text-[#4ADE80]' : 'text-red-700 dark:text-red-400'}`}>
            {fmt(metrics.grossProfit)}
          </span>
        </div>
        <div className="rounded-xl bg-white dark:bg-[#111C30] border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between">
          <span className="text-sm text-slate-600 dark:text-slate-300">{t.currentInventoryValue}</span>
          <span className="font-mono tabular-nums text-lg font-bold text-[#0F2A4A] dark:text-blue-300">
            {fmt(metrics.inventoryCostValue)}
          </span>
        </div>
      </div>
    </div>
  );
};
