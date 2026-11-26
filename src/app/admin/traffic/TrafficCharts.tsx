'use client';

import { useState, useMemo } from 'react';
import {
    FiTrendingUp, FiActivity, FiPieChart,
    FiZap, FiAlertTriangle, FiArrowUpRight, FiArrowDownRight,
    FiClock, FiSun, FiMoon, FiPackage, FiEye
} from 'react-icons/fi';

export interface TrafficPoint {
    label: string;
    fullLabel: string;
    download: number;
    upload: number;
    total: number;
    sessions: number;
    revenue: number;
}

export interface ComparisonPoint {
    indexLabel: string;
    currentTotal: number;
    previousTotal: number;
    currentDown: number;
    previousDown: number;
}

export interface PackageComparisonItem {
    packageName: string;
    speedLimit: string;
    usersCount: number;
    onlineCount: number;
    download: number;
    upload: number;
    total: number;
    revenue: number;
    avgPerUser: number;
}

export interface HeavyUserItem {
    recordId: string;
    user: string;
    phoneNumber: string;
    mpesaReference: string;
    packageName: string;
    speedLimit: string;
    address: string;
    macAddress: string;
    bytesIn: number;
    bytesOut: number;
    totalBytes: number;
    uptimeSeconds: number;
    uptime: string;
    isOnline: boolean;
    status: string;
    amountPaid: number;
    sharePct: number;
    burnRateBytesPerHour: number;
}

export interface HourlyHeatmapCell {
    total: number;
    download: number;
    upload: number;
    sessions: number;
}

export interface HourlyHeatmapDay {
    day: string;
    hours: HourlyHeatmapCell[];
}

export interface PurchasedPackageSummaryRow {
    packageName: string;
    speedLimit: string;
    durationHours: number;
    price: number;
    purchasesCount: number;
    onlineCount: number;
    activeCount: number;
    expiredCount: number;
    download: number;
    upload: number;
    total: number;
    revenue: number;
    avgBytesPerPurchase: number;
    avgUptimeSeconds: number;
    avgDurationUsedPct: number;
    peakUser: string;
    peakUserBytes: number;
    mbPerShilling: number;
}

export interface PurchasedPackageSessionRow {
    recordId: string;
    user: string;
    phoneNumber: string;
    mpesaReference: string;
    packageName: string;
    speedLimit: string;
    durationHours: number;
    amountPaid: number;
    bytesIn: number;
    bytesOut: number;
    totalBytes: number;
    uptime: string;
    uptimeSeconds: number;
    timeUsedPct: number;
    isOnline: boolean;
    status: string;
    startedAt: string;
    expiresAt: string;
}

