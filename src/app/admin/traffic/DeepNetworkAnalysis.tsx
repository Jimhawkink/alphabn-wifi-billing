'use client';

import { useState, useMemo, useEffect } from 'react';
import Link from 'next/link';
import {
    FiShield, FiAlertTriangle, FiClock, FiCheckCircle, FiXCircle,
    FiTrendingUp, FiWifi, FiDollarSign, FiPhone, FiActivity,
    FiArrowRight, FiCpu, FiLayers
} from 'react-icons/fi';
import { PaginationBar, formatBytes } from './TrafficCharts';

export interface OutageEventRow {
    id: number;
    title: string;
    reason?: string | null;
    area_scope?: string;
    starts_at: string;
    ends_at?: string | null;
    status: string;
    created_by?: string;
    created_at?: string;
}

export interface CompensationLedgerRow {
    id: number;
    outage_id?: number;
    voucher_id?: number;
    payment_id?: number;
    phone_number?: string | null;
    compensation_type?: string;
    requested_hours: number;
    granted_hours: number;
    reason?: string | null;
    created_by?: string;
    created_at: string;
}

export interface PaymentSummaryRow {
    id: number;
    phone_number: string;
    amount: number;
    package_name: string;
    payment_method: string;
    payment_reference: string;
    status: string;
    created_at: string;
    completed_at?: string;
}

export interface DeepTrafficRecordLite {
    recordId: string;
    user: string;
    phoneNumber: string;
    mpesaReference: string;
    packageName: string;
    amountPaid: number;
    address: string;
    macAddress: string;
    bytesIn: number;
    bytesOut: number;
    totalBytes: number;
    packetsIn: number;
    packetsOut: number;
    status: string;
    isOnline: boolean;
    startedAt: string;
}

interface SilentGap {
    startIso: string;
    endIso: string;
    gapHours: number;
}

function formatDurationHours(hours: number): string {
    if (hours <= 0) return '0m';
    const totalMin = Math.round(hours * 60);
    const h = Math.floor(totalMin / 60);
    const m = totalMin % 60;
    if (h >= 24) {
        const d = Math.floor(h / 24);
        const remH = h % 24;
        return `${d}d ${remH}h`;
    }
    return h > 0 ? `${h}h ${m}m` : `${m}m`;
}

