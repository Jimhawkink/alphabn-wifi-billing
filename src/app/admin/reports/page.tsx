'use client';

import { useEffect, useState, useMemo, useCallback } from 'react';
import {
    FiBarChart2, FiDollarSign, FiTrendingUp, FiTrendingDown, FiUsers, FiWifi,
    FiClock, FiDownload, FiUpload, FiCalendar, FiRefreshCw, FiPrinter,
    FiPieChart, FiActivity, FiZap, FiTag, FiChevronDown, FiCheck
} from 'react-icons/fi';
import { HiOutlineSignal } from 'react-icons/hi2';
import {
    getReportSummary,
    WifiPayment, WifiSession, WifiVoucher,
} from '@/lib/supabase';
import toast from 'react-hot-toast';

// ── Date helpers ──
function fmt(d: Date) { return d.toISOString().split('T')[0]; }
function today() { return fmt(new Date()); }
function daysAgo(n: number) { return fmt(new Date(Date.now() - n * 86400000)); }
function startOfMonth() { const d = new Date(); d.setDate(1); return fmt(d); }
function startOfLastMonth() { const d = new Date(); d.setMonth(d.getMonth() - 1); d.setDate(1); return fmt(d); }
function endOfLastMonth() { const d = new Date(); d.setDate(0); return fmt(d); }

type DatePreset = 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'lastMonth' | 'custom';

const PRESETS: { key: DatePreset; label: string }[] = [
    { key: 'today', label: 'Today' },
    { key: 'yesterday', label: 'Yesterday' },
    { key: '7d', label: 'Last 7 Days' },
    { key: '30d', label: 'Last 30 Days' },
    { key: 'month', label: 'This Month' },
    { key: 'lastMonth', label: 'Last Month' },
    { key: 'custom', label: 'Custom Range' },
];

function getPresetRange(preset: DatePreset): [string, string] {
    switch (preset) {
        case 'today': return [today(), today()];
        case 'yesterday': return [daysAgo(1), daysAgo(1)];
        case '7d': return [daysAgo(7), today()];
        case '30d': return [daysAgo(30), today()];
        case 'month': return [startOfMonth(), today()];
        case 'lastMonth': return [startOfLastMonth(), endOfLastMonth()];
        default: return [daysAgo(7), today()];
    }
}

// ── Formatters ──
function fmtMoney(n: number) { return `KSh ${n.toLocaleString()}`; }
function fmtBytes(b: number) {
    if (b === 0) return '0 B';
    const k = 1024, s = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(b) / Math.log(k));
    return parseFloat((b / Math.pow(k, i)).toFixed(1)) + ' ' + s[i];
}
function pct(a: number, b: number) { return b === 0 ? 0 : Math.round((a / b) * 100); }

// ── Stat Card Component ──
function StatCard({ icon: Icon, label, value, sub, color, bgColor, trend }: {
    icon: React.ElementType; label: string; value: string; sub?: string;
    color: string; bgColor: string; trend?: { value: number; label: string };
}) {
    return (
        <div className="bg-white rounded-2xl border border-gray-200 p-5 relative overflow-hidden group hover:shadow-md transition-all">
            <div className="absolute -right-4 -top-4 w-24 h-24 rounded-full opacity-[0.04] group-hover:opacity-[0.08] transition-opacity"
                style={{ background: `var(--accent-emerald)` }} />
            <div className="flex items-center gap-3 mb-3">
                <div className={`w-10 h-10 ${bgColor} rounded-xl flex items-center justify-center`}>
                    <Icon className={color} size={20} />
                </div>
            </div>
            <p className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Space Grotesk' }}>{value}</p>
            <p className="text-gray-500 text-xs mt-1">{label}</p>
            {sub && <p className="text-gray-400 text-[10px] mt-0.5">{sub}</p>}
            {trend && (
                <div className={`flex items-center gap-1 mt-2 text-xs font-semibold ${trend.value >= 0 ? 'text-emerald-600' : 'text-red-600'}`}>
                    {trend.value >= 0 ? <FiTrendingUp size={12} /> : <FiTrendingDown size={12} />}
                    {Math.abs(trend.value)}% {trend.label}
                </div>
            )}
        </div>
    );
}