export function formatBytes(bytes: number): string {
    if (!bytes || bytes <= 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.min(Math.floor(Math.log(bytes) / Math.log(k)), sizes.length - 1);
    return `${parseFloat((bytes / Math.pow(k, i)).toFixed(i >= 3 ? 2 : 1))} ${sizes[i]}`;
}

// ── 1. Multi-Series Interactive Linear SVG Chart ──
export function TrafficLinearChart({
    points,
    title,
    subtitle,
    emptyMessage,
}: {
    points: TrafficPoint[];
    title: string;
    subtitle: string;
    emptyMessage: string;
}) {
    const [hoverIdx, setHoverIdx] = useState<number | null>(null);
    const [showTotal, setShowTotal] = useState(true);
    const [showDown, setShowDown] = useState(true);
    const [showUp, setShowUp] = useState(true);

    const W = 820;
    const H = 260;
    const PAD_L = 62;
    const PAD_R = 18;
    const PAD_T = 18;
    const PAD_B = 34;
    const plotW = W - PAD_L - PAD_R;
    const plotH = H - PAD_T - PAD_B;

    const maxVal = useMemo(() => {
        if (!points.length) return 1024;
        const candidates: number[] = [];
        points.forEach((p) => {
            if (showTotal) candidates.push(p.total);
            if (showDown) candidates.push(p.download);
            if (showUp) candidates.push(p.upload);
        });
        return Math.max(...candidates, 1024);
    }, [points, showTotal, showDown, showUp]);

    const getX = (i: number) => {
        if (points.length <= 1) return PAD_L + plotW / 2;
        return PAD_L + (i / (points.length - 1)) * plotW;
    };
    const getY = (val: number) => PAD_T + plotH - (Math.max(0, val) / maxVal) * plotH;

    const buildLine = (accessor: (p: TrafficPoint) => number) =>
        points.map((p, i) => `${getX(i).toFixed(1)},${getY(accessor(p)).toFixed(1)}`).join(' ');

    const buildArea = (accessor: (p: TrafficPoint) => number) => {
        if (!points.length) return '';
        const firstX = getX(0).toFixed(1);
        const lastX = getX(points.length - 1).toFixed(1);
        const baseY = (PAD_T + plotH).toFixed(1);
        const linePts = points.map((p, i) => `${getX(i).toFixed(1)},${getY(accessor(p)).toFixed(1)}`).join(' L ');
        return `M ${firstX},${baseY} L ${linePts} L ${lastX},${baseY} Z`;
    };

    const yTicks = [0, 0.25, 0.5, 0.75, 1];
    const activePoint = hoverIdx !== null && points[hoverIdx] ? points[hoverIdx] : null;
    const xLabelStep = Math.max(1, Math.ceil(points.length / 8));

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-start justify-between gap-4 flex-wrap mb-4">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiActivity className="text-emerald-600" size={17} />
                        {title}
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setShowTotal(!showTotal)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                            showTotal ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-gray-50 text-gray-400 border-gray-200'
                        }`}
                    >
                        <span className="w-2 h-2 rounded-full bg-emerald-500" /> Total
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowDown(!showDown)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                            showDown ? 'bg-cyan-50 text-cyan-700 border-cyan-200' : 'bg-gray-50 text-gray-400 border-gray-200'
                        }`}
                    >
                        <span className="w-2 h-2 rounded-full bg-cyan-500" /> Download
                    </button>
                    <button
                        type="button"
                        onClick={() => setShowUp(!showUp)}
                        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                            showUp ? 'bg-violet-50 text-violet-700 border-violet-200' : 'bg-gray-50 text-gray-400 border-gray-200'
                        }`}
                    >
                        <span className="w-2 h-2 rounded-full bg-violet-500" /> Upload
                    </button>
                </div>
            </div>

            {points.length === 0 ? (
                <div className="h-[240px] flex items-center justify-center border border-dashed border-gray-200 rounded-xl bg-gray-50/50 text-center px-4">
                    <div>
                        <FiActivity className="mx-auto text-gray-300 mb-2" size={28} />
                        <p className="text-sm text-gray-500 font-medium">{emptyMessage}</p>
                    </div>
                </div>
            ) : (
                <div className="relative">
                    {/* Hover Summary Bar */}
                    <div className="min-h-[30px] mb-2 flex items-center justify-between flex-wrap gap-2 px-3 py-1.5 rounded-xl bg-gray-50 border border-gray-100 text-xs">
                        {activePoint ? (
                            <>
                                <span className="font-semibold text-gray-800">{activePoint.fullLabel}</span>
                                <div className="flex items-center gap-4 flex-wrap">
                                    <span className="text-emerald-700 font-semibold">Total: {formatBytes(activePoint.total)}</span>
                                    <span className="text-cyan-700 font-semibold">↓ {formatBytes(activePoint.download)}</span>
                                    <span className="text-violet-700 font-semibold">↑ {formatBytes(activePoint.upload)}</span>
                                    <span className="text-gray-600">{activePoint.sessions} session{activePoint.sessions === 1 ? '' : 's'}</span>
                                    {activePoint.revenue > 0 && (
                                        <span className="text-amber-700 font-semibold">KSh {activePoint.revenue.toLocaleString()}</span>
                                    )}
                                </div>
                            </>
                        ) : (
                            <span className="text-gray-400">Hover over any point on the chart to inspect exact traffic metrics</span>
                        )}
                    </div>

                    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible select-none">
                        <defs>
                            <linearGradient id="areaTotal" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#10b981" stopOpacity="0.20" />
                                <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                            </linearGradient>
                            <linearGradient id="areaDown" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#06b6d4" stopOpacity="0.16" />
                                <stop offset="100%" stopColor="#06b6d4" stopOpacity="0.01" />
                            </linearGradient>
                            <linearGradient id="areaUp" x1="0" y1="0" x2="0" y2="1">
                                <stop offset="0%" stopColor="#8b5cf6" stopOpacity="0.14" />
                                <stop offset="100%" stopColor="#8b5cf6" stopOpacity="0.01" />
                            </linearGradient>
                        </defs>

                        {/* Horizontal Gridlines */}
                        {yTicks.map((t, i) => {
                            const y = PAD_T + plotH - t * plotH;
                            const val = maxVal * t;
                            return (
                                <g key={i}>
                                    <line
                                        x1={PAD_L}
                                        y1={y}
                                        x2={W - PAD_R}
                                        y2={y}
                                        stroke="#e5e7eb"
                                        strokeDasharray={t === 0 ? undefined : '4 4'}
                                        strokeWidth={1}
                                    />
                                    <text x={PAD_L - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#6b7280">
                                        {formatBytes(val)}
                                    </text>
                                </g>
                            );
                        })}

                        {/* Areas */}
                        {showTotal && points.length > 1 && <path d={buildArea((p) => p.total)} fill="url(#areaTotal)" />}
                        {showDown && points.length > 1 && <path d={buildArea((p) => p.download)} fill="url(#areaDown)" />}
                        {showUp && points.length > 1 && <path d={buildArea((p) => p.upload)} fill="url(#areaUp)" />}

                        {/* Linear Polylines */}
                        {showTotal && points.length > 1 && (
                            <polyline fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinejoin="round" points={buildLine((p) => p.total)} />
                        )}
                        {showDown && points.length > 1 && (
                            <polyline fill="none" stroke="#06b6d4" strokeWidth="2.2" strokeLinejoin="round" points={buildLine((p) => p.download)} />
                        )}
                        {showUp && points.length > 1 && (
                            <polyline fill="none" stroke="#8b5cf6" strokeWidth="2" strokeLinejoin="round" strokeDasharray="5 3" points={buildLine((p) => p.upload)} />
                        )}

                        {/* Hover crosshair */}
                        {hoverIdx !== null && points[hoverIdx] && (
                            <line
                                x1={getX(hoverIdx)}
                                y1={PAD_T}
                                x2={getX(hoverIdx)}
                                y2={PAD_T + plotH}
                                stroke="#9ca3af"
                                strokeDasharray="3 3"
                                strokeWidth={1}
                            />
                        )}

                        {/* Data points + hit targets + X-axis labels */}
                        {points.map((p, i) => {
                            const x = getX(i);
                            const isHover = hoverIdx === i;
                            return (
                                <g key={`${p.label}-${i}`}>
                                    {showTotal && (
                                        <circle
                                            cx={x}
                                            cy={getY(p.total)}
                                            r={isHover ? 5.5 : 3.2}
                                            fill="#10b981"
                                            stroke="#ffffff"
                                            strokeWidth={1.5}
                                        />
                                    )}
                                    {showDown && (
                                        <circle
                                            cx={x}
                                            cy={getY(p.download)}
                                            r={isHover ? 5 : 2.8}
                                            fill="#06b6d4"
                                            stroke="#ffffff"
                                            strokeWidth={1.5}
                                        />
                                    )}
                                    {showUp && (
                                        <circle
                                            cx={x}
                                            cy={getY(p.upload)}
                                            r={isHover ? 4.5 : 2.5}
                                            fill="#8b5cf6"
                                            stroke="#ffffff"
                                            strokeWidth={1.5}
                                        />
                                    )}
                                    {(i % xLabelStep === 0 || i === points.length - 1) && (
                                        <text x={x} y={H - 10} textAnchor="middle" fontSize="10" fill="#6b7280">
                                            {p.label}
                                        </text>
                                    )}
                                    <rect
                                        x={x - Math.max(12, plotW / Math.max(points.length, 1) / 2)}
                                        y={PAD_T}
                                        width={Math.max(24, plotW / Math.max(points.length, 1))}
                                        height={plotH + 10}
                                        fill="transparent"
                                        className="cursor-pointer"
                                        onMouseEnter={() => setHoverIdx(i)}
                                        onMouseLeave={() => setHoverIdx(null)}
                                    />
                                </g>
                            );
                        })}
                    </svg>
                </div>
            )}
        </div>
    );
}

// ── 2. Period A vs Period B Massive Comparison Linear Chart ──
export function PeriodComparisonChart({
    points,
    currentTotal,
    previousTotal,
    currentSessions,
    previousSessions,
}: {
    points: ComparisonPoint[];
    currentTotal: number;
    previousTotal: number;
    currentSessions: number;
    previousSessions: number;
}) {
    const [hoverIdx, setHoverIdx] = useState<number | null>(null);
    const W = 540;
    const H = 220;
    const PAD_L = 56;
    const PAD_R = 14;
    const PAD_T = 16;
    const PAD_B = 30;
    const plotW = W - PAD_L - PAD_R;
    const plotH = H - PAD_T - PAD_B;

    const maxVal = Math.max(
        ...points.flatMap((p) => [p.currentTotal, p.previousTotal]),
        1024
    );

    const getX = (i: number) =>
        points.length <= 1 ? PAD_L + plotW / 2 : PAD_L + (i / (points.length - 1)) * plotW;
    const getY = (val: number) => PAD_T + plotH - (Math.max(0, val) / maxVal) * plotH;

    const growthPct = previousTotal > 0 ? Math.round(((currentTotal - previousTotal) / previousTotal) * 100) : currentTotal > 0 ? 100 : 0;
    const sessGrowthPct = previousSessions > 0 ? Math.round(((currentSessions - previousSessions) / previousSessions) * 100) : currentSessions > 0 ? 100 : 0;

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiTrendingUp className="text-blue-600" size={17} />
                        Period-Over-Period Linear Comparison
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">Second-half window vs first-half baseline consumption</p>
                </div>
                <div className="flex items-center gap-2">
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        growthPct >= 0 ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'
                    }`}>
                        {growthPct >= 0 ? <FiArrowUpRight size={13} /> : <FiArrowDownRight size={13} />}
                        {growthPct >= 0 ? '+' : ''}{growthPct}% Traffic
                    </span>
                    <span className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold ${
                        sessGrowthPct >= 0 ? 'bg-blue-50 text-blue-700 border border-blue-200' : 'bg-amber-50 text-amber-700 border border-amber-200'
                    }`}>
                        {sessGrowthPct >= 0 ? '+' : ''}{sessGrowthPct}% Sessions
                    </span>
                </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mb-4">
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
                    <p className="text-[11px] font-medium text-emerald-700">Current Half Traffic</p>
                    <p className="text-lg font-bold text-gray-900 mt-0.5">{formatBytes(currentTotal)}</p>
                    <p className="text-[11px] text-gray-500">{currentSessions} sessions</p>
                </div>
                <div className="p-3 rounded-xl bg-gray-50 border border-gray-200">
                    <p className="text-[11px] font-medium text-gray-600">Prior Half Baseline</p>
                    <p className="text-lg font-bold text-gray-900 mt-0.5">{formatBytes(previousTotal)}</p>
                    <p className="text-[11px] text-gray-500">{previousSessions} sessions</p>
                </div>
            </div>

            {points.length === 0 ? (
                <div className="h-[170px] flex items-center justify-center border border-dashed border-gray-200 rounded-xl bg-gray-50/50 text-xs text-gray-400">
                    Not enough timeline buckets to compare periods yet
                </div>
            ) : (
                <div>
                    <div className="flex items-center justify-between text-xs mb-2 px-2">
                        <div className="flex items-center gap-4">
                            <span className="inline-flex items-center gap-1.5 text-gray-700 font-medium">
                                <span className="w-3 h-0.5 bg-blue-600 inline-block" /> Current Window
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-gray-500">
                                <span className="w-3 h-0.5 bg-gray-400 inline-block border-t border-dashed border-gray-500" /> Prior Baseline
                            </span>
                        </div>
                        {hoverIdx !== null && points[hoverIdx] && (
                            <span className="text-gray-700 font-medium">
                                {points[hoverIdx].indexLabel}: {formatBytes(points[hoverIdx].currentTotal)} vs {formatBytes(points[hoverIdx].previousTotal)}
                            </span>
                        )}
                    </div>
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible select-none">
                        {[0, 0.5, 1].map((t, i) => {
                            const y = PAD_T + plotH - t * plotH;
                            return (
                                <g key={i}>
                                    <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="#e5e7eb" strokeDasharray={t === 0 ? undefined : '4 4'} />
                                    <text x={PAD_L - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#6b7280">
                                        {formatBytes(maxVal * t)}
                                    </text>
                                </g>
                            );
                        })}
                        {points.length > 1 && (
                            <>
                                <polyline
                                    fill="none"
                                    stroke="#9ca3af"
                                    strokeWidth="2"
                                    strokeDasharray="5 4"
                                    points={points.map((p, i) => `${getX(i).toFixed(1)},${getY(p.previousTotal).toFixed(1)}`).join(' ')}
                                />
                                <polyline
                                    fill="none"
                                    stroke="#2563eb"
                                    strokeWidth="2.5"
                                    points={points.map((p, i) => `${getX(i).toFixed(1)},${getY(p.currentTotal).toFixed(1)}`).join(' ')}
                                />
                            </>
                        )}
                        {points.map((p, i) => {
                            const x = getX(i);
                            return (
                                <g key={i}>
                                    <circle cx={x} cy={getY(p.previousTotal)} r={hoverIdx === i ? 4.5 : 2.5} fill="#9ca3af" />
                                    <circle cx={x} cy={getY(p.currentTotal)} r={hoverIdx === i ? 5 : 3} fill="#2563eb" stroke="#fff" strokeWidth={1.5} />
                                    <text x={x} y={H - 8} textAnchor="middle" fontSize="10" fill="#6b7280">
                                        {p.indexLabel}
                                    </text>
                                    <rect
                                        x={x - 16}
                                        y={PAD_T}
                                        width={32}
                                        height={plotH + 8}
                                        fill="transparent"
                                        className="cursor-pointer"
                                        onMouseEnter={() => setHoverIdx(i)}
                                        onMouseLeave={() => setHoverIdx(null)}
                                    />
                                </g>
                            );
                        })}
                    </svg>
                </div>
            )}
        </div>
    );
}

// ── 3. Heavy-User Concentration (Pareto / Lorenz Linear Curve) ──
export function HeavyConcentrationChart({
    sortedTotals,
    heavyThresholdBytes,
}: {
    sortedTotals: number[];
    heavyThresholdBytes: number;
}) {
    const W = 540;
    const H = 220;
    const PAD_L = 48;
    const PAD_R = 16;
    const PAD_T = 16;
    const PAD_B = 30;
    const plotW = W - PAD_L - PAD_R;
    const plotH = H - PAD_T - PAD_B;

    const totalSum = sortedTotals.reduce((s, v) => s + v, 0);
    const heavyCount = sortedTotals.filter((v) => v >= heavyThresholdBytes).length;
    const heavySum = sortedTotals.filter((v) => v >= heavyThresholdBytes).reduce((s, v) => s + v, 0);
    const heavySharePct = totalSum > 0 ? Math.round((heavySum / totalSum) * 100) : 0;

    // Top 20% share calculation
    const top20Count = sortedTotals.length > 0 ? Math.max(1, Math.ceil(sortedTotals.length * 0.2)) : 0;
    const top20Sum = sortedTotals.slice(0, top20Count).reduce((s, v) => s + v, 0);
    const top20Pct = totalSum > 0 ? Math.round((top20Sum / totalSum) * 100) : 0;

    const curvePoints = useMemo(() => {
        if (!sortedTotals.length || totalSum <= 0) return [];
        const pts: { xPct: number; yPct: number }[] = [{ xPct: 0, yPct: 0 }];
        let running = 0;
        sortedTotals.forEach((v, idx) => {
            running += v;
            pts.push({
                xPct: ((idx + 1) / sortedTotals.length) * 100,
                yPct: (running / totalSum) * 100,
            });
        });
        return pts;
    }, [sortedTotals, totalSum]);

    const getX = (pct: number) => PAD_L + (pct / 100) * plotW;
    const getY = (pct: number) => PAD_T + plotH - (pct / 100) * plotH;

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiZap className="text-orange-500" size={17} />
                        Bandwidth Concentration (Heavy User Pareto Curve)
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">Cumulative % of users (heaviest first) vs % of total traffic consumed</p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
                    Top 20% = {top20Pct}% of traffic
                </span>
            </div>

            <div className="grid grid-cols-3 gap-2.5 mb-4">
                <div className="p-3 rounded-xl bg-orange-50/70 border border-orange-100">
                    <p className="text-[11px] font-medium text-orange-700">Heavy Users</p>
                    <p className="text-lg font-bold text-gray-900">{heavyCount}</p>
                    <p className="text-[10px] text-gray-500">≥ {formatBytes(heavyThresholdBytes)}</p>
                </div>
                <div className="p-3 rounded-xl bg-rose-50/70 border border-rose-100">
                    <p className="text-[11px] font-medium text-rose-700">Heavy Share</p>
                    <p className="text-lg font-bold text-gray-900">{heavySharePct}%</p>
                    <p className="text-[10px] text-gray-500">{formatBytes(heavySum)}</p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
                    <p className="text-[11px] font-medium text-emerald-700">Top 20% Impact</p>
                    <p className="text-lg font-bold text-gray-900">{top20Pct}%</p>
                    <p className="text-[10px] text-gray-500">{top20Count} user{top20Count === 1 ? '' : 's'}</p>
                </div>
            </div>

            {curvePoints.length <= 1 ? (
                <div className="h-[170px] flex items-center justify-center border border-dashed border-gray-200 rounded-xl bg-gray-50/50 text-xs text-gray-400">
                    Waiting for byte consumption data to plot Pareto curve
                </div>
            ) : (
                <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible select-none">
                    {[0, 25, 50, 75, 100].map((t) => {
                        const y = getY(t);
                        return (
                            <g key={t}>
                                <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="#e5e7eb" strokeDasharray={t === 0 ? undefined : '4 4'} />
                                <text x={PAD_L - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#6b7280">{t}%</text>
                            </g>
                        );
                    })}
                    {[0, 20, 50, 80, 100].map((x) => (
                        <text key={x} x={getX(x)} y={H - 8} textAnchor="middle" fontSize="10" fill="#6b7280">
                            {x}% users
                        </text>
                    ))}

                    {/* Equality line (45 deg) */}
                    <line x1={getX(0)} y1={getY(0)} x2={getX(100)} y2={getY(100)} stroke="#cbd5e1" strokeWidth="1.5" strokeDasharray="5 4" />

                    {/* Area under Pareto curve */}
                    <path
                        d={`M ${getX(0)},${getY(0)} L ${curvePoints.map((p) => `${getX(p.xPct).toFixed(1)},${getY(p.yPct).toFixed(1)}`).join(' L ')} L ${getX(100)},${getY(0)} Z`}
                        fill="rgba(249, 115, 22, 0.12)"
                    />

                    {/* Pareto linear curve */}
                    <polyline
                        fill="none"
                        stroke="#f97316"
                        strokeWidth="2.5"
                        points={curvePoints.map((p) => `${getX(p.xPct).toFixed(1)},${getY(p.yPct).toFixed(1)}`).join(' ')}
                    />
                </svg>
            )}
        </div>
    );
}

// ── 4. Package Traffic Share Donut & Comparison Panel ──
export function PackageTrafficBreakdown({ items }: { items: PackageComparisonItem[] }) {
    const colors = ['#10b981', '#06b6d4', '#3b82f6', '#8b5cf6', '#f59e0b', '#ef4444', '#ec4899'];
    const totalBytes = items.reduce((s, i) => s + i.total, 0);

    const gradient = useMemo(() => {
        if (!items.length || totalBytes <= 0) return 'conic-gradient(#e5e7eb 0% 100%)';
        let cum = 0;
        const stops = items.map((item, idx) => {
            const start = (cum / totalBytes) * 100;
            cum += item.total;
            const end = (cum / totalBytes) * 100;
            return `${colors[idx % colors.length]} ${start}% ${end}%`;
        });
        return `conic-gradient(${stops.join(', ')})`;
    }, [items, totalBytes]);

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiPieChart className="text-violet-600" size={17} />
                        Traffic Share by Package &amp; Speed Tier
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">Comparing consumption, users, and average MB/user per plan</p>
                </div>
            </div>

            {items.length === 0 ? (
                <div className="py-12 text-center text-sm text-gray-400">No package traffic records in current filter</div>
            ) : (
                <div className="grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
                    <div className="md:col-span-4 flex flex-col items-center">
                        <div className="relative w-36 h-36">
                            <div className="w-36 h-36 rounded-full shadow-inner" style={{ background: gradient }} />
                            <div className="absolute inset-4 rounded-full bg-white flex items-center justify-center shadow-sm">
                                <div className="text-center">
                                    <p className="text-sm font-bold text-gray-900">{formatBytes(totalBytes)}</p>
                                    <p className="text-[10px] text-gray-400 uppercase">Total Traffic</p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="md:col-span-8 space-y-2.5">
                        {items.map((item, idx) => {
                            const pct = totalBytes > 0 ? Math.round((item.total / totalBytes) * 100) : 0;
                            const color = colors[idx % colors.length];
                            return (
                                <div key={item.packageName} className="p-2.5 rounded-xl bg-gray-50/70 border border-gray-100">
                                    <div className="flex items-center justify-between gap-2 text-xs mb-1.5">
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className="w-2.5 h-2.5 rounded-sm flex-shrink-0" style={{ background: color }} />
                                            <span className="font-semibold text-gray-800 truncate">{item.packageName}</span>
                                            {item.speedLimit && (
                                                <span className="px-1.5 py-0.5 rounded bg-white border border-gray-200 text-[10px] text-gray-600">
                                                    {item.speedLimit}
                                                </span>
                                            )}
                                        </div>
                                        <div className="flex items-center gap-3 flex-shrink-0">
                                            <span className="text-gray-500">{item.usersCount} user{item.usersCount === 1 ? '' : 's'}</span>
                                            <span className="font-bold text-gray-900">{formatBytes(item.total)} ({pct}%)</span>
                                        </div>
                                    </div>
                                    <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden flex">
                                        <div
                                            className="h-full bg-cyan-500"
                                            style={{ width: `${item.total > 0 ? (item.download / item.total) * pct : 0}%` }}
                                            title={`Download: ${formatBytes(item.download)}`}
                                        />
                                        <div
                                            className="h-full bg-violet-500"
                                            style={{ width: `${item.total > 0 ? (item.upload / item.total) * pct : 0}%` }}
                                            title={`Upload: ${formatBytes(item.upload)}`}
                                        />
                                    </div>
                                    <div className="flex items-center justify-between text-[10px] text-gray-500 mt-1">
                                        <span>↓ {formatBytes(item.download)} · ↑ {formatBytes(item.upload)}</span>
                                        <span>Avg: {formatBytes(item.avgPerUser)}/user{item.revenue > 0 ? ` · KSh ${item.revenue.toLocaleString()}` : ''}</span>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            )}
        </div>
    );
}

// ── 5. Heavy Traffic Users Massive Comparison Leaderboard ──
export function HeavyUsersLeaderboard({
    users,
    thresholdBytes,
    onThresholdChange,
    onInspectUser,
}: {
    users: HeavyUserItem[];
    thresholdBytes: number;
    onThresholdChange: (bytes: number) => void;
    onInspectUser: (recordId: string) => void;
}) {
    const maxBytes = Math.max(...users.map((u) => u.totalBytes), 1);
    const thresholdOptions = [
        { label: 'All Top 10', bytes: 0 },
        { label: '≥ 50 MB', bytes: 50 * 1024 * 1024 },
        { label: '≥ 100 MB', bytes: 100 * 1024 * 1024 },
        { label: '≥ 500 MB', bytes: 500 * 1024 * 1024 },
        { label: '≥ 1 GB', bytes: 1024 * 1024 * 1024 },
        { label: '≥ 5 GB', bytes: 5 * 1024 * 1024 * 1024 },
    ];

    const displayed = users
        .filter((u) => u.totalBytes >= thresholdBytes)
        .slice(0, 12);

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiAlertTriangle className="text-orange-500" size={17} />
                        Heavy Traffic Users &amp; Bandwidth Consumption Comparison
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Stacked Download (cyan) + Upload (violet) comparison ranked by total data consumed. Click any user for deep inspection.
                    </p>
                </div>
                <div className="flex items-center gap-1.5 flex-wrap">
                    {thresholdOptions.map((opt) => (
                        <button
                            key={opt.label}
                            type="button"
                            onClick={() => onThresholdChange(opt.bytes)}
                            className={`px-2.5 py-1 rounded-lg text-xs font-medium border transition-all ${
                                thresholdBytes === opt.bytes
                                    ? 'bg-orange-50 text-orange-700 border-orange-200'
                                    : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                            }`}
                        >
                            {opt.label}
                        </button>
                    ))}
                </div>
            </div>

            {displayed.length === 0 ? (
                <div className="py-10 text-center text-sm text-gray-400">
                    No users exceed {formatBytes(thresholdBytes)} in the current filter
                </div>
            ) : (
                <div className="space-y-3">
                    {displayed.map((u, idx) => {
                        const downPct = (u.bytesIn / maxBytes) * 100;
                        const upPct = (u.bytesOut / maxBytes) * 100;
                        const isTop3 = idx < 3;
                        return (
                            <button
                                key={u.recordId}
                                type="button"
                                onClick={() => onInspectUser(u.recordId)}
                                className="w-full text-left p-3 rounded-xl border border-gray-100 hover:border-emerald-200 hover:bg-emerald-50/20 transition-all group"
                            >
                                <div className="flex items-center justify-between gap-3 flex-wrap mb-1.5">
                                    <div className="flex items-center gap-2.5 min-w-0">
                                        <span className={`w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold flex-shrink-0 ${
                                            isTop3 ? 'bg-orange-100 text-orange-700' : 'bg-gray-100 text-gray-600'
                                        }`}>
                                            #{idx + 1}
                                        </span>
                                        <span className="font-mono text-sm font-semibold text-gray-900 group-hover:text-emerald-700">
                                            {u.user}
                                        </span>
                                        {u.isOnline && (
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" /> LIVE
                                            </span>
                                        )}
                                        {u.phoneNumber && (
                                            <span className="text-xs text-gray-500 font-mono">{u.phoneNumber}</span>
                                        )}
                                        {u.mpesaReference && (
                                            <span className="px-2 py-0.5 rounded bg-blue-50 text-blue-700 text-[10px] font-mono border border-blue-100">
                                                {u.mpesaReference}
                                            </span>
                                        )}
                                    </div>
                                    <div className="flex items-center gap-3 text-xs flex-shrink-0">
                                        <span className="text-cyan-700 font-medium">↓ {formatBytes(u.bytesIn)}</span>
                                        <span className="text-violet-700 font-medium">↑ {formatBytes(u.bytesOut)}</span>
                                        <span className="font-bold text-gray-900">{formatBytes(u.totalBytes)}</span>
                                        <span className="px-2 py-0.5 rounded-full bg-gray-100 text-gray-700 font-semibold text-[11px]">
                                            {u.sharePct}% share
                                        </span>
                                    </div>
                                </div>

                                <div className="w-full h-3.5 bg-gray-100 rounded-full overflow-hidden flex">
                                    <div
                                        className="h-full bg-gradient-to-r from-cyan-400 to-cyan-600 transition-all duration-500"
                                        style={{ width: `${Math.max(downPct, u.bytesIn > 0 ? 1.5 : 0)}%` }}
                                    />
                                    <div
                                        className="h-full bg-gradient-to-r from-violet-400 to-violet-600 transition-all duration-500"
                                        style={{ width: `${Math.max(upPct, u.bytesOut > 0 ? 1 : 0)}%` }}
                                    />
                                </div>

                                <div className="flex items-center justify-between text-[11px] text-gray-500 mt-1.5 flex-wrap gap-2">
                                    <span>
                                        {u.packageName}{u.speedLimit ? ` (${u.speedLimit})` : ''} · IP: {u.address || '-'} · MAC: {u.macAddress || '-'}
                                    </span>
                                    <span>
                                        Uptime: {u.uptime} · Burn rate: {formatBytes(u.burnRateBytesPerHour)}/hr
                                    </span>
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

// ── 6. Hourly Analysis for Peak & Slow-Peak Metrics + 7x24 Heatmap ──
export function HourlyPeakAnalysisPanel({
    hourly24,
    heatmapDays,
}: {
    hourly24: TrafficPoint[];
    heatmapDays: HourlyHeatmapDay[];
}) {
    const [selectedHour, setSelectedHour] = useState<number | null>(null);

    const stats = useMemo(() => {
        const total24 = hourly24.reduce((s, h) => s + h.total, 0);
        const maxHourVal = Math.max(...hourly24.map((h) => h.total), 0);
        const peakHour = hourly24.reduce<{ idx: number; pt: TrafficPoint }>(
            (best, pt, idx) => (pt.total > best.pt.total ? { idx, pt } : best),
            { idx: 0, pt: hourly24[0] || { label: '00h', fullLabel: '00:00', download: 0, upload: 0, total: 0, sessions: 0, revenue: 0 } }
        );

        const activeHours = hourly24
            .map((pt, idx) => ({ idx, pt }))
            .filter((h) => h.pt.total > 0 || h.pt.sessions > 0);
        const slowActiveHour = activeHours.length > 0
            ? activeHours.reduce((low, cur) => (cur.pt.total < low.pt.total ? cur : low), activeHours[0])
            : { idx: 0, pt: hourly24[0] || peakHour.pt };

        const quietestHour = hourly24.reduce<{ idx: number; pt: TrafficPoint }>(
            (low, pt, idx) => (pt.total < low.pt.total ? { idx, pt } : low),
            { idx: 0, pt: hourly24[0] || peakHour.pt }
        );

        const avgHourly = total24 / 24;
        const peakToSlowRatio = slowActiveHour.pt.total > 0
            ? (peakHour.pt.total / slowActiveHour.pt.total).toFixed(1)
            : peakHour.pt.total > 0 ? '∞' : '0';
        const peakVsAvgRatio = avgHourly > 0 ? (peakHour.pt.total / avgHourly).toFixed(1) : '0';

        // Daytime (06:00 - 21:59) vs Nighttime (22:00 - 05:59)
        const daytime = hourly24.filter((_, idx) => idx >= 6 && idx < 22);
        const nighttime = hourly24.filter((_, idx) => idx < 6 || idx >= 22);
        const dayTotal = daytime.reduce((s, h) => s + h.total, 0);
        const dayDown = daytime.reduce((s, h) => s + h.download, 0);
        const dayUp = daytime.reduce((s, h) => s + h.upload, 0);
        const daySessions = daytime.reduce((s, h) => s + h.sessions, 0);
        const nightTotal = nighttime.reduce((s, h) => s + h.total, 0);
        const nightDown = nighttime.reduce((s, h) => s + h.download, 0);
        const nightUp = nighttime.reduce((s, h) => s + h.upload, 0);
        const nightSessions = nighttime.reduce((s, h) => s + h.sessions, 0);

        const rankedHours = hourly24.map((pt, idx) => ({ idx, pt }));
        const topPeakHours = [...rankedHours].sort((a, b) => b.pt.total - a.pt.total).slice(0, 4);
        const slowestHours = [...rankedHours]
            .sort((a, b) => a.pt.total - b.pt.total || a.pt.sessions - b.pt.sessions)
            .slice(0, 4);

        const heatMax = Math.max(
            ...heatmapDays.flatMap((d) => d.hours.map((c) => c.total)),
            1
        );

        return {
            total24,
            maxHourVal,
            peakHour,
            slowActiveHour,
            quietestHour,
            avgHourly,
            peakToSlowRatio,
            peakVsAvgRatio,
            dayTotal,
            dayDown,
            dayUp,
            daySessions,
            nightTotal,
            nightDown,
            nightUp,
            nightSessions,
            topPeakHours,
            slowestHours,
            heatMax,
        };
    }, [hourly24, heatmapDays]);

    const getHourZone = (val: number): { label: string; badgeCls: string; barGradient: string } => {
        if (stats.maxHourVal <= 0 || val <= 0) {
            return {
                label: 'Idle / Zero',
                badgeCls: 'bg-gray-100 text-gray-600 border-gray-200',
                barGradient: 'linear-gradient(to top, #cbd5e1, #e2e8f0)',
            };
        }
        const ratio = val / stats.maxHourVal;
        if (ratio >= 0.72) {
            return {
                label: 'Peak Hour',
                badgeCls: 'bg-orange-50 text-orange-700 border-orange-200',
                barGradient: 'linear-gradient(to top, #ea580c, #f97316)',
            };
        }
        if (ratio >= 0.32) {
            return {
                label: 'Moderate Load',
                badgeCls: 'bg-emerald-50 text-emerald-700 border-emerald-200',
                barGradient: 'linear-gradient(to top, #059669, #10b981)',
            };
        }
        return {
            label: 'Slow / Off-Peak',
            badgeCls: 'bg-blue-50 text-blue-700 border-blue-200',
            barGradient: 'linear-gradient(to top, #3b82f6, #60a5fa)',
        };
    };

    const activeInspectIdx = selectedHour !== null ? selectedHour : stats.peakHour.idx;
    const activeInspectPt = hourly24[activeInspectIdx];
    const activeInspectZone = activeInspectPt ? getHourZone(activeInspectPt.total) : getHourZone(0);

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiClock className="text-orange-500" size={18} />
                        Hourly Peak &amp; Slow-Peak Traffic Analysis (24-Hour Deep Telemetry)
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Identifies busiest congestion windows, quiet off-peak hours, Day vs Night shifts, and 7×24 hourly heat intensity
                    </p>
                </div>
                <div className="flex items-center gap-2 text-[11px] flex-wrap">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-orange-50 text-orange-700 border border-orange-200 font-medium">
                        <span className="w-2 h-2 rounded-full bg-orange-500" /> Peak (≥72% max)
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 font-medium">
                        <span className="w-2 h-2 rounded-full bg-emerald-500" /> Moderate (32–71%)
                    </span>
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-blue-50 text-blue-700 border border-blue-200 font-medium">
                        <span className="w-2 h-2 rounded-full bg-blue-500" /> Slow / Off-Peak (&lt;32%)
                    </span>
                </div>
            </div>

            {/* 4 Hourly Peak / Slow KPI Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="p-4 rounded-xl bg-orange-50/70 border border-orange-200">
                    <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-orange-800">Peak Traffic Hour</span>
                        <span className="px-2 py-0.5 rounded-full bg-white text-orange-700 border border-orange-200 text-[10px] font-bold">
                            {stats.total24 > 0 ? Math.round((stats.peakHour.pt.total / stats.total24) * 100) : 0}% of 24h
                        </span>
                    </div>
                    <p className="text-xl font-bold text-gray-900 font-mono">
                        {String(stats.peakHour.idx).padStart(2, '0')}:00 – {String(stats.peakHour.idx).padStart(2, '0')}:59
                    </p>
                    <p className="text-xs text-gray-700 font-semibold mt-1">
                        {formatBytes(stats.peakHour.pt.total)} · {stats.peakHour.pt.sessions} session{stats.peakHour.pt.sessions === 1 ? '' : 's'}
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                        ↓ {formatBytes(stats.peakHour.pt.download)} · ↑ {formatBytes(stats.peakHour.pt.upload)}
                    </p>
                </div>

                <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200">
                    <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-blue-800">Slow / Off-Peak Hour</span>
                        <span className="px-2 py-0.5 rounded-full bg-white text-blue-700 border border-blue-200 text-[10px] font-bold">
                            Lowest Active
                        </span>
                    </div>
                    <p className="text-xl font-bold text-gray-900 font-mono">
                        {String(stats.slowActiveHour.idx).padStart(2, '0')}:00 – {String(stats.slowActiveHour.idx).padStart(2, '0')}:59
                    </p>
                    <p className="text-xs text-gray-700 font-semibold mt-1">
                        {formatBytes(stats.slowActiveHour.pt.total)} · {stats.slowActiveHour.pt.sessions} session{stats.slowActiveHour.pt.sessions === 1 ? '' : 's'}
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                        Quietest overall: {String(stats.quietestHour.idx).padStart(2, '0')}:00 ({formatBytes(stats.quietestHour.pt.total)})
                    </p>
                </div>

                <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
                    <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-emerald-800">Peak vs Slow Spike</span>
                        <span className="px-2 py-0.5 rounded-full bg-white text-emerald-700 border border-emerald-200 text-[10px] font-bold">
                            {stats.peakVsAvgRatio}x vs Avg
                        </span>
                    </div>
                    <p className="text-xl font-bold text-gray-900">{stats.peakToSlowRatio}x Multiplier</p>
                    <p className="text-xs text-gray-700 font-semibold mt-1">
                        Hourly Mean: {formatBytes(stats.avgHourly)} / hr
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                        Peak load vs slowest active hour
                    </p>
                </div>

                <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                    <div className="flex items-center justify-between mb-1">
                        <span className="text-xs font-semibold text-gray-800">Day vs Night Split</span>
                        <span className="text-[10px] font-semibold text-gray-500">06h–22h / 22h–06h</span>
                    </div>
                    <div className="space-y-1.5 mt-1">
                        <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1 text-amber-700 font-medium">
                                <FiSun size={12} /> Day ({stats.total24 > 0 ? Math.round((stats.dayTotal / stats.total24) * 100) : 0}%)
                            </span>
                            <span className="font-bold text-gray-900">{formatBytes(stats.dayTotal)} ({stats.daySessions})</span>
                        </div>
                        <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden flex">
                            <div
                                className="h-full bg-amber-500"
                                style={{ width: `${stats.total24 > 0 ? (stats.dayTotal / stats.total24) * 100 : 50}%` }}
                            />
                            <div
                                className="h-full bg-indigo-500"
                                style={{ width: `${stats.total24 > 0 ? (stats.nightTotal / stats.total24) * 100 : 50}%` }}
                            />
                        </div>
                        <div className="flex items-center justify-between text-xs">
                            <span className="inline-flex items-center gap-1 text-indigo-700 font-medium">
                                <FiMoon size={12} /> Night ({stats.total24 > 0 ? Math.round((stats.nightTotal / stats.total24) * 100) : 0}%)
                            </span>
                            <span className="font-bold text-gray-900">{formatBytes(stats.nightTotal)} ({stats.nightSessions})</span>
                        </div>
                    </div>
                </div>
            </div>

            {/* Interactive 24-Hour Peak vs Slow Bar Chart */}
            <div className="p-4 rounded-xl bg-gray-50/70 border border-gray-200">
                {activeInspectPt && (
                    <div className="flex items-center justify-between flex-wrap gap-2 mb-4 px-3 py-2 rounded-xl bg-white border border-gray-200 text-xs">
                        <div className="flex items-center gap-2">
                            <span className="font-mono font-bold text-gray-900">{activeInspectPt.fullLabel}</span>
                            <span className={`px-2 py-0.5 rounded-full text-[10px] font-semibold border ${activeInspectZone.badgeCls}`}>
                                {activeInspectZone.label}
                            </span>
                        </div>
                        <div className="flex items-center gap-4 flex-wrap">
                            <span className="font-bold text-gray-900">Total: {formatBytes(activeInspectPt.total)}</span>
                            <span className="text-cyan-700 font-semibold">↓ {formatBytes(activeInspectPt.download)}</span>
                            <span className="text-violet-700 font-semibold">↑ {formatBytes(activeInspectPt.upload)}</span>
                            <span className="text-gray-600">{activeInspectPt.sessions} session{activeInspectPt.sessions === 1 ? '' : 's'}</span>
                            <span className="text-emerald-700 font-semibold">
                                {stats.total24 > 0 ? Math.round((activeInspectPt.total / stats.total24) * 100) : 0}% of 24h
                            </span>
                        </div>
                    </div>
                )}

                <div className="flex items-end gap-1.5 h-44 pt-2">
                    {hourly24.map((pt, idx) => {
                        const heightPct = stats.maxHourVal > 0 ? (pt.total / stats.maxHourVal) * 100 : 0;
                        const zone = getHourZone(pt.total);
                        const isSelected = activeInspectIdx === idx;
                        return (
                            <button
                                key={pt.label}
                                type="button"
                                onMouseEnter={() => setSelectedHour(idx)}
                                onClick={() => setSelectedHour(idx)}
                                className="flex-1 h-full flex flex-col items-center justify-end gap-1 group focus:outline-none"
                                title={`${pt.fullLabel}: ${formatBytes(pt.total)} (${pt.sessions} sessions)`}
                            >
                                <div className="w-full flex-1 flex items-end">
                                    <div
                                        className={`w-full rounded-t-md transition-all duration-300 ${
                                            isSelected ? 'ring-2 ring-gray-800 ring-offset-1' : 'opacity-90 group-hover:opacity-100'
                                        }`}
                                        style={{
                                            height: `${Math.max(heightPct, pt.total > 0 ? 6 : 2)}%`,
                                            background: zone.barGradient,
                                        }}
                                    />
                                </div>
                                <span className={`text-[9px] font-mono ${isSelected ? 'text-gray-900 font-bold' : 'text-gray-500'}`}>
                                    {String(idx).padStart(2, '0')}
                                </span>
                            </button>
                        );
                    })}
                </div>
            </div>

            {/* 7x24 Day-of-Week Hourly Heatmap + Top Peak vs Slowest Hours Comparison */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-7 p-4 rounded-xl border border-gray-200">
                    <div className="flex items-center justify-between mb-3">
                        <h3 className="text-sm font-semibold text-gray-900">Weekly 7×24 Hourly Traffic Heatmap</h3>
                        <span className="text-[11px] text-gray-500">Darker emerald/orange = heavier traffic</span>
                    </div>
                    <div className="space-y-1.5 overflow-x-auto">
                        <div className="flex items-center gap-1 min-w-[540px]">
                            <span className="w-9 text-[10px] text-gray-400" />
                            {Array.from({ length: 24 }, (_, hr) => (
                                <span key={hr} className="flex-1 text-center text-[9px] font-mono text-gray-400">
                                    {hr % 2 === 0 ? String(hr).padStart(2, '0') : ''}
                                </span>
                            ))}
                        </div>
                        {heatmapDays.map((row) => (
                            <div key={row.day} className="flex items-center gap-1 min-w-[540px]">
                                <span className="w-9 text-[11px] font-medium text-gray-600 flex-shrink-0">{row.day}</span>
                                {row.hours.map((cell, hr) => {
                                    const ratio = stats.heatMax > 0 ? cell.total / stats.heatMax : 0;
                                    const bg = cell.total <= 0
                                        ? '#f3f4f6'
                                        : ratio >= 0.72
                                            ? `rgba(249, 115, 22, ${0.45 + ratio * 0.55})`
                                            : `rgba(16, 185, 129, ${0.18 + ratio * 0.75})`;
                                    return (
                                        <div
                                            key={hr}
                                            className="flex-1 h-5 rounded-sm border border-white/60 transition-transform hover:scale-110 cursor-default"
                                            style={{ background: bg }}
                                            title={`${row.day} ${String(hr).padStart(2, '0')}:00 — ${formatBytes(cell.total)} (↓${formatBytes(cell.download)} / ↑${formatBytes(cell.upload)}) · ${cell.sessions} sessions`}
                                        />
                                    );
                                })}
                            </div>
                        ))}
                    </div>
                </div>

                <div className="xl:col-span-5 grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div className="p-4 rounded-xl bg-orange-50/50 border border-orange-100">
                        <h3 className="text-xs font-semibold text-orange-800 uppercase tracking-wider mb-3">
                            Top 4 Peak Hours
                        </h3>
                        <div className="space-y-2.5">
                            {stats.topPeakHours.map((item, i) => (
                                <div key={item.idx} className="flex items-center justify-between text-xs bg-white p-2 rounded-lg border border-orange-100">
                                    <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded bg-orange-100 text-orange-700 font-bold text-[10px] flex items-center justify-center">
                                            #{i + 1}
                                        </span>
                                        <span className="font-mono font-semibold text-gray-900">
                                            {String(item.idx).padStart(2, '0')}:00
                                        </span>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-bold text-gray-900">{formatBytes(item.pt.total)}</p>
                                        <p className="text-[10px] text-gray-500">{item.pt.sessions} sess</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>

                    <div className="p-4 rounded-xl bg-blue-50/50 border border-blue-100">
                        <h3 className="text-xs font-semibold text-blue-800 uppercase tracking-wider mb-3">
                            4 Slowest Off-Peak Hours
                        </h3>
                        <div className="space-y-2.5">
                            {stats.slowestHours.map((item, i) => (
                                <div key={item.idx} className="flex items-center justify-between text-xs bg-white p-2 rounded-lg border border-blue-100">
                                    <div className="flex items-center gap-2">
                                        <span className="w-5 h-5 rounded bg-blue-100 text-blue-700 font-bold text-[10px] flex items-center justify-center">
                                            #{i + 1}
                                        </span>
                                        <span className="font-mono font-semibold text-gray-900">
                                            {String(item.idx).padStart(2, '0')}:00
                                        </span>
                                    </div>
                                    <div className="text-right">
                                        <p className="font-bold text-gray-900">{formatBytes(item.pt.total)}</p>
                                        <p className="text-[10px] text-gray-500">{item.pt.sessions} sess</p>
                                    </div>
                                </div>
                            ))}
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// ── 7. Purchased Package Data Grid with Progress Bars for Consumed Data ──
export function PurchasedPackageDataGrid({
    summaryRows,
    purchaseRows,
    totalNetworkBytes,
    onInspectUser,
}: {
    summaryRows: PurchasedPackageSummaryRow[];
    purchaseRows: PurchasedPackageSessionRow[];
    totalNetworkBytes: number;
    onInspectUser: (recordId: string) => void;
}) {
    const [tab, setTab] = useState<'packages' | 'purchases'>('packages');
    const maxPkgBytes = Math.max(...summaryRows.map((r) => r.total), 1);
    const maxPurchaseBytes = Math.max(...purchaseRows.map((r) => r.totalBytes), 1);

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
            <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-3">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiPackage className="text-emerald-600" size={18} />
                        Purchased Package Data Grid &amp; Consumed Data Progress Bars
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        Compares purchased WiFi plans by consumed data share, download/upload split, package time utilization, and per-purchase progress
                    </p>
                </div>
                <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl">
                    <button
                        type="button"
                        onClick={() => setTab('packages')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            tab === 'packages' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        Package Summary Grid ({summaryRows.length})
                    </button>
                    <button
                        type="button"
                        onClick={() => setTab('purchases')}
                        className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                            tab === 'purchases' ? 'bg-white text-emerald-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                        }`}
                    >
                        Individual Purchases Progress ({purchaseRows.length})
                    </button>
                </div>
            </div>

            {tab === 'packages' ? (
                summaryRows.length === 0 ? (
                    <div className="py-12 text-center text-sm text-gray-400">
                        No purchased package traffic data matches the current filters
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-gray-50">
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Purchased Package</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Purchases &amp; Status</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Consumed Data Progress</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Duration Used Progress</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Revenue &amp; Efficiency</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Top Consumer</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {summaryRows.map((pkg) => {
                                    const sharePct = totalNetworkBytes > 0 ? Math.round((pkg.total / totalNetworkBytes) * 100) : 0;
                                    const relMaxPct = maxPkgBytes > 0 ? Math.round((pkg.total / maxPkgBytes) * 100) : 0;
                                    const downRatio = pkg.total > 0 ? (pkg.download / pkg.total) * 100 : 0;
                                    const durBarColor = pkg.avgDurationUsedPct >= 90
                                        ? 'from-red-400 to-red-600'
                                        : pkg.avgDurationUsedPct >= 65
                                            ? 'from-amber-400 to-orange-500'
                                            : 'from-emerald-400 to-teal-500';
                                    return (
                                        <tr key={pkg.packageName} className="hover:bg-gray-50/70 transition-colors">
                                            <td className="px-5 py-4">
                                                <p className="text-sm font-semibold text-gray-900">{pkg.packageName}</p>
                                                <div className="flex items-center gap-2 mt-1 text-[11px] text-gray-500">
                                                    {pkg.speedLimit && (
                                                        <span className="px-2 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-100 font-medium">
                                                            {pkg.speedLimit}
                                                        </span>
                                                    )}
                                                    <span>{pkg.durationHours > 0 ? `${pkg.durationHours}h validity` : 'Flexible'}</span>
                                                    {pkg.price > 0 && <span>· KSh {pkg.price}</span>}
                                                </div>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="text-sm font-bold text-gray-900">
                                                    {pkg.purchasesCount} purchase{pkg.purchasesCount === 1 ? '' : 's'}
                                                </p>
                                                <div className="flex items-center gap-1.5 mt-1 text-[11px] flex-wrap">
                                                    <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700">{pkg.onlineCount} online</span>
                                                    <span className="px-1.5 py-0.5 rounded bg-blue-50 text-blue-700">{pkg.activeCount} active</span>
                                                    <span className="px-1.5 py-0.5 rounded bg-gray-100 text-gray-600">{pkg.expiredCount} ended</span>
                                                </div>
                                            </td>

                                            <td className="px-5 py-4 min-w-[250px]">
                                                <div className="flex items-center justify-between text-xs mb-1">
                                                    <span className="font-bold text-gray-900">{formatBytes(pkg.total)}</span>
                                                    <span className="text-[11px] font-semibold text-emerald-700">
                                                        {sharePct}% network share
                                                    </span>
                                                </div>
                                                <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden flex mb-1">
                                                    <div
                                                        className="h-full bg-gradient-to-r from-cyan-400 to-cyan-600 transition-all duration-500"
                                                        style={{ width: `${Math.max((relMaxPct * downRatio) / 100, pkg.download > 0 ? 2 : 0)}%` }}
                                                        title={`Download: ${formatBytes(pkg.download)}`}
                                                    />
                                                    <div
                                                        className="h-full bg-gradient-to-r from-violet-400 to-violet-600 transition-all duration-500"
                                                        style={{ width: `${Math.max((relMaxPct * (100 - downRatio)) / 100, pkg.upload > 0 ? 1.5 : 0)}%` }}
                                                        title={`Upload: ${formatBytes(pkg.upload)}`}
                                                    />
                                                </div>
                                                <div className="flex items-center justify-between text-[11px] text-gray-500">
                                                    <span className="text-cyan-700">↓ {formatBytes(pkg.download)}</span>
                                                    <span className="text-violet-700">↑ {formatBytes(pkg.upload)}</span>
                                                    <span>Avg {formatBytes(pkg.avgBytesPerPurchase)}</span>
                                                </div>
                                            </td>

                                            <td className="px-5 py-4 min-w-[190px]">
                                                <div className="flex items-center justify-between text-xs mb-1">
                                                    <span className="font-semibold text-gray-800">
                                                        {(pkg.avgUptimeSeconds / 3600).toFixed(1)}h / {pkg.durationHours || '-'}h
                                                    </span>
                                                    <span className="font-bold text-gray-900">{pkg.avgDurationUsedPct}%</span>
                                                </div>
                                                <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                                                    <div
                                                        className={`h-full bg-gradient-to-r ${durBarColor} rounded-full transition-all duration-500`}
                                                        style={{ width: `${Math.min(100, Math.max(pkg.avgDurationUsedPct, 2))}%` }}
                                                    />
                                                </div>
                                                <p className="text-[10px] text-gray-400 mt-1">Average validity consumed</p>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="text-sm font-bold text-emerald-700">KSh {pkg.revenue.toLocaleString()}</p>
                                                <p className="text-[11px] text-gray-500 mt-0.5">
                                                    {pkg.mbPerShilling > 0 ? `${pkg.mbPerShilling.toFixed(1)} MB / KSh` : '-'}
                                                </p>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="font-mono text-xs font-semibold text-gray-900">{pkg.peakUser || '-'}</p>
                                                <p className="text-[11px] text-orange-700 font-medium mt-0.5">
                                                    {pkg.peakUserBytes > 0 ? formatBytes(pkg.peakUserBytes) : '0 B'}
                                                </p>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )
            ) : purchaseRows.length === 0 ? (
                <div className="py-12 text-center text-sm text-gray-400">
                    No individual purchased package sessions match the current filters
                </div>
            ) : (
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="bg-gray-50">
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Customer &amp; M-Pesa Ref</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Purchased Package</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Consumed Data Progress Bar</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Validity Time Consumed</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Inspect</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {purchaseRows.map((row) => {
                                const relPct = maxPurchaseBytes > 0 ? Math.round((row.totalBytes / maxPurchaseBytes) * 100) : 0;
                                const downSplit = row.totalBytes > 0 ? (row.bytesIn / row.totalBytes) * 100 : 0;
                                const timeColor = row.timeUsedPct >= 95
                                    ? 'from-red-400 to-red-600'
                                    : row.timeUsedPct >= 75
                                        ? 'from-amber-400 to-orange-500'
                                        : 'from-emerald-400 to-teal-500';
                                return (
                                    <tr key={row.recordId} className="hover:bg-gray-50/70 transition-colors">
                                        <td className="px-5 py-4">
                                            <div className="flex items-center gap-2">
                                                <span className="font-mono text-sm font-semibold text-gray-900">{row.user}</span>
                                                {row.isOnline && (
                                                    <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                                                        LIVE
                                                    </span>
                                                )}
                                            </div>
                                            <p className="text-xs font-mono text-gray-600 mt-0.5">{row.phoneNumber || '-'}</p>
                                            {row.mpesaReference && (
                                                <span className="inline-block mt-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100 font-mono text-[10px]">
                                                    {row.mpesaReference}
                                                </span>
                                            )}
                                        </td>

                                        <td className="px-5 py-4">
                                            <p className="text-xs font-semibold text-gray-900">{row.packageName}</p>
                                            <p className="text-[11px] text-gray-500 mt-0.5">
                                                {row.speedLimit || 'Standard'} · KSh {row.amountPaid.toLocaleString()}
                                            </p>
                                            <p className="text-[10px] text-gray-400 mt-0.5">
                                                {row.startedAt ? new Date(row.startedAt).toLocaleString('en-KE', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                                            </p>
                                        </td>

                                        <td className="px-5 py-4 min-w-[240px]">
                                            <div className="flex items-center justify-between text-xs mb-1">
                                                <span className="font-bold text-gray-900">{formatBytes(row.totalBytes)}</span>
                                                <span className="text-[11px] text-gray-500">{relPct}% of peak</span>
                                            </div>
                                            <div className="w-full h-3 bg-gray-100 rounded-full overflow-hidden flex mb-1">
                                                <div
                                                    className="h-full bg-gradient-to-r from-cyan-400 to-cyan-600"
                                                    style={{ width: `${Math.max((relPct * downSplit) / 100, row.bytesIn > 0 ? 2 : 0)}%` }}
                                                />
                                                <div
                                                    className="h-full bg-gradient-to-r from-violet-400 to-violet-600"
                                                    style={{ width: `${Math.max((relPct * (100 - downSplit)) / 100, row.bytesOut > 0 ? 1.5 : 0)}%` }}
                                                />
                                            </div>
                                            <div className="flex items-center justify-between text-[10px] text-gray-500">
                                                <span className="text-cyan-700">↓ {formatBytes(row.bytesIn)}</span>
                                                <span className="text-violet-700">↑ {formatBytes(row.bytesOut)}</span>
                                            </div>
                                        </td>

                                        <td className="px-5 py-4 min-w-[190px]">
                                            <div className="flex items-center justify-between text-xs mb-1">
                                                <span className="font-semibold text-gray-800">
                                                    {row.uptime} / {row.durationHours > 0 ? `${row.durationHours}h` : '-'}
                                                </span>
                                                <span className="font-bold text-gray-900">{row.timeUsedPct}%</span>
                                            </div>
                                            <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                                                <div
                                                    className={`h-full bg-gradient-to-r ${timeColor} rounded-full`}
                                                    style={{ width: `${Math.min(100, Math.max(row.timeUsedPct, 2))}%` }}
                                                />
                                            </div>
                                            <p className="text-[10px] text-gray-400 mt-1">Status: {row.status}</p>
                                        </td>

                                        <td className="px-5 py-4">
                                            <button
                                                type="button"
                                                onClick={() => onInspectUser(row.recordId)}
                                                className="inline-flex items-center gap-1 px-3 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs font-medium hover:bg-gray-200"
                                            >
                                                <FiEye size={12} /> Inspect
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            )}
        </div>
    );
}