export function DeepNetworkAnalysis({
    records,
    payments,
    outages,
    compensations,
    outagesSchemaReady,
    mikrotikReachable,
    dateFrom,
    dateTo,
    phoneQuery,
    mpesaQuery,
}: {
    records: DeepTrafficRecordLite[];
    payments: PaymentSummaryRow[];
    outages: OutageEventRow[];
    compensations: CompensationLedgerRow[];
    outagesSchemaReady: boolean;
    mikrotikReachable: boolean;
    dateFrom: string;
    dateTo: string;
    phoneQuery: string;
    mpesaQuery: string;
}) {
    const [outageTab, setOutageTab] = useState<'events' | 'compensations' | 'silentGaps'>('events');
    const [outagePage, setOutagePage] = useState(1);
    const [compPage, setCompPage] = useState(1);
    const [gapPage, setGapPage] = useState(1);
    const [vipPage, setVipPage] = useState(1);
    const PAGE_SIZE = 10;

    // Filter payments & outages by active date/phone/ref filters
    const filteredPayments = useMemo(() => {
        const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
        const toMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null;
        const pQ = phoneQuery.trim().replace(/\D/g, '');
        const mQ = mpesaQuery.trim().toLowerCase();

        return payments.filter((p) => {
            if (fromMs !== null || toMs !== null) {
                const t = p.created_at ? new Date(p.created_at).getTime() : 0;
                if (!t || Number.isNaN(t)) return false;
                if (fromMs !== null && t < fromMs) return false;
                if (toMs !== null && t > toMs) return false;
            }
            if (pQ && !(p.phone_number || '').replace(/\D/g, '').includes(pQ.replace(/^254|^0/, ''))) {
                return false;
            }
            if (mQ && !(p.payment_reference || '').toLowerCase().includes(mQ)) {
                return false;
            }
            return true;
        });
    }, [payments, dateFrom, dateTo, phoneQuery, mpesaQuery]);

    const filteredOutages = useMemo(() => {
        const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
        const toMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null;
        return outages.filter((o) => {
            if (fromMs !== null || toMs !== null) {
                const t = o.starts_at ? new Date(o.starts_at).getTime() : 0;
                if (!t || Number.isNaN(t)) return false;
                if (fromMs !== null && t < fromMs) return false;
                if (toMs !== null && t > toMs) return false;
            }
            return true;
        });
    }, [outages, dateFrom, dateTo]);

    const filteredCompensations = useMemo(() => {
        const fromMs = dateFrom ? new Date(`${dateFrom}T00:00:00`).getTime() : null;
        const toMs = dateTo ? new Date(`${dateTo}T23:59:59.999`).getTime() : null;
        const pQ = phoneQuery.trim().replace(/\D/g, '');
        return compensations.filter((c) => {
            if (fromMs !== null || toMs !== null) {
                const t = c.created_at ? new Date(c.created_at).getTime() : 0;
                if (!t || Number.isNaN(t)) return false;
                if (fromMs !== null && t < fromMs) return false;
                if (toMs !== null && t > toMs) return false;
            }
            if (pQ && !(c.phone_number || '').replace(/\D/g, '').includes(pQ.replace(/^254|^0/, ''))) {
                return false;
            }
            return true;
        });
    }, [compensations, dateFrom, dateTo, phoneQuery]);

    // Detect Silent Zero-Activity Windows (>= 4h gaps between consecutive sessions)
    const silentGaps = useMemo<SilentGap[]>(() => {
        const sorted = [...records]
            .map((r) => new Date(r.startedAt).getTime())
            .filter((t) => !Number.isNaN(t) && t > 0)
            .sort((a, b) => a - b);

        const gaps: SilentGap[] = [];
        for (let i = 1; i < sorted.length; i++) {
            const diffHours = (sorted[i] - sorted[i - 1]) / 3600000;
            if (diffHours >= 4) {
                gaps.push({
                    startIso: new Date(sorted[i - 1]).toISOString(),
                    endIso: new Date(sorted[i]).toISOString(),
                    gapHours: diffHours,
                });
            }
        }
        return gaps.sort((a, b) => b.gapHours - a.gapHours);
    }, [records]);

    // Outage KPIs
    const outageStats = useMemo(() => {
        const openCount = filteredOutages.filter((o) => o.status === 'open').length;
        const resolvedCount = filteredOutages.filter((o) => o.status === 'resolved').length;

        let totalDowntimeHours = 0;
        filteredOutages.forEach((o) => {
            if (o.status === 'cancelled') return;
            const start = new Date(o.starts_at).getTime();
            const end = o.ends_at ? new Date(o.ends_at).getTime() : Date.now();
            if (!Number.isNaN(start) && !Number.isNaN(end) && end > start) {
                totalDowntimeHours += (end - start) / 3600000;
            }
        });

        const totalGrantedHours = filteredCompensations.reduce((s, c) => s + Number(c.granted_hours || 0), 0);
        const uniqueCompPhones = new Set(filteredCompensations.map((c) => c.phone_number).filter(Boolean)).size;

        // Observation window in hours (at least 24h or span of records/outages)
        const allTs = [
            ...records.map((r) => new Date(r.startedAt).getTime()),
            ...filteredOutages.map((o) => new Date(o.starts_at).getTime()),
        ].filter((t) => !Number.isNaN(t) && t > 0);
        const spanHours = allTs.length >= 2
            ? Math.max(24, (Math.max(...allTs) - Math.min(...allTs)) / 3600000)
            : 24 * 7;
        const uptimePct = Math.max(0, Math.min(100, ((spanHours - totalDowntimeHours) / spanHours) * 100));

        return {
            total: filteredOutages.length,
            openCount,
            resolvedCount,
            totalDowntimeHours,
            uptimePct: Number(uptimePct.toFixed(2)),
            totalGrantedHours,
            uniqueCompPhones,
        };
    }, [filteredOutages, filteredCompensations, records]);

    // Payment Conversion & Drop-off Funnel
    const paymentAnalytics = useMemo(() => {
        const completed = filteredPayments.filter((p) => p.status === 'completed');
        const pending = filteredPayments.filter((p) => p.status === 'pending');
        const failed = filteredPayments.filter((p) => p.status === 'failed' || p.status === 'cancelled');

        const collectedAmt = completed.reduce((s, p) => s + Number(p.amount || 0), 0);
        const abandonedAmt = [...pending, ...failed].reduce((s, p) => s + Number(p.amount || 0), 0);
        const totalAttempts = filteredPayments.length;
        const successRate = totalAttempts > 0 ? Math.round((completed.length / totalAttempts) * 100) : 0;

        const withTrafficCount = records.filter((r) => r.totalBytes > 0).length;
        const activatedPct = totalAttempts > 0 ? Math.min(100, Math.round((records.length / totalAttempts) * 100)) : records.length > 0 ? 100 : 0;
        const consumingPct = totalAttempts > 0 ? Math.min(100, Math.round((withTrafficCount / totalAttempts) * 100)) : records.length > 0 ? Math.round((withTrafficCount / Math.max(1, records.length)) * 100) : 0;

        return {
            totalAttempts,
            completedCount: completed.length,
            pendingCount: pending.length,
            failedCount: failed.length,
            collectedAmt,
            abandonedAmt,
            successRate,
            withTrafficCount,
            activatedPct,
            consumingPct,
        };
    }, [filteredPayments, records]);

    // Traffic Behavior, Symmetry & Packet Profiling
    const behaviorStats = useMemo(() => {
        let downloadHeavy = 0;
        let balanced = 0;
        let uploadHeavy = 0;

        let bulkPkts = 0;
        let webPkts = 0;
        let chatPkts = 0;

        const statusCounts: Record<string, number> = {
            online: 0,
            active: 0,
            expired: 0,
            disconnected: 0,
            revoked: 0,
            other: 0,
        };

        records.forEach((r) => {
            if (r.isOnline) statusCounts.online += 1;
            else if (statusCounts[r.status] !== undefined) statusCounts[r.status] += 1;
            else statusCounts.other += 1;

            if (r.totalBytes > 0) {
                const downPct = (r.bytesIn / r.totalBytes) * 100;
                if (downPct >= 80) downloadHeavy += 1;
                else if (downPct >= 55) balanced += 1;
                else uploadHeavy += 1;
            }

            const totalPkts = r.packetsIn + r.packetsOut;
            if (totalPkts > 0) {
                const avgPktSize = r.totalBytes / totalPkts;
                if (avgPktSize >= 900) bulkPkts += 1;
                else if (avgPktSize >= 400) webPkts += 1;
                else chatPkts += 1;
            }
        });

        const totalWithBytes = downloadHeavy + balanced + uploadHeavy;
        const totalWithPkts = bulkPkts + webPkts + chatPkts;

        return {
            downloadHeavy,
            balanced,
            uploadHeavy,
            totalWithBytes,
            bulkPkts,
            webPkts,
            chatPkts,
            totalWithPkts,
            statusCounts,
        };
    }, [records]);

    // VIP & Repeat Customer Aggregation by Phone Number
    const vipCustomers = useMemo(() => {
        const map = new Map<string, {
            phone: string;
            sessions: number;
            onlineCount: number;
            totalSpend: number;
            bytesIn: number;
            bytesOut: number;
            totalBytes: number;
            packages: Set<string>;
            lastSeen: string;
        }>();

        records.forEach((r) => {
            const key = r.phoneNumber || `USER:${r.user}`;
            const cur = map.get(key) || {
                phone: key,
                sessions: 0,
                onlineCount: 0,
                totalSpend: 0,
                bytesIn: 0,
                bytesOut: 0,
                totalBytes: 0,
                packages: new Set<string>(),
                lastSeen: r.startedAt || '',
            };
            cur.sessions += 1;
            if (r.isOnline) cur.onlineCount += 1;
            cur.totalSpend += r.amountPaid || 0;
            cur.bytesIn += r.bytesIn;
            cur.bytesOut += r.bytesOut;
            cur.totalBytes += r.totalBytes;
            if (r.packageName) cur.packages.add(r.packageName);
            if (r.startedAt && (!cur.lastSeen || new Date(r.startedAt).getTime() > new Date(cur.lastSeen).getTime())) {
                cur.lastSeen = r.startedAt;
            }
            map.set(key, cur);
        });

        return Array.from(map.values())
            .map((v) => ({
                ...v,
                packagesList: Array.from(v.packages),
            }))
            .sort((a, b) => b.totalBytes - a.totalBytes || b.sessions - a.sessions);
    }, [records]);

    useEffect(() => {
        setOutagePage(1);
        setCompPage(1);
        setGapPage(1);
        setVipPage(1);
    }, [filteredOutages.length, filteredCompensations.length, silentGaps.length, vipCustomers.length]);

    const pagedOutages = filteredOutages.slice((outagePage - 1) * PAGE_SIZE, outagePage * PAGE_SIZE);
    const pagedComps = filteredCompensations.slice((compPage - 1) * PAGE_SIZE, compPage * PAGE_SIZE);
    const pagedGaps = silentGaps.slice((gapPage - 1) * PAGE_SIZE, gapPage * PAGE_SIZE);
    const pagedVips = vipCustomers.slice((vipPage - 1) * PAGE_SIZE, vipPage * PAGE_SIZE);
    const maxVipBytes = Math.max(...vipCustomers.map((v) => v.totalBytes), 1);

    return (
        <div className="space-y-6">
            {/* ═══ 1. NETWORK OUTAGES, UPTIME SLA & RECOVERY ANALYSIS ═══ */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-3">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 bg-gradient-to-br from-rose-500 to-orange-600 rounded-xl flex items-center justify-center shadow-sm">
                            <FiShield className="text-white" size={18} />
                        </div>
                        <div>
                            <h2 className="text-base font-semibold text-gray-900">
                                Network Outages, Uptime Reliability &amp; Compensation Impact
                            </h2>
                            <p className="text-xs text-gray-500">
                                Tracks logged outage windows, silent traffic blackouts, SLA uptime %, and compensated voucher hours
                            </p>
                        </div>
                    </div>
                    <Link
                        href="/admin/recovery"
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 bg-rose-50 text-rose-700 border border-rose-200 rounded-xl text-xs font-semibold hover:bg-rose-100 transition-all"
                    >
                        Open Recovery Center <FiArrowRight size={13} />
                    </Link>
                </div>

                <div className="p-6 space-y-5">
                    {!outagesSchemaReady && (
                        <div className="p-3.5 rounded-xl bg-amber-50 border border-amber-200 flex items-center gap-3 text-xs text-amber-800">
                            <FiAlertTriangle className="text-amber-600 flex-shrink-0" size={16} />
                            <span>
                                Outage tables (<code className="font-mono bg-white px-1 rounded">wifi_outage_events</code> / <code className="font-mono bg-white px-1 rounded">wifi_compensation_ledger</code>) are not installed on this database yet — run <code className="font-mono bg-white px-1 rounded">outage_recovery_schema.sql</code> in Supabase SQL Editor. Silent Traffic Blackouts &amp; Router Health below still analyze automatically.
                            </span>
                        </div>
                    )}

                    {/* Outage KPI Strip */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
                        <div className="p-4 rounded-xl bg-emerald-50/70 border border-emerald-200">
                            <p className="text-xs font-medium text-emerald-700">Estimated Uptime SLA</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">{outageStats.uptimePct}%</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                Router now: {mikrotikReachable ? 'Online' : 'Offline'}
                            </p>
                        </div>

                        <div className="p-4 rounded-xl bg-rose-50/70 border border-rose-200">
                            <p className="text-xs font-medium text-rose-700">Logged Outages</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">{outageStats.total}</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                {outageStats.openCount} open · {outageStats.resolvedCount} resolved
                            </p>
                        </div>

                        <div className="p-4 rounded-xl bg-orange-50/70 border border-orange-200">
                            <p className="text-xs font-medium text-orange-700">Logged Downtime</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">{formatDurationHours(outageStats.totalDowntimeHours)}</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                Across filtered outages
                            </p>
                        </div>

                        <div className="p-4 rounded-xl bg-blue-50/70 border border-blue-200">
                            <p className="text-xs font-medium text-blue-700">Recovery Granted</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">{outageStats.totalGrantedHours.toFixed(1)}h</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                {filteredCompensations.length} vouchers ({outageStats.uniqueCompPhones} users)
                            </p>
                        </div>

                        <div className="p-4 rounded-xl bg-amber-50/70 border border-amber-200">
                            <p className="text-xs font-medium text-amber-800">Silent Gaps (≥4h)</p>
                            <p className="text-2xl font-bold text-gray-900 mt-1">{silentGaps.length}</p>
                            <p className="text-[11px] text-gray-500 mt-0.5">
                                {silentGaps[0] ? `Longest: ${formatDurationHours(silentGaps[0].gapHours)}` : 'No long traffic gaps'}
                            </p>
                        </div>
                    </div>

                    {/* Outage Sub-Tabs */}
                    <div className="flex items-center gap-1.5 bg-gray-100 p-1 rounded-xl w-fit flex-wrap">
                        <button
                            type="button"
                            onClick={() => setOutageTab('events')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                outageTab === 'events' ? 'bg-white text-rose-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            Outage Events ({filteredOutages.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setOutageTab('compensations')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                outageTab === 'compensations' ? 'bg-white text-blue-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            Recovery Compensations ({filteredCompensations.length})
                        </button>
                        <button
                            type="button"
                            onClick={() => setOutageTab('silentGaps')}
                            className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                outageTab === 'silentGaps' ? 'bg-white text-amber-700 shadow-sm' : 'text-gray-600 hover:text-gray-900'
                            }`}
                        >
                            Detected Zero-Traffic Gaps ({silentGaps.length})
                        </button>
                    </div>

                    {outageTab === 'events' && (
                        filteredOutages.length === 0 ? (
                            <div className="py-10 text-center text-sm text-gray-400 border border-dashed border-gray-200 rounded-xl">
                                No network outage events recorded in this date window
                            </div>
                        ) : (
                            <div className="border border-gray-200 rounded-xl overflow-hidden">
                                <div className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead>
                                            <tr className="bg-gray-50">
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Outage Title</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Scope / Reason</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Started → Ended</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Duration</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Status</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 text-xs">
                                            {pagedOutages.map((o) => {
                                                const start = new Date(o.starts_at).getTime();
                                                const end = o.ends_at ? new Date(o.ends_at).getTime() : Date.now();
                                                const durH = end > start ? (end - start) / 3600000 : 0;
                                                return (
                                                    <tr key={o.id} className="hover:bg-gray-50">
                                                        <td className="px-4 py-3 font-semibold text-gray-900">{o.title}</td>
                                                        <td className="px-4 py-3 text-gray-600">{o.reason || o.area_scope || 'Global'}</td>
                                                        <td className="px-4 py-3 text-gray-600">
                                                            {new Date(o.starts_at).toLocaleString('en-KE', { dateStyle: 'short', timeStyle: 'short' })}
                                                            {' → '}
                                                            {o.ends_at ? new Date(o.ends_at).toLocaleString('en-KE', { dateStyle: 'short', timeStyle: 'short' }) : 'Ongoing'}
                                                        </td>
                                                        <td className="px-4 py-3 font-semibold text-orange-700">{formatDurationHours(durH)}</td>
                                                        <td className="px-4 py-3">
                                                            <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                                                o.status === 'resolved'
                                                                    ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                                    : o.status === 'open'
                                                                        ? 'bg-red-50 text-red-700 border-red-200'
                                                                        : 'bg-gray-100 text-gray-600 border-gray-200'
                                                            }`}>
                                                                {o.status}
                                                            </span>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                                <PaginationBar
                                    currentPage={outagePage}
                                    totalItems={filteredOutages.length}
                                    pageSize={PAGE_SIZE}
                                    onPageChange={setOutagePage}
                                    label="outages"
                                />
                            </div>
                        )
                    )}

                    {outageTab === 'compensations' && (
                        filteredCompensations.length === 0 ? (
                            <div className="py-10 text-center text-sm text-gray-400 border border-dashed border-gray-200 rounded-xl">
                                No outage compensation entries recorded in this window
                            </div>
                        ) : (
                            <div className="border border-gray-200 rounded-xl overflow-hidden">
                                <div className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead>
                                            <tr className="bg-gray-50">
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Phone</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Type</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Requested / Granted</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Reason</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Date</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 text-xs">
                                            {pagedComps.map((c) => (
                                                <tr key={c.id} className="hover:bg-gray-50">
                                                    <td className="px-4 py-3 font-mono font-semibold text-gray-900">{c.phone_number || '-'}</td>
                                                    <td className="px-4 py-3 uppercase text-[11px] text-blue-700 font-semibold">{c.compensation_type || 'extend'}</td>
                                                    <td className="px-4 py-3 font-semibold text-emerald-700">
                                                        {c.requested_hours}h req → {c.granted_hours}h granted
                                                    </td>
                                                    <td className="px-4 py-3 text-gray-600">{c.reason || '-'}</td>
                                                    <td className="px-4 py-3 text-gray-500">
                                                        {new Date(c.created_at).toLocaleString('en-KE', { dateStyle: 'short', timeStyle: 'short' })}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <PaginationBar
                                    currentPage={compPage}
                                    totalItems={filteredCompensations.length}
                                    pageSize={PAGE_SIZE}
                                    onPageChange={setCompPage}
                                    label="compensations"
                                />
                            </div>
                        )
                    )}

                    {outageTab === 'silentGaps' && (
                        silentGaps.length === 0 ? (
                            <div className="py-10 text-center text-sm text-gray-400 border border-dashed border-gray-200 rounded-xl">
                                No zero-traffic gaps ≥ 4 hours detected across filtered sessions
                            </div>
                        ) : (
                            <div className="border border-gray-200 rounded-xl overflow-hidden">
                                <div className="overflow-x-auto">
                                    <table className="w-full">
                                        <thead>
                                            <tr className="bg-gray-50">
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Gap Start (Last Session)</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Gap End (Next Session)</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Zero-Activity Duration</th>
                                                <th className="text-left px-4 py-3 text-xs font-semibold text-gray-500 uppercase">Severity</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-100 text-xs">
                                            {pagedGaps.map((g, i) => (
                                                <tr key={`${g.startIso}-${i}`} className="hover:bg-gray-50">
                                                    <td className="px-4 py-3 text-gray-700">{new Date(g.startIso).toLocaleString('en-KE')}</td>
                                                    <td className="px-4 py-3 text-gray-700">{new Date(g.endIso).toLocaleString('en-KE')}</td>
                                                    <td className="px-4 py-3 font-bold text-amber-700">{formatDurationHours(g.gapHours)}</td>
                                                    <td className="px-4 py-3">
                                                        <span className={`px-2 py-0.5 rounded-full text-[11px] font-semibold border ${
                                                            g.gapHours >= 12
                                                                ? 'bg-red-50 text-red-700 border-red-200'
                                                                : 'bg-amber-50 text-amber-700 border-amber-200'
                                                        }`}>
                                                            {g.gapHours >= 12 ? 'Major Silent Window' : 'Moderate Quiet Gap'}
                                                        </span>
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                                <PaginationBar
                                    currentPage={gapPage}
                                    totalItems={silentGaps.length}
                                    pageSize={PAGE_SIZE}
                                    onPageChange={setGapPage}
                                    label="silent windows"
                                />
                            </div>
                        )
                    )}
                </div>
            </div>

            {/* ═══ 2. M-PESA CONVERSION FUNNEL + PACKET/BEHAVIOR DIAGNOSTICS ═══ */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                {/* M-Pesa Payment Funnel & Drop-off */}
                <div className="xl:col-span-6 bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                        <div>
                            <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                                <FiDollarSign className="text-emerald-600" size={17} />
                                M-Pesa Checkout Funnel &amp; Drop-Off Diagnostics
                            </h2>
                            <p className="text-xs text-gray-500 mt-0.5">Tracks initiated STK pushes through completed payments and active traffic usage</p>
                        </div>
                        <span className="px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-xs font-semibold">
                            {paymentAnalytics.successRate}% STK Success
                        </span>
                    </div>

                    <div className="grid grid-cols-3 gap-3">
                        <div className="p-3 rounded-xl bg-emerald-50/70 border border-emerald-100">
                            <p className="text-[11px] text-emerald-700 font-medium flex items-center gap-1"><FiCheckCircle size={11} /> Completed</p>
                            <p className="text-lg font-bold text-gray-900 mt-0.5">{paymentAnalytics.completedCount}</p>
                            <p className="text-[11px] text-emerald-700 font-semibold">KSh {paymentAnalytics.collectedAmt.toLocaleString()}</p>
                        </div>
                        <div className="p-3 rounded-xl bg-amber-50/70 border border-amber-100">
                            <p className="text-[11px] text-amber-700 font-medium flex items-center gap-1"><FiClock size={11} /> Pending</p>
                            <p className="text-lg font-bold text-gray-900 mt-0.5">{paymentAnalytics.pendingCount}</p>
                            <p className="text-[11px] text-gray-500">Awaiting PIN</p>
                        </div>
                        <div className="p-3 rounded-xl bg-red-50/70 border border-red-100">
                            <p className="text-[11px] text-red-700 font-medium flex items-center gap-1"><FiXCircle size={11} /> Failed / Cancel</p>
                            <p className="text-lg font-bold text-gray-900 mt-0.5">{paymentAnalytics.failedCount}</p>
                            <p className="text-[11px] text-red-600 font-medium">KSh {paymentAnalytics.abandonedAmt.toLocaleString()} lost</p>
                        </div>
                    </div>

                    <div className="space-y-3 pt-2">
                        {[
                            { label: '1. M-Pesa Requests Initiated', count: paymentAnalytics.totalAttempts, pct: paymentAnalytics.totalAttempts > 0 ? 100 : 0, color: 'from-blue-400 to-blue-600' },
                            { label: '2. M-Pesa Payments Completed', count: paymentAnalytics.completedCount, pct: paymentAnalytics.successRate, color: 'from-emerald-400 to-emerald-600' },
                            { label: '3. Sessions / Vouchers Activated', count: records.length, pct: paymentAnalytics.activatedPct, color: 'from-cyan-400 to-cyan-600' },
                            { label: '4. Sessions Consuming Bandwidth', count: paymentAnalytics.withTrafficCount, pct: paymentAnalytics.consumingPct, color: 'from-violet-400 to-violet-600' },
                        ].map((step) => (
                            <div key={step.label}>
                                <div className="flex items-center justify-between text-xs mb-1">
                                    <span className="font-medium text-gray-700">{step.label}</span>
                                    <span className="font-bold text-gray-900">{step.count} ({step.pct}%)</span>
                                </div>
                                <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden">
                                    <div className={`h-full bg-gradient-to-r ${step.color} rounded-full`} style={{ width: `${Math.max(step.pct, step.count > 0 ? 3 : 0)}%` }} />
                                </div>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Packet Classification, Symmetry & Session Outcome Diagnostics */}
                <div className="xl:col-span-6 bg-white rounded-2xl border border-gray-200 shadow-sm p-6 space-y-5">
                    <div>
                        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                            <FiCpu className="text-indigo-600" size={17} />
                            Traffic Behavior, Symmetry &amp; Session Lifecycle Intelligence
                        </h2>
                        <p className="text-xs text-gray-500 mt-0.5">Download/Upload ratio profiles, packet payload sizing, and session outcome distribution</p>
                    </div>

                    {/* Symmetry Classification */}
                    <div className="space-y-2.5">
                        <p className="text-xs font-semibold text-gray-700 uppercase tracking-wider flex items-center gap-1.5">
                            <FiActivity size={12} className="text-cyan-600" /> Down/Up Symmetry Profile ({behaviorStats.totalWithBytes} active byte sessions)
                        </p>
                        {[
                            { label: 'Streaming / Heavy Downloaders (≥80% ↓)', count: behaviorStats.downloadHeavy, color: 'bg-cyan-500' },
                            { label: 'Balanced Web & Social Browsing (55–79% ↓)', count: behaviorStats.balanced, color: 'bg-emerald-500' },
                            { label: 'Upload-Heavy / Video Calls / Sharing (<55% ↓)', count: behaviorStats.uploadHeavy, color: 'bg-violet-500' },
                        ].map((row) => {
                            const pct = behaviorStats.totalWithBytes > 0 ? Math.round((row.count / behaviorStats.totalWithBytes) * 100) : 0;
                            return (
                                <div key={row.label}>
                                    <div className="flex justify-between text-xs mb-1">
                                        <span className="text-gray-700">{row.label}</span>
                                        <span className="font-semibold text-gray-900">{row.count} ({pct}%)</span>
                                    </div>
                                    <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden">
                                        <div className={`h-full ${row.color} rounded-full`} style={{ width: `${Math.max(pct, row.count > 0 ? 3 : 0)}%` }} />
                                    </div>
                                </div>
                            );
                        })}
                    </div>

                    {/* Packet Payload Profile + Session Status Mix */}
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-gray-100">
                        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
                            <p className="text-[11px] font-semibold text-gray-700 uppercase flex items-center gap-1">
                                <FiLayers size={11} className="text-indigo-600" /> Packet Payload Profile
                            </p>
                            <div className="flex justify-between text-xs"><span className="text-gray-600">Bulk / Video (&gt;900 B/pkt)</span><span className="font-bold text-gray-900">{behaviorStats.bulkPkts}</span></div>
                            <div className="flex justify-between text-xs"><span className="text-gray-600">Web / Mixed (400–900 B/pkt)</span><span className="font-bold text-gray-900">{behaviorStats.webPkts}</span></div>
                            <div className="flex justify-between text-xs"><span className="text-gray-600">Calls / Chat (&lt;400 B/pkt)</span><span className="font-bold text-gray-900">{behaviorStats.chatPkts}</span></div>
                        </div>

                        <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
                            <p className="text-[11px] font-semibold text-gray-700 uppercase flex items-center gap-1">
                                <FiWifi size={11} className="text-emerald-600" /> Session Outcome Breakdown
                            </p>
                            <div className="flex justify-between text-xs"><span className="text-emerald-700 font-medium">Live Online</span><span className="font-bold text-gray-900">{behaviorStats.statusCounts.online}</span></div>
                            <div className="flex justify-between text-xs"><span className="text-blue-700 font-medium">Active / Valid</span><span className="font-bold text-gray-900">{behaviorStats.statusCounts.active}</span></div>
                            <div className="flex justify-between text-xs"><span className="text-gray-600">Expired / Ended</span><span className="font-bold text-gray-900">{behaviorStats.statusCounts.expired + behaviorStats.statusCounts.disconnected}</span></div>
                            <div className="flex justify-between text-xs"><span className="text-red-600">Revoked</span><span className="font-bold text-gray-900">{behaviorStats.statusCounts.revoked}</span></div>
                        </div>
                    </div>
                </div>
            </div>

            {/* ═══ 3. VIP & REPEAT HEAVY-TRAFFIC CUSTOMERS (AGGREGATED BY PHONE, 10 PER PAGE) ═══ */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
                    <div>
                        <h2 className="text-base font-semibold text-gray-900 flex items-center gap-2">
                            <FiTrendingUp className="text-orange-500" size={17} />
                            Repeat &amp; VIP Customer Bandwidth Aggregation (Grouped by Phone Number)
                        </h2>
                        <p className="text-xs text-gray-500 mt-0.5">
                            Combines multiple purchases/sessions per customer phone number to identify your top repeat spenders and heaviest lifetime consumers
                        </p>
                    </div>
                    <span className="text-xs text-gray-500 font-medium">
                        {vipCustomers.length} unique customer{vipCustomers.length === 1 ? '' : 's'}
                    </span>
                </div>

                {vipCustomers.length === 0 ? (
                    <div className="py-12 text-center text-sm text-gray-400">
                        No customer records match the current filters
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-gray-50">
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Customer Phone</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Sessions &amp; Plans</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Cumulative Spend</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Lifetime Consumed Progress</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">MB / KSh</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase">Last Active</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100 text-xs">
                                {pagedVips.map((v) => {
                                    const pct = maxVipBytes > 0 ? Math.round((v.totalBytes / maxVipBytes) * 100) : 0;
                                    const downRatio = v.totalBytes > 0 ? (v.bytesIn / v.totalBytes) * 100 : 0;
                                    const mbPerKsh = v.totalSpend > 0 ? (v.totalBytes / (1024 * 1024)) / v.totalSpend : 0;
                                    return (
                                        <tr key={v.phone} className="hover:bg-gray-50/70">
                                            <td className="px-5 py-3.5">
                                                <div className="flex items-center gap-2">
                                                    <FiPhone className="text-gray-400" size={12} />
                                                    <span className="font-mono font-semibold text-gray-900">{v.phone}</span>
                                                    {v.onlineCount > 0 && (
                                                        <span className="px-1.5 py-0.5 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200 text-[10px] font-semibold">
                                                            {v.onlineCount} LIVE
                                                        </span>
                                                    )}
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5">
                                                <p className="font-semibold text-gray-900">{v.sessions} session{v.sessions === 1 ? '' : 's'}</p>
                                                <p className="text-[11px] text-gray-500 truncate max-w-[200px]">{v.packagesList.join(', ') || '-'}</p>
                                            </td>
                                            <td className="px-5 py-3.5 font-bold text-emerald-700">
                                                KSh {v.totalSpend.toLocaleString()}
                                            </td>
                                            <td className="px-5 py-3.5 min-w-[230px]">
                                                <div className="flex items-center justify-between mb-1">
                                                    <span className="font-bold text-gray-900">{formatBytes(v.totalBytes)}</span>
                                                    <span className="text-[11px] text-gray-500">{pct}% of top</span>
                                                </div>
                                                <div className="w-full h-2.5 bg-gray-100 rounded-full overflow-hidden flex mb-1">
                                                    <div className="h-full bg-cyan-500" style={{ width: `${(pct * downRatio) / 100}%` }} />
                                                    <div className="h-full bg-violet-500" style={{ width: `${(pct * (100 - downRatio)) / 100}%` }} />
                                                </div>
                                                <div className="flex justify-between text-[10px] text-gray-500">
                                                    <span className="text-cyan-700">↓ {formatBytes(v.bytesIn)}</span>
                                                    <span className="text-violet-700">↑ {formatBytes(v.bytesOut)}</span>
                                                </div>
                                            </td>
                                            <td className="px-5 py-3.5 font-medium text-gray-700">
                                                {mbPerKsh > 0 ? `${mbPerKsh.toFixed(1)} MB` : '-'}
                                            </td>
                                            <td className="px-5 py-3.5 text-gray-500">
                                                {v.lastSeen ? new Date(v.lastSeen).toLocaleString('en-KE', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <PaginationBar
                            currentPage={vipPage}
                            totalItems={vipCustomers.length}
                            pageSize={PAGE_SIZE}
                            onPageChange={setVipPage}
                            label="customers"
                        />
                    </div>
                )}
            </div>
        </div>
    );
}