// ── Mini Bar Chart (CSS-only) ──
function MiniBarChart({ data, color, label }: { data: { label: string; value: number }[]; color: string; label: string }) {
    const max = Math.max(...data.map(d => d.value), 1);
    return (
        <div>
            <p className="text-gray-500 text-xs font-semibold uppercase tracking-wider mb-3">{label}</p>
            <div className="flex items-end gap-1.5 h-32">
                {data.map((d, i) => (
                    <div key={i} className="flex-1 flex flex-col items-center gap-1">
                        <span className="text-[9px] text-gray-500 font-mono">{d.value > 0 ? d.value : ''}</span>
                        <div
                            className="w-full rounded-t-md transition-all duration-500"
                            style={{
                                height: `${Math.max((d.value / max) * 100, 2)}%`,
                                background: `linear-gradient(to top, ${color}88, ${color})`,
                                minHeight: 2,
                            }}
                        />
                        <span className="text-[9px] text-gray-500 truncate w-full text-center">{d.label}</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ── Donut Chart (CSS-only via conic-gradient) ──
function DonutChart({ segments, total, centerLabel }: {
    segments: { label: string; value: number; color: string }[];
    total: number; centerLabel: string;
}) {
    let cumulative = 0;
    const gradientParts = segments.map(seg => {
        const startPct = (cumulative / total) * 100;
        cumulative += seg.value;
        const endPct = (cumulative / total) * 100;
        return `${seg.color} ${startPct}% ${endPct}%`;
    });
    const gradient = `conic-gradient(${gradientParts.join(', ')})`;

    return (
        <div className="flex items-center gap-6">
            <div className="relative w-28 h-28 flex-shrink-0">
                <div className="w-28 h-28 rounded-full" style={{ background: gradient }} />
                <div className="absolute inset-3 rounded-full bg-white flex items-center justify-center">
                    <div className="text-center">
                        <p className="text-gray-900 font-bold text-sm" style={{ fontFamily: 'Space Grotesk' }}>{total}</p>
                        <p className="text-gray-400 text-[9px] uppercase">{centerLabel}</p>
                    </div>
                </div>
            </div>
            <div className="space-y-2 flex-1">
                {segments.map((seg, i) => (
                    <div key={i} className="flex items-center gap-2">
                        <div className="w-3 h-3 rounded-sm flex-shrink-0" style={{ background: seg.color }} />
                        <span className="text-xs text-gray-600 flex-1">{seg.label}</span>
                        <span className="text-xs font-semibold text-gray-900">{seg.value}</span>
                        <span className="text-[10px] text-gray-400">({pct(seg.value, total)}%)</span>
                    </div>
                ))}
            </div>
        </div>
    );
}

// ── Heatmap Row ──
function HeatRow({ data, label, maxVal, color }: { data: number[]; label: string; maxVal: number; color: string }) {
    return (
        <div className="flex items-center gap-1.5">
            <span className="text-[10px] text-gray-500 w-8 text-right flex-shrink-0">{label}</span>
            {data.map((v, i) => {
                const opacity = maxVal > 0 ? Math.max(0.08, v / maxVal) : 0.08;
                return (
                    <div
                        key={i}
                        className="flex-1 h-5 rounded-sm cursor-default relative group"
                        style={{ background: color, opacity }}
                        title={`${label} ${String(i).padStart(2, '0')}:00 — ${v} txns`}
                    >
                        {v > 0 && (
                            <div className="absolute -top-6 left-1/2 -translate-x-1/2 bg-gray-800 border border-gray-700 rounded px-1.5 py-0.5 text-[9px] text-white whitespace-nowrap opacity-0 group-hover:opacity-100 transition-opacity z-10">
                                {v} txn{v > 1 ? 's' : ''}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

// ═══════════════════════════════════════════
// MAIN REPORTS PAGE
// ═══════════════════════════════════════════

export default function ReportsPage() {
    const [preset, setPreset] = useState<DatePreset>('30d');
    const [fromDate, setFromDate] = useState(daysAgo(30));
    const [toDate, setToDate] = useState(today());
    const [loading, setLoading] = useState(true);
    const [payments, setPayments] = useState<WifiPayment[]>([]);
    const [sessions, setSessions] = useState<WifiSession[]>([]);
    const [vouchers, setVouchers] = useState<WifiVoucher[]>([]);
    const [showPresets, setShowPresets] = useState(false);

    const loadData = useCallback(async () => {
        setLoading(true);
        try {
            const data = await getReportSummary(fromDate, toDate);
            setPayments(data.payments);
            setSessions(data.sessions);
            setVouchers(data.vouchers);
        } catch (err) {
            console.error('Report load error:', err);
            toast.error('Failed to load report data');
        } finally {
            setLoading(false);
        }
    }, [fromDate, toDate]);

    useEffect(() => { loadData(); }, [loadData]);

    const handlePreset = (p: DatePreset) => {
        setPreset(p);
        if (p !== 'custom') {
            const [f, t] = getPresetRange(p);
            setFromDate(f);
            setToDate(t);
        }
        setShowPresets(false);
    };

    // ── Computed Analytics ──
    const analytics = useMemo(() => {
        const completed = payments.filter(p => p.status === 'completed');
        const pending = payments.filter(p => p.status === 'pending');
        const failed = payments.filter(p => p.status === 'failed' || p.status === 'cancelled');

        const totalRevenue = completed.reduce((s, p) => s + (p.amount || 0), 0);
        const avgTransaction = completed.length > 0 ? totalRevenue / completed.length : 0;

        // Revenue by day
        const revenueByDay: Record<string, number> = {};
        const txnsByDay: Record<string, number> = {};
        completed.forEach(p => {
            const day = new Date(p.created_at).toISOString().split('T')[0];
            revenueByDay[day] = (revenueByDay[day] || 0) + (p.amount || 0);
            txnsByDay[day] = (txnsByDay[day] || 0) + 1;
        });

        const revenueChartData = Object.entries(revenueByDay)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([date, amount]) => ({
                label: new Date(date).toLocaleDateString('en-KE', { day: '2-digit', month: 'short' }),
                value: amount,
            }));

        const txnsChartData = Object.entries(txnsByDay)
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([date, count]) => ({
                label: new Date(date).toLocaleDateString('en-KE', { day: '2-digit', month: 'short' }),
                value: count,
            }));

        // Revenue by package
        const revenueByPackage: Record<string, { revenue: number; count: number }> = {};
        completed.forEach(p => {
            const pkg = p.package_name || 'Unknown';
            if (!revenueByPackage[pkg]) revenueByPackage[pkg] = { revenue: 0, count: 0 };
            revenueByPackage[pkg].revenue += p.amount || 0;
            revenueByPackage[pkg].count += 1;
        });
        const packageRanking = Object.entries(revenueByPackage)
            .sort(([, a], [, b]) => b.revenue - a.revenue);

        const packageColors = ['#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444'];

        // Hourly heatmap
        const hourlyData: number[] = new Array(24).fill(0);
        completed.forEach(p => {
            const hour = new Date(p.created_at).getHours();
            hourlyData[hour] += 1;
        });

        // Day of week
        const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const dailyHeatmap: Record<string, number[]> = {};
        dayNames.forEach(d => { dailyHeatmap[d] = new Array(24).fill(0); });
        completed.forEach(p => {
            const d = new Date(p.created_at);
            const day = dayNames[d.getDay()];
            const hour = d.getHours();
            dailyHeatmap[day][hour] += 1;
        });
        const heatmapMax = Math.max(...Object.values(dailyHeatmap).flat(), 1);

        // Unique customers
        const uniquePhones = new Set(completed.map(p => p.phone_number));
        const phoneFreq: Record<string, number> = {};
        completed.forEach(p => { phoneFreq[p.phone_number] = (phoneFreq[p.phone_number] || 0) + 1; });
        const repeatCustomers = Object.values(phoneFreq).filter(f => f > 1).length;
        const topCustomers = Object.entries(phoneFreq)
            .sort(([, a], [, b]) => b - a)
            .slice(0, 5);

        // Payment methods
        const methodCounts: Record<string, number> = {};
        completed.forEach(p => {
            const m = p.payment_method || 'mpesa';
            methodCounts[m] = (methodCounts[m] || 0) + 1;
        });

        // Session stats
        const totalBytesIn = sessions.reduce((s, sess) => s + (sess.bytes_in || 0), 0);
        const totalBytesOut = sessions.reduce((s, sess) => s + (sess.bytes_out || 0), 0);
        const activeSessions = sessions.filter(s => s.status === 'active').length;

        // Conversion rate
        const conversionRate = payments.length > 0 ? pct(completed.length, payments.length) : 0;

        // Period comparison (first half vs second half)
        const mid = new Date((new Date(fromDate).getTime() + new Date(toDate).getTime()) / 2);
        const firstHalf = completed.filter(p => new Date(p.created_at) < mid);
        const secondHalf = completed.filter(p => new Date(p.created_at) >= mid);
        const firstRev = firstHalf.reduce((s, p) => s + (p.amount || 0), 0);
        const secondRev = secondHalf.reduce((s, p) => s + (p.amount || 0), 0);
        const revGrowth = firstRev > 0 ? Math.round(((secondRev - firstRev) / firstRev) * 100) : 0;

        return {
            totalRevenue, avgTransaction, completed, pending, failed,
            revenueChartData, txnsChartData,
            packageRanking, packageColors,
            hourlyData, dailyHeatmap, heatmapMax,
            uniquePhones: uniquePhones.size, repeatCustomers, topCustomers,
            methodCounts,
            totalBytesIn, totalBytesOut, activeSessions,
            conversionRate, revGrowth,
        };
    }, [payments, sessions, fromDate, toDate]);

    // ── CSV Export ──
    const exportCSV = () => {
        const rows = [
            ['Date', 'Time', 'Phone', 'Package', 'Amount', 'Method', 'Status', 'Reference'],
            ...payments.map(p => [
                new Date(p.created_at).toLocaleDateString(),
                new Date(p.created_at).toLocaleTimeString(),
                p.phone_number, p.package_name, String(p.amount),
                p.payment_method, p.status, p.payment_reference || p.jenga_reference || '',
            ]),
        ];
        const csv = rows.map(r => r.map(c => `"${c}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `wifi-report-${fromDate}-to-${toDate}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success('Report exported!');
    };

    // ── Print ──
    const handlePrint = () => window.print();

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-center">
                    <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mx-auto mb-4" />
                    <p className="text-gray-500 text-sm">Loading intelligence reports...</p>
                </div>
            </div>
        );
    }

    return (
        <div className="max-w-[1600px] mx-auto" id="reports-page">
            {/* ═══ HEADER ═══ */}
            <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-gradient-to-br from-violet-500 to-fuchsia-500 rounded-2xl flex items-center justify-center shadow-md shadow-violet-500/20">
                        <FiBarChart2 className="text-white" size={24} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900" style={{ fontFamily: 'Space Grotesk' }}>Billing Intelligence</h1>
                        <p className="text-gray-500 text-sm">Revenue • Transactions • Usage Analytics</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {/* Date Preset Dropdown */}
                    <div className="relative">
                        <button
                            onClick={() => setShowPresets(!showPresets)}
                            className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm font-medium hover:border-violet-500/50 transition-all shadow-sm"
                        >
                            <FiCalendar size={14} className="text-violet-400" />
                            {PRESETS.find(p => p.key === preset)?.label}
                            <FiChevronDown size={14} className={`transition-transform ${showPresets ? 'rotate-180' : ''}`} />
                        </button>
                        {showPresets && (
                            <div className="absolute right-0 top-full mt-1 bg-white border border-gray-200 rounded-xl shadow-xl z-20 overflow-hidden min-w-[180px]">
                                {PRESETS.map(p => (
                                    <button
                                        key={p.key}
                                        onClick={() => handlePreset(p.key)}
                                        className={`w-full text-left px-4 py-2.5 text-sm hover:bg-gray-50 transition-colors flex items-center justify-between ${preset === p.key ? 'text-violet-600 bg-violet-50' : 'text-gray-600'}`}
                                    >
                                        {p.label}
                                        {preset === p.key && <FiCheck size={14} />}
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                    {/* Custom Date Inputs */}
                    {preset === 'custom' && (
                        <div className="flex items-center gap-2">
                            <input type="date" value={fromDate} onChange={e => setFromDate(e.target.value)}
                                className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-700 outline-none focus:border-violet-500" />
                            <span className="text-gray-400 text-sm">to</span>
                            <input type="date" value={toDate} onChange={e => setToDate(e.target.value)}
                                className="bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-700 outline-none focus:border-violet-500" />
                        </div>
                    )}
                    <button onClick={loadData} className="flex items-center gap-1.5 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50 transition-all shadow-sm">
                        <FiRefreshCw size={14} /> Refresh
                    </button>
                    <button onClick={exportCSV} className="flex items-center gap-1.5 px-4 py-2.5 bg-emerald-50 text-emerald-600 border-emerald-200 rounded-xl text-sm hover:bg-emerald-500/20 transition-all border border-emerald-500/20">
                        <FiDownload size={14} /> Export CSV
                    </button>
                    <button onClick={handlePrint} className="flex items-center gap-1.5 px-4 py-2.5 bg-blue-500/10 text-blue-400 rounded-xl text-sm hover:bg-blue-500/20 transition-all border border-blue-500/20">
                        <FiPrinter size={14} /> Print
                    </button>
                </div>
            </div>

            {/* ═══ KPI CARDS ═══ */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6 gap-3 mb-6">
                <StatCard icon={FiDollarSign} label="Total Revenue" value={fmtMoney(analytics.totalRevenue)}
                    color="text-emerald-400" bgColor="bg-emerald-400/10"
                    trend={analytics.revGrowth !== 0 ? { value: analytics.revGrowth, label: 'vs prior' } : undefined} />
                <StatCard icon={FiActivity} label="Transactions" value={String(analytics.completed.length)}
                    sub={`${analytics.pending.length} pending, ${analytics.failed.length} failed`}
                    color="text-cyan-400" bgColor="bg-cyan-400/10" />
                <StatCard icon={FiTrendingUp} label="Avg. Transaction" value={fmtMoney(Math.round(analytics.avgTransaction))}
                    color="text-blue-400" bgColor="bg-blue-400/10" />
                <StatCard icon={FiUsers} label="Unique Customers" value={String(analytics.uniquePhones)}
                    sub={`${analytics.repeatCustomers} repeat`}
                    color="text-purple-400" bgColor="bg-purple-400/10" />
                <StatCard icon={FiZap} label="Conversion Rate" value={`${analytics.conversionRate}%`}
                    sub={`${analytics.completed.length}/${payments.length}`}
                    color="text-amber-400" bgColor="bg-amber-400/10" />
                <StatCard icon={FiWifi} label="Sessions" value={String(sessions.length)}
                    sub={`${analytics.activeSessions} active now`}
                    color="text-rose-400" bgColor="bg-rose-400/10" />
            </div>

            {/* ═══ REVENUE CHART + PACKAGE BREAKDOWN ═══ */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
                {/* Revenue Chart */}
                <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                    <div className="flex items-center justify-between mb-4">
                        <h2 className="text-white font-semibold flex items-center gap-2">
                            <FiTrendingUp className="text-emerald-400" size={16} /> Daily Revenue
                        </h2>
                        <span className="text-emerald-400 font-bold text-lg" style={{ fontFamily: 'Space Grotesk' }}>
                            {fmtMoney(analytics.totalRevenue)}
                        </span>
                    </div>
                    {analytics.revenueChartData.length > 0 ? (
                        <MiniBarChart data={analytics.revenueChartData.slice(-14)} color="#10b981" label="" />
                    ) : (
                        <div className="flex items-center justify-center h-32 text-slate-500 text-sm">No revenue data</div>
                    )}
                </div>

                {/* Package Revenue Breakdown */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                    <h2 className="text-gray-900 font-semibold flex items-center gap-2 mb-4">
                        <FiPieChart className="text-cyan-400" size={16} /> By Package
                    </h2>
                    {analytics.packageRanking.length > 0 ? (
                        <DonutChart
                            segments={analytics.packageRanking.map(([name, d], i) => ({
                                label: name.replace(' UNLIMITED', ''),
                                value: d.count,
                                color: analytics.packageColors[i % analytics.packageColors.length],
                            }))}
                            total={analytics.completed.length}
                            centerLabel="Sales"
                        />
                    ) : (
                        <div className="flex items-center justify-center h-32 text-slate-500 text-sm">No data</div>
                    )}
                </div>
            </div>

            {/* ═══ TRANSACTION HEATMAP + TOP PACKAGES ═══ */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
                {/* Peak Hours Heatmap */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                    <h2 className="text-gray-900 font-semibold flex items-center gap-2 mb-4">
                        <FiClock className="text-amber-400" size={16} /> Peak Hours Heatmap
                    </h2>
                    <div className="space-y-1">
                        <div className="flex items-center gap-1.5 mb-1">
                            <span className="w-8" />
                            {[...Array(24)].map((_, i) => (
                                <span key={i} className="flex-1 text-center text-[8px] text-gray-400">
                                    {i % 3 === 0 ? `${String(i).padStart(2, '0')}` : ''}
                                </span>
                            ))}
                        </div>
                        {['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map(day => (
                            <HeatRow key={day} data={analytics.dailyHeatmap[day]} label={day} maxVal={analytics.heatmapMax} color="#10b981" />
                        ))}
                    </div>
                    <div className="flex items-center justify-between mt-3 text-[10px] text-slate-500">
                        <span>Less active</span>
                        <div className="flex gap-0.5">
                            {[0.1, 0.3, 0.5, 0.7, 1].map((o, i) => (
                                <div key={i} className="w-4 h-2.5 rounded-sm" style={{ background: '#10b981', opacity: o }} />
                            ))}
                        </div>
                        <span>More active</span>
                    </div>
                </div>

                {/* Package Revenue Ranking */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                    <h2 className="text-gray-900 font-semibold flex items-center gap-2 mb-4">
                        <FiTag className="text-violet-400" size={16} /> Package Performance
                    </h2>
                    <div className="space-y-3">
                        {analytics.packageRanking.length > 0 ? analytics.packageRanking.map(([name, data], i) => {
                            const maxRev = analytics.packageRanking[0][1].revenue;
                            return (
                                <div key={name} className="group">
                                    <div className="flex items-center justify-between text-sm mb-1">
                                        <span className="text-slate-300 flex items-center gap-2">
                                            <span className="w-5 h-5 rounded-md flex items-center justify-center text-[10px] font-bold text-white"
                                                style={{ background: analytics.packageColors[i % analytics.packageColors.length] }}>
                                                {i + 1}
                                            </span>
                                            {name.replace(' UNLIMITED', '')}
                                        </span>
                                        <span className="text-emerald-400 font-semibold">{fmtMoney(data.revenue)}</span>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        <div className="flex-1 h-2 bg-gray-100 rounded-full overflow-hidden">
                                            <div className="h-full rounded-full transition-all duration-700 group-hover:brightness-125"
                                                style={{
                                                    width: `${(data.revenue / maxRev) * 100}%`,
                                                    background: `linear-gradient(to right, ${analytics.packageColors[i % analytics.packageColors.length]}88, ${analytics.packageColors[i % analytics.packageColors.length]})`,
                                                }} />
                                        </div>
                                        <span className="text-[10px] text-slate-500 w-16 text-right">{data.count} sales</span>
                                    </div>
                                </div>
                            );
                        }) : (
                            <div className="text-center py-8 text-slate-500 text-sm">No package data</div>
                        )}
                    </div>
                </div>
            </div>

            {/* ═══ CUSTOMER INSIGHTS + INTERNET USAGE ═══ */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 mb-6">
                {/* Customer Intelligence */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                    <h2 className="text-gray-900 font-semibold flex items-center gap-2 mb-4">
                        <FiUsers className="text-purple-400" size={16} /> Customer Intelligence
                    </h2>
                    <div className="grid grid-cols-2 gap-3 mb-5">
                        <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                            <p className="text-2xl font-bold text-white" style={{ fontFamily: 'Space Grotesk' }}>{analytics.uniquePhones}</p>
                            <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Unique Customers</p>
                        </div>
                        <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                            <p className="text-2xl font-bold text-violet-400" style={{ fontFamily: 'Space Grotesk' }}>{analytics.repeatCustomers}</p>
                            <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Repeat Customers</p>
                        </div>
                        <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                            <p className="text-2xl font-bold text-cyan-400" style={{ fontFamily: 'Space Grotesk' }}>
                                {analytics.uniquePhones > 0 ? pct(analytics.repeatCustomers, analytics.uniquePhones) : 0}%
                            </p>
                            <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Retention Rate</p>
                        </div>
                        <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                            <p className="text-2xl font-bold text-amber-400" style={{ fontFamily: 'Space Grotesk' }}>
                                {analytics.uniquePhones > 0 ? (analytics.completed.length / analytics.uniquePhones).toFixed(1) : 0}
                            </p>
                            <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Avg Purchases</p>
                        </div>
                    </div>
                    {/* Top Customers */}
                    <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Top Customers</p>
                    <div className="space-y-2">
                        {analytics.topCustomers.map(([phone, count], i) => (
                            <div key={phone} className="flex items-center justify-between px-3 py-2 bg-gray-50 rounded-lg border border-gray-100">
                                <div className="flex items-center gap-2">
                                    <span className="w-5 h-5 rounded-full bg-purple-500/20 text-purple-400 text-[10px] font-bold flex items-center justify-center">
                                        {i + 1}
                                    </span>
                                    <span className="text-sm font-mono text-gray-700">{phone}</span>
                                </div>
                                <span className="text-xs font-semibold text-white">{count} purchase{count > 1 ? 's' : ''}</span>
                            </div>
                        ))}
                        {analytics.topCustomers.length === 0 && (
                            <p className="text-slate-500 text-sm text-center py-3">No customer data</p>
                        )}
                    </div>
                </div>

                {/* Internet Usage */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                    <h2 className="text-gray-900 font-semibold flex items-center gap-2 mb-4">
                        <FiActivity className="text-rose-400" size={16} /> Internet Usage
                    </h2>
                    <div className="grid grid-cols-2 gap-3 mb-5">
                        <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                            <div className="flex items-center gap-2 mb-1">
                                <FiDownload className="text-cyan-400" size={14} />
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Downloaded</p>
                            </div>
                            <p className="text-2xl font-bold text-cyan-400" style={{ fontFamily: 'Space Grotesk' }}>
                                {fmtBytes(analytics.totalBytesIn)}
                            </p>
                        </div>
                        <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                            <div className="flex items-center gap-2 mb-1">
                                <FiUpload className="text-purple-400" size={14} />
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Uploaded</p>
                            </div>
                            <p className="text-2xl font-bold text-purple-400" style={{ fontFamily: 'Space Grotesk' }}>
                                {fmtBytes(analytics.totalBytesOut)}
                            </p>
                        </div>
                        <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                            <div className="flex items-center gap-2 mb-1">
                                <FiWifi className="text-emerald-400" size={14} />
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Total Data</p>
                            </div>
                            <p className="text-2xl font-bold text-emerald-400" style={{ fontFamily: 'Space Grotesk' }}>
                                {fmtBytes(analytics.totalBytesIn + analytics.totalBytesOut)}
                            </p>
                        </div>
                        <div className="bg-gray-50 rounded-xl p-3 border border-gray-100">
                            <div className="flex items-center gap-2 mb-1">
                                <FiUsers className="text-amber-400" size={14} />
                                <p className="text-[10px] text-slate-500 uppercase tracking-wider font-semibold">Total Sessions</p>
                            </div>
                            <p className="text-2xl font-bold text-amber-400" style={{ fontFamily: 'Space Grotesk' }}>{sessions.length}</p>
                        </div>
                    </div>
                    {/* Voucher Stats */}
                    <p className="text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Voucher Status</p>
                    {vouchers.length > 0 ? (
                        <DonutChart
                            segments={[
                                { label: 'Unused', value: vouchers.filter(v => v.status === 'unused').length, color: '#10b981' },
                                { label: 'Active', value: vouchers.filter(v => v.status === 'active').length, color: '#06b6d4' },
                                { label: 'Expired', value: vouchers.filter(v => v.status === 'expired').length, color: '#f59e0b' },
                                { label: 'Revoked', value: vouchers.filter(v => v.status === 'revoked').length, color: '#ef4444' },
                            ].filter(s => s.value > 0)}
                            total={vouchers.length}
                            centerLabel="Vouchers"
                        />
                    ) : (
                        <p className="text-slate-500 text-sm text-center py-3">No voucher data</p>
                    )}
                </div>
            </div>

            {/* ═══ TRANSACTIONS BY HOUR + PAYMENT METHODS ═══ */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
                {/* Hourly Distribution */}
                <div className="lg:col-span-2 bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                    <h2 className="text-gray-900 font-semibold flex items-center gap-2 mb-4">
                        <FiClock className="text-cyan-400" size={16} /> Transactions by Hour
                    </h2>
                    <MiniBarChart
                        data={analytics.hourlyData.map((v, i) => ({
                            label: `${String(i).padStart(2, '0')}`,
                            value: v,
                        }))}
                        color="#06b6d4"
                        label=""
                    />
                </div>

                {/* Payment Methods */}
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                    <h2 className="text-gray-900 font-semibold flex items-center gap-2 mb-4">
                        <HiOutlineSignal className="text-green-400" size={16} /> Payment Methods
                    </h2>
                    {Object.entries(analytics.methodCounts).length > 0 ? (
                        <div className="space-y-3">
                            {Object.entries(analytics.methodCounts).sort(([, a], [, b]) => b - a).map(([method, count]) => {
                                const colors: Record<string, string> = {
                                    mpesa: '#22c55e', 'jenga_mobile': '#059669', airtel: '#ef4444', equitel: '#3b82f6',
                                };
                                const icons: Record<string, string> = {
                                    mpesa: '📱', 'jenga_mobile': '🏦', airtel: '📡', equitel: '💳',
                                };
                                return (
                                    <div key={method}>
                                        <div className="flex items-center justify-between text-sm mb-1">
                                            <span className="text-slate-300">{icons[method] || '💰'} {method.replace('_', ' ').toUpperCase()}</span>
                                            <span className="font-semibold text-white">{count}</span>
                                        </div>
                                        <div className="h-2 bg-gray-100 rounded-full overflow-hidden">
                                            <div className="h-full rounded-full"
                                                style={{
                                                    width: `${pct(count, analytics.completed.length)}%`,
                                                    background: colors[method] || '#6366f1',
                                                }} />
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    ) : (
                        <div className="text-center py-8 text-slate-500 text-sm">No payment data</div>
                    )}
                </div>
            </div>

            {/* ═══ DAILY TRANSACTIONS TABLE ═══ */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 mb-6">
                <h2 className="text-gray-900 font-semibold flex items-center gap-2 mb-4">
                    <FiBarChart2 className="text-violet-400" size={16} /> Daily Transactions Summary
                </h2>
                <div className="overflow-x-auto">
                    <table className="data-table">
                        <thead>
                            <tr>
                                <th>Date</th>
                                <th>Transactions</th>
                                <th>Revenue</th>
                                <th>Avg. Amount</th>
                                <th>Trend</th>
                            </tr>
                        </thead>
                        <tbody>
                            {analytics.txnsChartData.length > 0 ? analytics.txnsChartData.map((d, i) => {
                                const rev = analytics.revenueChartData[i]?.value || 0;
                                const avg = d.value > 0 ? Math.round(rev / d.value) : 0;
                                const prevRev = i > 0 ? (analytics.revenueChartData[i - 1]?.value || 0) : rev;
                                const change = prevRev > 0 ? Math.round(((rev - prevRev) / prevRev) * 100) : 0;
                                return (
                                    <tr key={d.label}>
                                        <td className="font-medium text-gray-900">{d.label}</td>
                                        <td><span className="badge badge-info">{d.value}</span></td>
                                        <td className="font-semibold text-emerald-400">{fmtMoney(rev)}</td>
                                        <td className="text-slate-300">{fmtMoney(avg)}</td>
                                        <td>
                                            {i > 0 && (
                                                <span className={`flex items-center gap-1 text-xs font-semibold ${change >= 0 ? 'text-emerald-400' : 'text-red-400'}`}>
                                                    {change >= 0 ? <FiTrendingUp size={12} /> : <FiTrendingDown size={12} />}
                                                    {Math.abs(change)}%
                                                </span>
                                            )}
                                        </td>
                                    </tr>
                                );
                            }) : (
                                <tr><td colSpan={5} className="text-center py-8 text-slate-500">No transaction data for this period</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* ═══ FINANCIAL SUMMARY ═══ */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 mb-8">
                <h2 className="text-gray-900 font-semibold flex items-center gap-2 mb-4">
                    <FiDollarSign className="text-emerald-400" size={16} /> Financial Summary
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    <div className="bg-gradient-to-br from-emerald-500/10 to-cyan-500/10 border border-emerald-500/15 rounded-2xl p-6 text-center">
                        <p className="text-[10px] text-slate-400 uppercase tracking-[2px] font-bold mb-2">Gross Revenue</p>
                        <p className="text-3xl font-bold text-emerald-400" style={{ fontFamily: 'Space Grotesk' }}>
                            {fmtMoney(analytics.totalRevenue)}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">{analytics.completed.length} successful payments</p>
                    </div>
                    <div className="bg-gradient-to-br from-amber-500/10 to-orange-500/10 border border-amber-500/15 rounded-2xl p-6 text-center">
                        <p className="text-[10px] text-slate-400 uppercase tracking-[2px] font-bold mb-2">Pending Revenue</p>
                        <p className="text-3xl font-bold text-amber-400" style={{ fontFamily: 'Space Grotesk' }}>
                            {fmtMoney(analytics.pending.reduce((s, p) => s + (p.amount || 0), 0))}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">{analytics.pending.length} pending transactions</p>
                    </div>
                    <div className="bg-gradient-to-br from-red-500/10 to-rose-500/10 border border-red-500/15 rounded-2xl p-6 text-center">
                        <p className="text-[10px] text-slate-400 uppercase tracking-[2px] font-bold mb-2">Failed/Cancelled</p>
                        <p className="text-3xl font-bold text-red-400" style={{ fontFamily: 'Space Grotesk' }}>
                            {fmtMoney(analytics.failed.reduce((s, p) => s + (p.amount || 0), 0))}
                        </p>
                        <p className="text-xs text-slate-500 mt-1">{analytics.failed.length} failed transactions</p>
                    </div>
                </div>
            </div>

            {/* Footer */}
            <div className="text-center text-gray-400 text-xs pb-8">
                <p>AlphaBN WiFi • Billing Intelligence Report • Generated {new Date().toLocaleString('en-KE')}</p>
            </div>
        </div>
    );
}
