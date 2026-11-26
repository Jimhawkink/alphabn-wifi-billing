'use client';

import { useState, useMemo, useEffect } from 'react';
import {
    FiTrendingUp, FiActivity, FiPieChart,
    FiZap, FiAlertTriangle, FiArrowUpRight, FiArrowDownRight,
    FiClock, FiSun, FiMoon, FiPackage, FiEye,
    FiChevronLeft, FiChevronRight, FiRefreshCw, FiServer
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
    currentSessions?: number;
    previousSessions?: number;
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

export interface LatencySample {
    timestamp: string;
    label: string;
    clientRttMs: number;
    supabaseMs: number;
    mikrotikMs: number;
    totalApiMs: number;
    mikrotikReachable: boolean;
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
    const [seriesMode, setSeriesMode] = useState<'auto' | 'bytes' | 'sessions' | 'revenue'>('auto');

    const hasByteData = useMemo(() => points.some((p) => p.total > 0 || p.download > 0 || p.upload > 0), [points]);
    const effectiveMode: 'bytes' | 'sessions' | 'revenue' =
        seriesMode === 'auto' ? (hasByteData ? 'bytes' : 'sessions') : seriesMode;

    const W = 820;
    const H = 260;
    const PAD_L = 62;
    const PAD_R = 18;
    const PAD_T = 18;
    const PAD_B = 34;
    const plotW = W - PAD_L - PAD_R;
    const plotH = H - PAD_T - PAD_B;

    const maxVal = useMemo(() => {
        if (!points.length) return effectiveMode === 'bytes' ? 1024 : 10;
        if (effectiveMode === 'sessions') {
            return Math.max(...points.map((p) => p.sessions), 1);
        }
        if (effectiveMode === 'revenue') {
            return Math.max(...points.map((p) => p.revenue), 10);
        }
        const candidates: number[] = [];
        points.forEach((p) => {
            if (showTotal) candidates.push(p.total);
            if (showDown) candidates.push(p.download);
            if (showUp) candidates.push(p.upload);
        });
        return Math.max(...candidates, 1024);
    }, [points, showTotal, showDown, showUp, effectiveMode]);

    const formatY = (val: number) => {
        if (effectiveMode === 'sessions') return `${Math.round(val)}`;
        if (effectiveMode === 'revenue') return `KSh ${Math.round(val).toLocaleString()}`;
        return formatBytes(val);
    };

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
                        {seriesMode === 'auto' && !hasByteData && points.length > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">
                                Activity Mode (Router Offline)
                            </span>
                        )}
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">{subtitle}</p>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <div className="flex items-center gap-1 bg-gray-100 p-0.5 rounded-lg text-[11px]">
                        {([
                            ['auto', 'Auto'],
                            ['bytes', 'Bytes'],
                            ['sessions', 'Sessions'],
                            ['revenue', 'Revenue'],
                        ] as ['auto' | 'bytes' | 'sessions' | 'revenue', string][]).map(([m, lbl]) => (
                            <button
                                key={m}
                                type="button"
                                onClick={() => setSeriesMode(m)}
                                className={`px-2 py-1 rounded-md font-medium transition-all ${
                                    seriesMode === m ? 'bg-white text-gray-900 shadow-sm' : 'text-gray-500 hover:text-gray-800'
                                }`}
                            >
                                {lbl}
                            </button>
                        ))}
                    </div>

                    {effectiveMode === 'bytes' && (
                        <>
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
                        </>
                    )}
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
                                    <span className="text-blue-700 font-semibold">{activePoint.sessions} session{activePoint.sessions === 1 ? '' : 's'}</span>
                                    {activePoint.revenue > 0 && (
                                        <span className="text-amber-700 font-semibold">KSh {activePoint.revenue.toLocaleString()}</span>
                                    )}
                                </div>
                            </>
                        ) : (
                            <span className="text-gray-400">Hover over any point on the chart to inspect exact metrics</span>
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
                                        {formatY(val)}
                                    </text>
                                </g>
                            );
                        })}

                        {effectiveMode === 'bytes' ? (
                            <>
                                {showTotal && points.length > 1 && <path d={buildArea((p) => p.total)} fill="url(#areaTotal)" />}
                                {showDown && points.length > 1 && <path d={buildArea((p) => p.download)} fill="url(#areaDown)" />}
                                {showUp && points.length > 1 && <path d={buildArea((p) => p.upload)} fill="url(#areaUp)" />}

                                {showTotal && points.length > 1 && (
                                    <polyline fill="none" stroke="#10b981" strokeWidth="2.5" strokeLinejoin="round" points={buildLine((p) => p.total)} />
                                )}
                                {showDown && points.length > 1 && (
                                    <polyline fill="none" stroke="#06b6d4" strokeWidth="2.2" strokeLinejoin="round" points={buildLine((p) => p.download)} />
                                )}
                                {showUp && points.length > 1 && (
                                    <polyline fill="none" stroke="#8b5cf6" strokeWidth="2" strokeLinejoin="round" strokeDasharray="5 3" points={buildLine((p) => p.upload)} />
                                )}

                                {points.length === 1 && showTotal && (
                                    <>
                                        <line x1={PAD_L} y1={getY(points[0].total)} x2={W - PAD_R} y2={getY(points[0].total)} stroke="#10b981" strokeDasharray="4 4" strokeWidth="1.5" />
                                        <line x1={getX(0)} y1={getY(points[0].total)} x2={getX(0)} y2={PAD_T + plotH} stroke="#10b981" strokeWidth="3" opacity="0.35" />
                                    </>
                                )}
                            </>
                        ) : (
                            <>
                                {points.length > 1 && (
                                    <>
                                        <path
                                            d={buildArea((p) => (effectiveMode === 'revenue' ? p.revenue : p.sessions))}
                                            fill="url(#areaTotal)"
                                        />
                                        <polyline
                                            fill="none"
                                            stroke={effectiveMode === 'revenue' ? '#059669' : '#2563eb'}
                                            strokeWidth="2.5"
                                            strokeLinejoin="round"
                                            points={buildLine((p) => (effectiveMode === 'revenue' ? p.revenue : p.sessions))}
                                        />
                                    </>
                                )}
                                {points.length === 1 && (
                                    <>
                                        <line
                                            x1={PAD_L}
                                            y1={getY(effectiveMode === 'revenue' ? points[0].revenue : points[0].sessions)}
                                            x2={W - PAD_R}
                                            y2={getY(effectiveMode === 'revenue' ? points[0].revenue : points[0].sessions)}
                                            stroke="#2563eb"
                                            strokeDasharray="4 4"
                                            strokeWidth="1.5"
                                        />
                                        <line
                                            x1={getX(0)}
                                            y1={getY(effectiveMode === 'revenue' ? points[0].revenue : points[0].sessions)}
                                            x2={getX(0)}
                                            y2={PAD_T + plotH}
                                            stroke="#2563eb"
                                            strokeWidth="3"
                                            opacity="0.35"
                                        />
                                    </>
                                )}
                            </>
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
                                    {effectiveMode === 'bytes' ? (
                                        <>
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
                                        </>
                                    ) : (
                                        <circle
                                            cx={x}
                                            cy={getY(effectiveMode === 'revenue' ? p.revenue : p.sessions)}
                                            r={isHover ? 5.5 : 3.5}
                                            fill={effectiveMode === 'revenue' ? '#059669' : '#2563eb'}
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

    const hasBytes = currentTotal > 0 || previousTotal > 0 || points.some((p) => p.currentTotal > 0 || p.previousTotal > 0);
    const getCur = (p: ComparisonPoint) => (hasBytes ? p.currentTotal : (p.currentSessions || 0));
    const getPrev = (p: ComparisonPoint) => (hasBytes ? p.previousTotal : (p.previousSessions || 0));

    const maxVal = Math.max(
        ...points.flatMap((p) => [getCur(p), getPrev(p)]),
        hasBytes ? 1024 : 2
    );

    const fmtVal = (v: number) => (hasBytes ? formatBytes(v) : `${Math.round(v)} sess`);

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
                    <p className="text-xs text-gray-500 mt-0.5">
                        {hasBytes
                            ? 'Second-half window vs first-half baseline consumption'
                            : 'Second-half sessions vs first-half baseline (router bytes offline)'}
                    </p>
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
                                {points[hoverIdx].indexLabel}: {fmtVal(getCur(points[hoverIdx]))} vs {fmtVal(getPrev(points[hoverIdx]))}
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
                                        {fmtVal(maxVal * t)}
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
                                    points={points.map((p, i) => `${getX(i).toFixed(1)},${getY(getPrev(p)).toFixed(1)}`).join(' ')}
                                />
                                <polyline
                                    fill="none"
                                    stroke="#2563eb"
                                    strokeWidth="2.5"
                                    points={points.map((p, i) => `${getX(i).toFixed(1)},${getY(getCur(p)).toFixed(1)}`).join(' ')}
                                />
                            </>
                        )}
                        {points.map((p, i) => {
                            const x = getX(i);
                            return (
                                <g key={i}>
                                    <circle cx={x} cy={getY(getPrev(p))} r={hoverIdx === i ? 4.5 : 2.5} fill="#9ca3af" />
                                    <circle cx={x} cy={getY(getCur(p))} r={hoverIdx === i ? 5 : 3} fill="#2563eb" stroke="#fff" strokeWidth={1.5} />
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
    fallbackValues,
    heavyThresholdBytes,
}: {
    sortedTotals: number[];
    fallbackValues?: number[];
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

    const bytesSum = sortedTotals.reduce((s, v) => s + v, 0);
    const useFallback = bytesSum <= 0 && fallbackValues && fallbackValues.some((v) => v > 0);
    const activeValues = useFallback
        ? [...fallbackValues!].sort((a, b) => b - a)
        : sortedTotals;
    const totalSum = activeValues.reduce((s, v) => s + v, 0);

    const heavyCount = sortedTotals.filter((v) => v >= heavyThresholdBytes).length;
    const heavySum = sortedTotals.filter((v) => v >= heavyThresholdBytes).reduce((s, v) => s + v, 0);
    const heavySharePct = bytesSum > 0 ? Math.round((heavySum / bytesSum) * 100) : 0;

    // Top 20% share calculation
    const top20Count = activeValues.length > 0 ? Math.max(1, Math.ceil(activeValues.length * 0.2)) : 0;
    const top20Sum = activeValues.slice(0, top20Count).reduce((s, v) => s + v, 0);
    const top20Pct = totalSum > 0 ? Math.round((top20Sum / totalSum) * 100) : 0;

    const curvePoints = useMemo(() => {
        if (!activeValues.length || totalSum <= 0) return [];
        const pts: { xPct: number; yPct: number }[] = [{ xPct: 0, yPct: 0 }];
        let running = 0;
        activeValues.forEach((v, idx) => {
            running += v;
            pts.push({
                xPct: ((idx + 1) / activeValues.length) * 100,
                yPct: (running / totalSum) * 100,
            });
        });
        return pts;
    }, [activeValues, totalSum]);

    const getX = (pct: number) => PAD_L + (pct / 100) * plotW;
    const getY = (pct: number) => PAD_T + plotH - (pct / 100) * plotH;

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-start justify-between gap-3 flex-wrap mb-4">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiZap className="text-orange-500" size={17} />
                        {useFallback ? 'Spend Concentration (Top Users Pareto Curve)' : 'Bandwidth Concentration (Heavy User Pareto Curve)'}
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        {useFallback
                            ? 'Cumulative % of customers vs % of KSh revenue (bytes unavailable offline)'
                            : 'Cumulative % of users (heaviest first) vs % of total traffic consumed'}
                    </p>
                </div>
                <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-orange-50 text-orange-700 border border-orange-200">
                    Top 20% = {top20Pct}% {useFallback ? 'of spend' : 'of traffic'}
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
                    No filtered records available to plot concentration curve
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
    const totalPurchases = items.reduce((s, i) => s + i.usersCount, 0);
    const usePurchaseShare = totalBytes <= 0 && totalPurchases > 0;
    const shareBase = usePurchaseShare ? totalPurchases : totalBytes;

    const gradient = useMemo(() => {
        if (!items.length || shareBase <= 0) return 'conic-gradient(#e5e7eb 0% 100%)';
        let cum = 0;
        const stops = items.map((item, idx) => {
            const val = usePurchaseShare ? item.usersCount : item.total;
            const start = (cum / shareBase) * 100;
            cum += val;
            const end = (cum / shareBase) * 100;
            return `${colors[idx % colors.length]} ${start}% ${end}%`;
        });
        return `conic-gradient(${stops.join(', ')})`;
    }, [items, shareBase, usePurchaseShare]);

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
            <div className="flex items-center justify-between mb-4">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiPieChart className="text-violet-600" size={17} />
                        {usePurchaseShare ? 'Package Adoption & Revenue Share' : 'Traffic Share by Package & Speed Tier'}
                    </h2>
                    <p className="text-xs text-gray-500 mt-0.5">
                        {usePurchaseShare
                            ? 'Comparing purchases and revenue across plans (router bytes offline)'
                            : 'Comparing consumption, users, and average MB/user per plan'}
                    </p>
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
                                    <p className="text-sm font-bold text-gray-900">
                                        {usePurchaseShare ? totalPurchases : formatBytes(totalBytes)}
                                    </p>
                                    <p className="text-[10px] text-gray-400 uppercase">
                                        {usePurchaseShare ? 'Total Plans' : 'Total Traffic'}
                                    </p>
                                </div>
                            </div>
                        </div>
                    </div>

                    <div className="md:col-span-8 space-y-2.5">
                        {items.map((item, idx) => {
                            const val = usePurchaseShare ? item.usersCount : item.total;
                            const pct = shareBase > 0 ? Math.round((val / shareBase) * 100) : 0;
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
                                            <span className="font-bold text-gray-900">
                                                {usePurchaseShare ? `${pct}%` : `${formatBytes(item.total)} (${pct}%)`}
                                            </span>
                                        </div>
                                    </div>
                                    <div className="w-full h-2 bg-gray-200 rounded-full overflow-hidden flex">
                                        {usePurchaseShare ? (
                                            <div
                                                className="h-full rounded-full"
                                                style={{ width: `${pct}%`, background: color }}
                                            />
                                        ) : (
                                            <>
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
                                            </>
                                        )}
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
        const total24Bytes = hourly24.reduce((s, h) => s + h.total, 0);
        const total24Sessions = hourly24.reduce((s, h) => s + h.sessions, 0);
        const isByteMode = total24Bytes > 0;
        const metricOf = (pt: TrafficPoint) => (isByteMode ? pt.total : pt.sessions);

        const total24 = isByteMode ? total24Bytes : total24Sessions;
        const maxHourVal = Math.max(...hourly24.map(metricOf), 0);
        const peakHour = hourly24.reduce<{ idx: number; pt: TrafficPoint }>(
            (best, pt, idx) => (metricOf(pt) > metricOf(best.pt) ? { idx, pt } : best),
            { idx: 0, pt: hourly24[0] || { label: '00h', fullLabel: '00:00', download: 0, upload: 0, total: 0, sessions: 0, revenue: 0 } }
        );

        const activeHours = hourly24
            .map((pt, idx) => ({ idx, pt }))
            .filter((h) => metricOf(h.pt) > 0 || h.pt.sessions > 0);
        const slowActiveHour = activeHours.length > 0
            ? activeHours.reduce((low, cur) => (metricOf(cur.pt) < metricOf(low.pt) ? cur : low), activeHours[0])
            : { idx: 0, pt: hourly24[0] || peakHour.pt };

        const quietestHour = hourly24.reduce<{ idx: number; pt: TrafficPoint }>(
            (low, pt, idx) => (metricOf(pt) < metricOf(low.pt) ? { idx, pt } : low),
            { idx: 0, pt: hourly24[0] || peakHour.pt }
        );

        const avgHourly = total24 / 24;
        const peakVal = metricOf(peakHour.pt);
        const slowVal = metricOf(slowActiveHour.pt);
        const peakToSlowRatio = slowVal > 0
            ? (peakVal / slowVal).toFixed(1)
            : peakVal > 0 ? '∞' : '0';
        const peakVsAvgRatio = avgHourly > 0 ? (peakVal / avgHourly).toFixed(1) : '0';

        // Daytime (06:00 - 21:59) vs Nighttime (22:00 - 05:59)
        const daytime = hourly24.filter((_, idx) => idx >= 6 && idx < 22);
        const nighttime = hourly24.filter((_, idx) => idx < 6 || idx >= 22);
        const dayTotal = daytime.reduce((s, h) => s + metricOf(h), 0);
        const daySessions = daytime.reduce((s, h) => s + h.sessions, 0);
        const nightTotal = nighttime.reduce((s, h) => s + metricOf(h), 0);
        const nightSessions = nighttime.reduce((s, h) => s + h.sessions, 0);

        const rankedHours = hourly24.map((pt, idx) => ({ idx, pt }));
        const topPeakHours = [...rankedHours].sort((a, b) => metricOf(b.pt) - metricOf(a.pt) || b.pt.sessions - a.pt.sessions).slice(0, 4);
        const slowestHours = [...rankedHours]
            .sort((a, b) => metricOf(a.pt) - metricOf(b.pt) || a.pt.sessions - b.pt.sessions)
            .slice(0, 4);

        const heatMax = Math.max(
            ...heatmapDays.flatMap((d) => d.hours.map((c) => (isByteMode ? c.total : c.sessions))),
            1
        );

        return {
            isByteMode,
            total24,
            maxHourVal,
            peakHour,
            slowActiveHour,
            quietestHour,
            avgHourly,
            peakToSlowRatio,
            peakVsAvgRatio,
            dayTotal,
            daySessions,
            nightTotal,
            nightSessions,
            topPeakHours,
            slowestHours,
            heatMax,
        };
    }, [hourly24, heatmapDays]);

    const fmtMetric = (pt: TrafficPoint) => (stats.isByteMode ? formatBytes(pt.total) : `${pt.sessions} sess`);
    const valOf = (pt: TrafficPoint) => (stats.isByteMode ? pt.total : pt.sessions);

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
    const activeInspectZone = activeInspectPt ? getHourZone(valOf(activeInspectPt)) : getHourZone(0);

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-6">
            {/* Header */}
            <div className="flex items-start justify-between gap-4 flex-wrap">
                <div>
                    <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                        <FiClock className="text-orange-500" size={18} />
                        Hourly Peak &amp; Slow-Peak Traffic Analysis (24-Hour Deep Telemetry)
                        {!stats.isByteMode && stats.total24 > 0 && (
                            <span className="px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200 text-[10px] font-semibold">
                                Session Activity Mode
                            </span>
                        )}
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
                            {stats.total24 > 0 ? Math.round((valOf(stats.peakHour.pt) / stats.total24) * 100) : 0}% of 24h
                        </span>
                    </div>
                    <p className="text-xl font-bold text-gray-900 font-mono">
                        {String(stats.peakHour.idx).padStart(2, '0')}:00 – {String(stats.peakHour.idx).padStart(2, '0')}:59
                    </p>
                    <p className="text-xs text-gray-700 font-semibold mt-1">
                        {fmtMetric(stats.peakHour.pt)} · {stats.peakHour.pt.sessions} session{stats.peakHour.pt.sessions === 1 ? '' : 's'}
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
                        {fmtMetric(stats.slowActiveHour.pt)} · {stats.slowActiveHour.pt.sessions} session{stats.slowActiveHour.pt.sessions === 1 ? '' : 's'}
                    </p>
                    <p className="text-[11px] text-gray-500 mt-0.5">
                        Quietest overall: {String(stats.quietestHour.idx).padStart(2, '0')}:00 ({fmtMetric(stats.quietestHour.pt)})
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
                        Hourly Mean: {stats.isByteMode ? `${formatBytes(stats.avgHourly)} / hr` : `${stats.avgHourly.toFixed(1)} sess / hr`}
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
                            <span className="font-bold text-gray-900">
                                {stats.isByteMode ? `${formatBytes(stats.dayTotal)} (${stats.daySessions})` : `${stats.daySessions} sess`}
                            </span>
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
                            <span className="font-bold text-gray-900">
                                {stats.isByteMode ? `${formatBytes(stats.nightTotal)} (${stats.nightSessions})` : `${stats.nightSessions} sess`}
                            </span>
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
                            <span className="text-blue-700 font-semibold">{activeInspectPt.sessions} session{activeInspectPt.sessions === 1 ? '' : 's'}</span>
                            <span className="text-emerald-700 font-semibold">
                                {stats.total24 > 0 ? Math.round((valOf(activeInspectPt) / stats.total24) * 100) : 0}% of 24h
                            </span>
                        </div>
                    </div>
                )}

                <div className="flex items-end gap-1.5 h-44 pt-2">
                    {hourly24.map((pt, idx) => {
                        const v = valOf(pt);
                        const heightPct = stats.maxHourVal > 0 ? (v / stats.maxHourVal) * 100 : 0;
                        const zone = getHourZone(v);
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
                                            height: `${Math.max(heightPct, v > 0 ? 6 : 2)}%`,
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
                        <span className="text-[11px] text-gray-500">Darker emerald/orange = heavier load</span>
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
                                    const val = stats.isByteMode ? cell.total : cell.sessions;
                                    const ratio = stats.heatMax > 0 ? val / stats.heatMax : 0;
                                    const bg = val <= 0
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
                                        <p className="font-bold text-gray-900">{fmtMetric(item.pt)}</p>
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
                                        <p className="font-bold text-gray-900">{fmtMetric(item.pt)}</p>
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

// ── Reusable 10-per-page Pagination Controls ──
export function PaginationBar({
    currentPage,
    totalItems,
    pageSize = 10,
    onPageChange,
    label = 'records',
}: {
    currentPage: number;
    totalItems: number;
    pageSize?: number;
    onPageChange: (page: number) => void;
    label?: string;
}) {
    const totalPages = Math.max(1, Math.ceil(totalItems / pageSize));
    if (totalItems === 0) return null;

    const safePage = Math.min(Math.max(1, currentPage), totalPages);
    const startIdx = (safePage - 1) * pageSize + 1;
    const endIdx = Math.min(safePage * pageSize, totalItems);

    const pages: (number | 'ellipsis')[] = [];
    if (totalPages <= 7) {
        for (let i = 1; i <= totalPages; i++) pages.push(i);
    } else {
        pages.push(1);
        if (safePage > 3) pages.push('ellipsis');
        const lo = Math.max(2, safePage - 1);
        const hi = Math.min(totalPages - 1, safePage + 1);
        for (let i = lo; i <= hi; i++) pages.push(i);
        if (safePage < totalPages - 2) pages.push('ellipsis');
        pages.push(totalPages);
    }

    return (
        <div className="px-5 py-3.5 bg-gray-50/70 border-t border-gray-100 flex items-center justify-between flex-wrap gap-3 text-xs">
            <span className="text-gray-500">
                Showing <strong className="text-gray-800">{startIdx}</strong>–<strong className="text-gray-800">{endIdx}</strong> of{' '}
                <strong className="text-gray-800">{totalItems}</strong> {label} ({pageSize} per page)
            </span>

            {totalPages > 1 && (
                <div className="flex items-center gap-1 flex-wrap">
                    <button
                        type="button"
                        disabled={safePage <= 1}
                        onClick={() => onPageChange(safePage - 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        <FiChevronLeft size={13} /> Prev
                    </button>

                    {pages.map((p, idx) =>
                        p === 'ellipsis' ? (
                            <span key={`e-${idx}`} className="px-2 text-gray-400">...</span>
                        ) : (
                            <button
                                key={p}
                                type="button"
                                onClick={() => onPageChange(p)}
                                className={`min-w-[30px] px-2.5 py-1.5 rounded-lg font-semibold border transition-all ${
                                    p === safePage
                                        ? 'bg-emerald-600 text-white border-emerald-600 shadow-sm'
                                        : 'bg-white text-gray-700 border-gray-200 hover:bg-gray-50'
                                }`}
                            >
                                {p}
                            </button>
                        )
                    )}

                    <button
                        type="button"
                        disabled={safePage >= totalPages}
                        onClick={() => onPageChange(safePage + 1)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white border border-gray-200 text-gray-700 font-medium hover:bg-gray-50 disabled:opacity-40 disabled:cursor-not-allowed"
                    >
                        Next <FiChevronRight size={13} />
                    </button>
                </div>
            )}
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
    const [pkgPage, setPkgPage] = useState(1);
    const [purchasePage, setPurchasePage] = useState(1);
    const PAGE_SIZE = 10;

    useEffect(() => {
        setPkgPage(1);
        setPurchasePage(1);
    }, [summaryRows.length, purchaseRows.length]);

    const maxPkgBytes = Math.max(...summaryRows.map((r) => r.total), 1);
    const maxPurchaseBytes = Math.max(...purchaseRows.map((r) => r.totalBytes), 1);

    const pagedPackages = summaryRows.slice((pkgPage - 1) * PAGE_SIZE, pkgPage * PAGE_SIZE);
    const pagedPurchases = purchaseRows.slice((purchasePage - 1) * PAGE_SIZE, purchasePage * PAGE_SIZE);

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
                                {pagedPackages.map((pkg) => {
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
                        <PaginationBar
                            currentPage={pkgPage}
                            totalItems={summaryRows.length}
                            pageSize={PAGE_SIZE}
                            onPageChange={setPkgPage}
                            label="packages"
                        />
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
                            {pagedPurchases.map((row) => {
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
                    <PaginationBar
                        currentPage={purchasePage}
                        totalItems={purchaseRows.length}
                        pageSize={PAGE_SIZE}
                        onPageChange={setPurchasePage}
                        label="purchases"
                    />
                </div>
            )}
        </div>
    );
}

// ── 8. Deep Network Latency, Jitter & Connection Quality Analysis ──
export function LatencyAnalysisPanel({
    samples,
    probing,
    onRunBurstProbe,
    activeIdleSeconds,
    onlineSessionsCount,
}: {
    samples: LatencySample[];
    probing: boolean;
    onRunBurstProbe: () => void;
    activeIdleSeconds: number[];
    onlineSessionsCount: number;
}) {
    const [hoverIdx, setHoverIdx] = useState<number | null>(null);

    const metrics = useMemo(() => {
        const latest = samples[samples.length - 1] || null;
        const rtts = samples.map((s) => s.clientRttMs).filter((n) => n > 0);
        const dbMs = samples.map((s) => s.supabaseMs).filter((n) => n >= 0);
        const mkReachable = samples.filter((s) => s.mikrotikReachable);
        const mkMs = mkReachable.map((s) => s.mikrotikMs);

        const avg = (arr: number[]) => (arr.length ? Math.round(arr.reduce((a, b) => a + b, 0) / arr.length) : 0);
        const min = (arr: number[]) => (arr.length ? Math.min(...arr) : 0);
        const max = (arr: number[]) => (arr.length ? Math.max(...arr) : 0);

        const sortedRtt = [...rtts].sort((a, b) => a - b);
        const p95Rtt = sortedRtt.length
            ? sortedRtt[Math.min(sortedRtt.length - 1, Math.floor(sortedRtt.length * 0.95))]
            : 0;

        // Mean successive difference jitter across client RTTs
        let jitterMs = 0;
        if (rtts.length >= 2) {
            let diffs = 0;
            for (let i = 1; i < rtts.length; i++) diffs += Math.abs(rtts[i] - rtts[i - 1]);
            jitterMs = Math.round(diffs / (rtts.length - 1));
        }

        const mkReachRate = samples.length > 0 ? Math.round((mkReachable.length / samples.length) * 100) : 0;
        const avgIdleSec = activeIdleSeconds.length > 0
            ? Math.round(activeIdleSeconds.reduce((a, b) => a + b, 0) / activeIdleSeconds.length)
            : 0;

        return {
            latest,
            avgRtt: avg(rtts),
            minRtt: min(rtts),
            maxRtt: max(rtts),
            p95Rtt,
            jitterMs,
            avgDb: avg(dbMs),
            minDb: min(dbMs),
            maxDb: max(dbMs),
            avgMk: avg(mkMs),
            mkReachRate,
            avgIdleSec,
        };
    }, [samples, activeIdleSeconds]);

    const getQualityBadge = (ms: number) => {
        if (ms <= 0) return { label: 'N/A', cls: 'bg-gray-100 text-gray-600 border-gray-200' };
        if (ms <= 120) return { label: 'Excellent', cls: 'bg-emerald-50 text-emerald-700 border-emerald-200' };
        if (ms <= 300) return { label: 'Good', cls: 'bg-blue-50 text-blue-700 border-blue-200' };
        if (ms <= 700) return { label: 'Moderate', cls: 'bg-amber-50 text-amber-700 border-amber-200' };
        return { label: 'High Latency', cls: 'bg-red-50 text-red-700 border-red-200' };
    };

    const W = 820;
    const H = 220;
    const PAD_L = 54;
    const PAD_R = 16;
    const PAD_T = 16;
    const PAD_B = 30;
    const plotW = W - PAD_L - PAD_R;
    const plotH = H - PAD_T - PAD_B;

    const maxMs = Math.max(
        ...samples.flatMap((s) => [s.clientRttMs, s.supabaseMs, s.mikrotikMs]),
        350
    );
    const getX = (i: number) =>
        samples.length <= 1 ? PAD_L + plotW / 2 : PAD_L + (i / (samples.length - 1)) * plotW;
    const getY = (ms: number) => PAD_T + plotH - (Math.max(0, ms) / maxMs) * plotH;

    const rttBadge = getQualityBadge(metrics.latest?.clientRttMs || metrics.avgRtt);
    const activePt = hoverIdx !== null && samples[hoverIdx] ? samples[hoverIdx] : metrics.latest;

    return (
        <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
            <div className="flex items-start justify-between gap-4 flex-wrap">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-cyan-500 to-blue-600 rounded-xl flex items-center justify-center shadow-sm">
                        <FiServer className="text-white" size={18} />
                    </div>
                    <div>
                        <h2 className="text-base font-semibold text-gray-900">
                            Deep Latency, Jitter &amp; Network Responsiveness Analysis
                        </h2>
                        <p className="text-xs text-gray-500">
                            Real-time end-to-end RTT, Supabase DB latency, MikroTik Router API latency, P95 tail, and mean jitter across probes
                        </p>
                    </div>
                </div>
                <button
                    type="button"
                    disabled={probing}
                    onClick={onRunBurstProbe}
                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-cyan-50 text-cyan-700 border border-cyan-200 rounded-xl text-xs font-semibold hover:bg-cyan-100 disabled:opacity-50"
                >
                    <FiRefreshCw size={13} className={probing ? 'animate-spin' : ''} />
                    {probing ? 'Probing Latency (5×)...' : 'Run 5× Latency Burst Test'}
                </button>
            </div>

            {/* 6 Latency & Jitter KPIs */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-6 gap-3">
                <div className="p-3.5 rounded-xl bg-emerald-50/70 border border-emerald-200">
                    <div className="flex items-center justify-between mb-1">
                        <span className="text-[11px] font-medium text-emerald-800">App Round-Trip</span>
                        <span className={`px-1.5 py-0.5 rounded-full text-[10px] font-semibold border ${rttBadge.cls}`}>
                            {rttBadge.label}
                        </span>
                    </div>
                    <p className="text-xl font-bold text-gray-900">{metrics.latest?.clientRttMs ?? 0} ms</p>
                    <p className="text-[10px] text-gray-500">Avg {metrics.avgRtt}ms · Min {metrics.minRtt}ms</p>
                </div>

                <div className="p-3.5 rounded-xl bg-blue-50/70 border border-blue-200">
                    <span className="text-[11px] font-medium text-blue-800">Supabase DB RTT</span>
                    <p className="text-xl font-bold text-gray-900 mt-1">{metrics.latest?.supabaseMs ?? 0} ms</p>
                    <p className="text-[10px] text-gray-500">Avg {metrics.avgDb}ms · Max {metrics.maxDb}ms</p>
                </div>

                <div className="p-3.5 rounded-xl bg-orange-50/70 border border-orange-200">
                    <span className="text-[11px] font-medium text-orange-800">MikroTik Router RTT</span>
                    <p className="text-xl font-bold text-gray-900 mt-1">
                        {metrics.latest?.mikrotikReachable ? `${metrics.latest.mikrotikMs} ms` : 'Timeout'}
                    </p>
                    <p className="text-[10px] text-gray-500">
                        {metrics.avgMk > 0 ? `Avg ${metrics.avgMk}ms` : 'Router unreachable'}
                    </p>
                </div>

                <div className="p-3.5 rounded-xl bg-violet-50/70 border border-violet-200">
                    <span className="text-[11px] font-medium text-violet-800">Network Jitter</span>
                    <p className="text-xl font-bold text-gray-900 mt-1">±{metrics.jitterMs} ms</p>
                    <p className="text-[10px] text-gray-500">Mean deviation ({samples.length} pts)</p>
                </div>

                <div className="p-3.5 rounded-xl bg-cyan-50/70 border border-cyan-200">
                    <span className="text-[11px] font-medium text-cyan-800">P95 Tail / Router SLA</span>
                    <p className="text-xl font-bold text-gray-900 mt-1">{metrics.p95Rtt} ms</p>
                    <p className="text-[10px] text-gray-500">Router reach: {metrics.mkReachRate}% probes</p>
                </div>

                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-200">
                    <span className="text-[11px] font-medium text-gray-700">Client Idle Responsiveness</span>
                    <p className="text-xl font-bold text-gray-900 mt-1">{metrics.avgIdleSec}s</p>
                    <p className="text-[10px] text-gray-500">{onlineSessionsCount} live session{onlineSessionsCount === 1 ? '' : 's'}</p>
                </div>
            </div>

            {/* Linear Latency SVG Chart */}
            <div className="p-4 rounded-xl bg-gray-50/70 border border-gray-200">
                <div className="flex items-center justify-between flex-wrap gap-2 mb-3 text-xs">
                    <div className="flex items-center gap-4 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 font-medium text-emerald-700">
                            <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Client RTT (ms)
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-blue-700">
                            <span className="w-2.5 h-2.5 rounded-full bg-blue-500" /> Supabase DB (ms)
                        </span>
                        <span className="inline-flex items-center gap-1.5 font-medium text-orange-700">
                            <span className="w-2.5 h-2.5 rounded-full bg-orange-500" /> MikroTik Router (ms)
                        </span>
                    </div>
                    {activePt && (
                        <span className="font-mono text-gray-700">
                            {activePt.label} · App {activePt.clientRttMs}ms · DB {activePt.supabaseMs}ms · Router {activePt.mikrotikReachable ? `${activePt.mikrotikMs}ms` : 'Timeout'}
                        </span>
                    )}
                </div>

                {samples.length === 0 ? (
                    <div className="h-[180px] flex items-center justify-center text-xs text-gray-400">
                        Click &ldquo;Run 5× Latency Burst Test&rdquo; to capture latency samples
                    </div>
                ) : (
                    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto overflow-visible select-none">
                        {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                            const y = PAD_T + plotH - t * plotH;
                            return (
                                <g key={i}>
                                    <line x1={PAD_L} y1={y} x2={W - PAD_R} y2={y} stroke="#e5e7eb" strokeDasharray={t === 0 ? undefined : '4 4'} />
                                    <text x={PAD_L - 8} y={y + 3} textAnchor="end" fontSize="10" fill="#6b7280">
                                        {Math.round(maxMs * t)}ms
                                    </text>
                                </g>
                            );
                        })}

                        {/* 100ms optimal & 300ms warning SLA lines */}
                        {100 <= maxMs && (
                            <line x1={PAD_L} y1={getY(100)} x2={W - PAD_R} y2={getY(100)} stroke="#10b981" strokeDasharray="3 3" strokeWidth={1} opacity={0.5} />
                        )}
                        {300 <= maxMs && (
                            <line x1={PAD_L} y1={getY(300)} x2={W - PAD_R} y2={getY(300)} stroke="#f59e0b" strokeDasharray="3 3" strokeWidth={1} opacity={0.6} />
                        )}

                        {samples.length > 1 && (
                            <>
                                <polyline
                                    fill="none"
                                    stroke="#10b981"
                                    strokeWidth="2.4"
                                    points={samples.map((s, i) => `${getX(i).toFixed(1)},${getY(s.clientRttMs).toFixed(1)}`).join(' ')}
                                />
                                <polyline
                                    fill="none"
                                    stroke="#3b82f6"
                                    strokeWidth="2"
                                    points={samples.map((s, i) => `${getX(i).toFixed(1)},${getY(s.supabaseMs).toFixed(1)}`).join(' ')}
                                />
                                <polyline
                                    fill="none"
                                    stroke="#f97316"
                                    strokeWidth="2"
                                    strokeDasharray="4 3"
                                    points={samples.map((s, i) => `${getX(i).toFixed(1)},${getY(s.mikrotikMs).toFixed(1)}`).join(' ')}
                                />
                            </>
                        )}

                        {samples.map((s, i) => {
                            const x = getX(i);
                            const isHover = hoverIdx === i;
                            return (
                                <g key={`${s.timestamp}-${i}`}>
                                    <circle cx={x} cy={getY(s.clientRttMs)} r={isHover ? 5 : 3} fill="#10b981" stroke="#fff" strokeWidth={1.5} />
                                    <circle cx={x} cy={getY(s.supabaseMs)} r={isHover ? 4.5 : 2.5} fill="#3b82f6" stroke="#fff" strokeWidth={1.5} />
                                    <circle cx={x} cy={getY(s.mikrotikMs)} r={isHover ? 4.5 : 2.5} fill="#f97316" stroke="#fff" strokeWidth={1.5} />
                                    {(i % Math.max(1, Math.ceil(samples.length / 7)) === 0 || i === samples.length - 1) && (
                                        <text x={x} y={H - 8} textAnchor="middle" fontSize="9" fill="#6b7280">
                                            {s.label}
                                        </text>
                                    )}
                                    <rect
                                        x={x - 16}
                                        y={PAD_T}
                                        width={32}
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
                )}
            </div>
        </div>
    );
}


