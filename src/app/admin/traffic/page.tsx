'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import {
    FiActivity, FiRefreshCw, FiWifi, FiXCircle, FiDownload, FiUpload,
    FiUsers, FiClock, FiAlertCircle, FiZap, FiSearch, FiPhone, FiHash,
    FiCalendar, FiSliders, FiFilter, FiDollarSign, FiEye, FiX, FiCheck,
    FiDatabase, FiTrendingUp, FiBarChart2
} from 'react-icons/fi';
import toast from 'react-hot-toast';
import {
    TrafficLinearChart,
    PeriodComparisonChart,
    HeavyConcentrationChart,
    PackageTrafficBreakdown,
    HeavyUsersLeaderboard,
    HourlyPeakAnalysisPanel,
    PurchasedPackageDataGrid,
    PaginationBar,
    LatencyAnalysisPanel,
    formatBytes,
    TrafficPoint,
    ComparisonPoint,
    PackageComparisonItem,
    HeavyUserItem,
    HourlyHeatmapDay,
    PurchasedPackageSummaryRow,
    PurchasedPackageSessionRow,
    LatencySample,
} from './TrafficCharts';
import {
    DeepNetworkAnalysis,
    OutageEventRow,
    CompensationLedgerRow,
    PaymentSummaryRow,
} from './DeepNetworkAnalysis';

interface UnifiedTrafficRecord {
    recordId: string;
    sessionId: string;
    user: string;
    voucherCode: string;
    phoneNumber: string;
    mpesaReference: string;
    paymentMethod: string;
    amountPaid: number;
    paymentStatus: string;
    packageName: string;
    speedLimit: string;
    mikrotikProfile: string;
    durationHours: number;
    address: string;
    macAddress: string;
    uptime: string;
    uptimeSeconds: number;
    idleTime: string;
    server: string;
    bytesIn: number;
    bytesOut: number;
    totalBytes: number;
    packetsIn: number;
    packetsOut: number;
    status: string;
    isOnline: boolean;
    startedAt: string;
    expiresAt: string;
    endedAt: string;
    source: string;
}

interface PackageItem {
    id: number;
    name: string;
    duration_hours: number;
    duration_label: string;
    price: number;
    speed_limit?: string;
    mikrotik_profile: string;
}

interface TrafficApiResponse {
    success: boolean;
    mikrotikReachable: boolean;
    mikrotikError?: string | null;
    totalRegisteredUsers: number;
    totalActiveUsers: number;
    totalBytesIn: number;
    totalBytesOut: number;
    combinedBytesIn?: number;
    combinedBytesOut?: number;
    records?: UnifiedTrafficRecord[];
    packages?: PackageItem[];
    payments?: PaymentSummaryRow[];
    outages?: OutageEventRow[];
    compensations?: CompensationLedgerRow[];
    outagesSchemaReady?: boolean;
    latency?: {
        supabaseMs: number;
        mikrotikMs: number;
        totalApiMs: number;
        dbReachable?: boolean;
        mikrotikReachable: boolean;
        checkedAt: string;
    };
    checkedAt: string;
}

function parseIdleSeconds(raw?: string | null): number {
    if (!raw || raw === '-' || raw === '—') return 0;
    const text = raw.trim().toLowerCase();
    let total = 0;
    let matched = false;
    const regex = /(\d+(?:\.\d+)?)(w|d|h|ms|m|s)/g;
    let match: RegExpExecArray | null;
    while ((match = regex.exec(text)) !== null) {
        matched = true;
        const val = parseFloat(match[1]);
        const unit = match[2];
        if (unit === 'w') total += val * 604800;
        else if (unit === 'd') total += val * 86400;
        else if (unit === 'h') total += val * 3600;
        else if (unit === 'm') total += val * 60;
        else if (unit === 's') total += val;
        else if (unit === 'ms') total += val / 1000;
    }
    if (matched) return Math.round(total);
    const parts = text.split(':').map((p) => Number(p));
    if (parts.length === 3 && parts.every((n) => !Number.isNaN(n))) {
        return parts[0] * 3600 + parts[1] * 60 + parts[2];
    }
    return 0;
}

interface LiveTelemetryPoint {
    timestamp: string;
    label: string;
    download: number;
    upload: number;
    total: number;
    onlineUsers: number;
}

type DatePreset = 'all' | 'today' | 'yesterday' | '7d' | '30d' | 'month' | 'custom';
type BandwidthUnit = 'KB' | 'MB' | 'GB';
type BandwidthMetric = 'total' | 'download' | 'upload';
type SortOption = 'total_desc' | 'download_desc' | 'upload_desc' | 'newest' | 'uptime_desc' | 'spend_desc';
type ChartViewMode = 'timeline' | 'hourly24' | 'liveStream';

function toDateInput(d: Date): string {
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

function getDatePresetRange(preset: DatePreset): [string, string] {
    const now = new Date();
    const today = toDateInput(now);
    switch (preset) {
        case 'today':
            return [today, today];
        case 'yesterday': {
            const y = toDateInput(new Date(Date.now() - 86400000));
            return [y, y];
        }
        case '7d':
            return [toDateInput(new Date(Date.now() - 6 * 86400000)), today];
        case '30d':
            return [toDateInput(new Date(Date.now() - 29 * 86400000)), today];
        case 'month': {
            const m = new Date(now.getFullYear(), now.getMonth(), 1);
            return [toDateInput(m), today];
        }
        default:
            return ['', ''];
    }
}

function normalizePhoneDigits(val: string): string {
    const digits = val.replace(/\D/g, '');
    if (digits.startsWith('254')) return digits.slice(3);
    if (digits.startsWith('0')) return digits.slice(1);
    return digits;
}

function unitMultiplier(unit: BandwidthUnit): number {
    if (unit === 'KB') return 1024;
    if (unit === 'MB') return 1024 * 1024;
    return 1024 * 1024 * 1024;
}

// Optional sample dataset when user explicitly toggles "Preview Sample Data"
function buildSampleTrafficData(): UnifiedTrafficRecord[] {
    const now = Date.now();
    const MB = 1024 * 1024;
    const GB = 1024 * MB;
    const templates = [
        { code: 'WF8K2M9Q', phone: '254720316175', ref: 'UAK49X82LP', pkg: '1 MONTH UNLIMITED', speed: '15 Mbps', prof: 'wifi-1m', price: 600, hrs: 720, dl: 4.82 * GB, ul: 640 * MB, upSec: 184200, online: true, status: 'online', hoursAgo: 2, ip: '192.168.88.42', mac: 'A4:83:E7:19:4C:11' },
        { code: 'WF9T4P1Z', phone: '254712849302', ref: 'UAK91M30QR', pkg: '1 WEEK UNLIMITED', speed: '12 Mbps', prof: 'wifi-1w', price: 150, hrs: 168, dl: 2.35 * GB, ul: 410 * MB, upSec: 74500, online: true, status: 'online', hoursAgo: 6, ip: '192.168.88.78', mac: 'DC:A6:32:51:8B:04' },
        { code: 'WF3N7L5X', phone: '254798114560', ref: 'UAJ72K19WT', pkg: '2 DAYS UNLIMITED', speed: '12 Mbps', prof: 'wifi-2d', price: 50, hrs: 48, dl: 1.48 * GB, ul: 225 * MB, upSec: 41200, online: true, status: 'online', hoursAgo: 12, ip: '192.168.88.105', mac: 'B8:27:EB:40:12:9F' },
        { code: 'WF5V8C2R', phone: '254701552819', ref: 'UAJ54P88ZX', pkg: '24 HOURS UNLIMITED', speed: '9 Mbps', prof: 'wifi-24h', price: 30, hrs: 24, dl: 940 * MB, ul: 145 * MB, upSec: 21400, online: false, status: 'expired', hoursAgo: 28, ip: '192.168.88.119', mac: '70:85:C2:AA:91:3E' },
        { code: 'WF2B6H4D', phone: '254745903211', ref: 'UAI18D41MN', pkg: '1 MONTH UNLIMITED', speed: '15 Mbps', prof: 'wifi-1m', price: 600, hrs: 720, dl: 3.18 * GB, ul: 512 * MB, upSec: 129000, online: false, status: 'active', hoursAgo: 52, ip: '192.168.88.64', mac: 'F4:5C:89:22:10:7B' },
        { code: 'WF7Q1W8K', phone: '254722410987', ref: 'UAI09C77VB', pkg: '12 HOURS UNLIMITED', speed: '8 Mbps', prof: 'wifi-12h', price: 20, hrs: 12, dl: 420 * MB, ul: 68 * MB, upSec: 18600, online: true, status: 'online', hoursAgo: 3, ip: '192.168.88.133', mac: '3C:22:FB:98:41:2C' },
        { code: 'WF4R9Y3M', phone: '254733890124', ref: 'UAH65B20PL', pkg: '3 HOURS UNLIMITED', speed: '7 Mbps', prof: 'wifi-3h', price: 10, hrs: 3, dl: 165 * MB, ul: 28 * MB, upSec: 7200, online: false, status: 'expired', hoursAgo: 78, ip: '192.168.88.151', mac: '98:E0:D9:11:65:8A' },
        { code: 'WF6J5G9N', phone: '254711234876', ref: 'UAH33F14KJ', pkg: '1 WEEK UNLIMITED', speed: '12 Mbps', prof: 'wifi-1w', price: 150, hrs: 168, dl: 1.92 * GB, ul: 305 * MB, upSec: 63200, online: false, status: 'expired', hoursAgo: 105, ip: '192.168.88.88', mac: '54:27:1E:77:03:D1' },
        { code: 'WF1P8S6T', phone: '254790654321', ref: 'UAG82H55RN', pkg: '24 HOURS UNLIMITED', speed: '9 Mbps', prof: 'wifi-24h', price: 30, hrs: 24, dl: 610 * MB, ul: 82 * MB, upSec: 15400, online: true, status: 'online', hoursAgo: 9, ip: '192.168.88.144', mac: '18:65:90:CD:34:E2' },
        { code: 'WF0Z3X7V', phone: '254728776543', ref: 'UAG12J90TY', pkg: '12 HOURS UNLIMITED', speed: '8 Mbps', prof: 'wifi-12h', price: 20, hrs: 12, dl: 88 * MB, ul: 14 * MB, upSec: 5400, online: false, status: 'disconnected', hoursAgo: 140, ip: '192.168.88.172', mac: 'E8:9F:80:45:19:08' },
    ];
    return templates.map((t, idx) => {
        const started = new Date(now - t.hoursAgo * 3600000);
        const expires = new Date(started.getTime() + t.hrs * 3600000);
        const hrs = Math.floor(t.upSec / 3600);
        const mins = Math.floor((t.upSec % 3600) / 60);
        const dl = Math.round(t.dl);
        const ul = Math.round(t.ul);
        return {
            recordId: `sample-${idx}`,
            sessionId: `sample-${idx}`,
            user: t.code,
            voucherCode: t.code,
            phoneNumber: t.phone,
            mpesaReference: t.ref,
            paymentMethod: 'mpesa',
            amountPaid: t.price,
            paymentStatus: 'completed',
            packageName: t.pkg,
            speedLimit: t.speed,
            mikrotikProfile: t.prof,
            durationHours: t.hrs,
            address: t.ip,
            macAddress: t.mac,
            uptime: hrs > 0 ? `${hrs}h${mins}m` : `${mins}m`,
            uptimeSeconds: t.upSec,
            idleTime: t.online ? '12s' : '-',
            server: 'hotspot1',
            bytesIn: dl,
            bytesOut: ul,
            totalBytes: dl + ul,
            packetsIn: Math.round(dl / 1180),
            packetsOut: Math.round(ul / 740),
            status: t.status,
            isOnline: t.online,
            startedAt: started.toISOString(),
            expiresAt: expires.toISOString(),
            endedAt: t.online ? '' : expires.toISOString(),
            source: 'sample_preview',
        };
    });
}

const INPUT_CLS = 'w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-800 placeholder-gray-400 outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all';

export default function TrafficPage() {
    const [apiData, setApiData] = useState<TrafficApiResponse | null>(null);
    const [loading, setLoading] = useState(true);
    const [refreshing, setRefreshing] = useState(false);
    const [disconnecting, setDisconnecting] = useState<string | null>(null);
    const [changingProfile, setChangingProfile] = useState<string | null>(null);
    const [autoRefresh, setAutoRefresh] = useState(true);
    const [samplePreview, setSamplePreview] = useState(false);
    const [liveStream, setLiveStream] = useState<LiveTelemetryPoint[]>([]);
    const [chartMode, setChartMode] = useState<ChartViewMode>('timeline');
    const [heavyThresholdBytes, setHeavyThresholdBytes] = useState<number>(100 * 1024 * 1024);
    const [inspectedRecord, setInspectedRecord] = useState<UnifiedTrafficRecord | null>(null);

    // ── Ultra Filters State ──
    const [userQuery, setUserQuery] = useState('');
    const [mpesaQuery, setMpesaQuery] = useState('');
    const [phoneQuery, setPhoneQuery] = useState('');
    const [datePreset, setDatePreset] = useState<DatePreset>('all');
    const [dateFrom, setDateFrom] = useState('');
    const [dateTo, setDateTo] = useState('');
    const [bwMetric, setBwMetric] = useState<BandwidthMetric>('total');
    const [bwMin, setBwMin] = useState('');
    const [bwMax, setBwMax] = useState('');
    const [bwUnit, setBwUnit] = useState<BandwidthUnit>('MB');
    const [statusFilter, setStatusFilter] = useState('all');
    const [packageFilter, setPackageFilter] = useState('all');
    const [heavyOnly, setHeavyOnly] = useState(false);
    const [sortBy, setSortBy] = useState<SortOption>('total_desc');
    const [showFilters, setShowFilters] = useState(true);
    const [ledgerPage, setLedgerPage] = useState(1);
    const LEDGER_PAGE_SIZE = 10;

    const [latencySamples, setLatencySamples] = useState<LatencySample[]>([]);
    const [probingLatency, setProbingLatency] = useState(false);

    const loadTraffic = useCallback(async (isInitial = false) => {
        if (!isInitial) setRefreshing(true);
        try {
            const reqStart = Date.now();
            const res = await fetch('/api/mikrotik/traffic', { cache: 'no-store' });
            const data: TrafficApiResponse = await res.json();
            const clientRttMs = Math.max(1, Date.now() - reqStart);
            setApiData(data);

            const now = new Date();
            const label = now.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', second: '2-digit' });
            setLiveStream((prev) => {
                const nextPt: LiveTelemetryPoint = {
                    timestamp: now.toISOString(),
                    label,
                    download: data.totalBytesIn || 0,
                    upload: data.totalBytesOut || 0,
                    total: (data.totalBytesIn || 0) + (data.totalBytesOut || 0),
                    onlineUsers: data.totalActiveUsers || 0,
                };
                return [...prev.slice(-23), nextPt];
            });

            if (data.latency) {
                setLatencySamples((prev) => [
                    ...prev.slice(-29),
                    {
                        timestamp: data.latency!.checkedAt || now.toISOString(),
                        label,
                        clientRttMs,
                        supabaseMs: data.latency!.supabaseMs ?? 0,
                        mikrotikMs: data.latency!.mikrotikMs ?? 0,
                        totalApiMs: data.latency!.totalApiMs ?? clientRttMs,
                        mikrotikReachable: Boolean(data.mikrotikReachable),
                    },
                ]);
            }
        } catch {
            console.error('Failed to load traffic');
            toast.error('Failed to fetch traffic metrics');
        } finally {
            setLoading(false);
            setRefreshing(false);
        }
    }, []);

    const runLatencyBurstProbe = useCallback(async () => {
        if (probingLatency) return;
        setProbingLatency(true);
        try {
            const collected: LatencySample[] = [];
            for (let i = 0; i < 5; i++) {
                const t0 = Date.now();
                const res = await fetch('/api/mikrotik/traffic?probe=1', { cache: 'no-store' });
                const payload = await res.json();
                const rtt = Math.max(1, Date.now() - t0);
                const ts = payload?.latency?.checkedAt || new Date().toISOString();
                const d = new Date(ts);
                collected.push({
                    timestamp: ts,
                    label: `${d.toLocaleTimeString('en-KE', { hour: '2-digit', minute: '2-digit', second: '2-digit' })} (#${i + 1})`,
                    clientRttMs: rtt,
                    supabaseMs: payload?.latency?.supabaseMs ?? 0,
                    mikrotikMs: payload?.latency?.mikrotikMs ?? 0,
                    totalApiMs: payload?.latency?.totalApiMs ?? rtt,
                    mikrotikReachable: Boolean(payload?.mikrotikReachable),
                });
            }
            setLatencySamples((prev) => [...prev, ...collected].slice(-30));
            toast.success('Completed 5x latency & jitter burst probe');
        } catch {
            toast.error('Latency probe failed');
        } finally {
            setProbingLatency(false);
        }
    }, [probingLatency]);

    useEffect(() => {
        loadTraffic(true);
    }, [loadTraffic]);

    useEffect(() => {
        if (!autoRefresh) return;
        const i = setInterval(() => loadTraffic(false), 10000);
        return () => clearInterval(i);
    }, [autoRefresh, loadTraffic]);

    const rawRecords = useMemo<UnifiedTrafficRecord[]>(() => {
        if (samplePreview) return buildSampleTrafficData();
        return apiData?.records || [];
    }, [samplePreview, apiData]);

    const availablePackages = useMemo(() => {
        const set = new Set<string>();
        (apiData?.packages || []).forEach((p) => { if (p.name) set.add(p.name); });
        rawRecords.forEach((r) => { if (r.packageName) set.add(r.packageName); });
        return Array.from(set).sort();
    }, [apiData, rawRecords]);

    const handleDatePreset = (p: DatePreset) => {
        setDatePreset(p);
        if (p === 'all') {
            setDateFrom('');
            setDateTo('');
        } else if (p !== 'custom') {
            const [f, t] = getDatePresetRange(p);
            setDateFrom(f);
            setDateTo(t);
        }
    };

    const applyBwPreset = (minVal: string, maxVal: string, unit: BandwidthUnit) => {
        setBwMin(minVal);
        setBwMax(maxVal);
        setBwUnit(unit);
    };

    const resetAllFilters = () => {
        setUserQuery('');
        setMpesaQuery('');
        setPhoneQuery('');
        setDatePreset('all');
        setDateFrom('');
        setDateTo('');
        setBwMetric('total');
        setBwMin('');
        setBwMax('');
        setBwUnit('MB');
        setStatusFilter('all');
        setPackageFilter('all');
        setHeavyOnly(false);
        setSortBy('total_desc');
    };

    // ── Real-Time Filtered & Sorted Records ──
    const filteredRecords = useMemo(() => {
        const uQ = userQuery.trim().toLowerCase();
        const mQ = mpesaQuery.trim().toLowerCase();
        const pQRaw = phoneQuery.trim();
        const pQNorm = normalizePhoneDigits(pQRaw);

        const mult = unitMultiplier(bwUnit);
        const minBytes = bwMin.trim() !== '' && !Number.isNaN(Number(bwMin)) ? Number(bwMin) * mult : null;
        const maxBytes = bwMax.trim() !== '' && !Number.isNaN(Number(bwMax)) ? Number(bwMax) * mult : null;

        const [effectiveFrom, effectiveTo] =
            dateFrom && dateTo && dateFrom > dateTo ? [dateTo, dateFrom] : [dateFrom, dateTo];
        const fromMs = effectiveFrom ? new Date(`${effectiveFrom}T00:00:00`).getTime() : null;
        const toMs = effectiveTo ? new Date(`${effectiveTo}T23:59:59.999`).getTime() : null;

        const filtered = rawRecords.filter((r) => {
            if (uQ) {
                const hay = `${r.user} ${r.voucherCode} ${r.address} ${r.macAddress} ${r.packageName}`.toLowerCase();
                if (!hay.includes(uQ)) return false;
            }
            if (mQ) {
                if (!(r.mpesaReference || '').toLowerCase().includes(mQ)) return false;
            }
            if (pQRaw) {
                const recPhone = r.phoneNumber || '';
                const recNorm = normalizePhoneDigits(recPhone);
                if (!recPhone.toLowerCase().includes(pQRaw.toLowerCase()) && (!pQNorm || !recNorm.includes(pQNorm))) {
                    return false;
                }
            }
            if (fromMs !== null || toMs !== null) {
                const t = r.startedAt ? new Date(r.startedAt).getTime() : 0;
                if (!t || Number.isNaN(t)) return false;
                if (fromMs !== null && t < fromMs) return false;
                if (toMs !== null && t > toMs) return false;
            }
            if (minBytes !== null || maxBytes !== null) {
                const val = bwMetric === 'download' ? r.bytesIn : bwMetric === 'upload' ? r.bytesOut : r.totalBytes;
                if (minBytes !== null && val < minBytes) return false;
                if (maxBytes !== null && val > maxBytes) return false;
            }
            if (statusFilter !== 'all') {
                if (statusFilter === 'online' && !r.isOnline) return false;
                if (statusFilter !== 'online' && r.status.toLowerCase() !== statusFilter) return false;
            }
            if (packageFilter !== 'all' && r.packageName !== packageFilter) return false;
            if (heavyOnly && r.totalBytes < heavyThresholdBytes) return false;

            return true;
        });

        filtered.sort((a, b) => {
            switch (sortBy) {
                case 'download_desc':
                    return b.bytesIn - a.bytesIn;
                case 'upload_desc':
                    return b.bytesOut - a.bytesOut;
                case 'newest':
                    return new Date(b.startedAt || 0).getTime() - new Date(a.startedAt || 0).getTime();
                case 'uptime_desc':
                    return b.uptimeSeconds - a.uptimeSeconds;
                case 'spend_desc':
                    return b.amountPaid - a.amountPaid;
                case 'total_desc':
                default:
                    return b.totalBytes - a.totalBytes;
            }
        });

        return filtered;
    }, [
        rawRecords, userQuery, mpesaQuery, phoneQuery,
        dateFrom, dateTo, bwMetric, bwMin, bwMax, bwUnit,
        statusFilter, packageFilter, heavyOnly, heavyThresholdBytes, sortBy,
    ]);

    useEffect(() => {
        setLedgerPage(1);
    }, [
        userQuery, mpesaQuery, phoneQuery,
        dateFrom, dateTo, bwMetric, bwMin, bwMax, bwUnit,
        statusFilter, packageFilter, heavyOnly, sortBy, samplePreview,
    ]);

    const pagedLedgerRecords = useMemo(
        () => filteredRecords.slice((ledgerPage - 1) * LEDGER_PAGE_SIZE, ledgerPage * LEDGER_PAGE_SIZE),
        [filteredRecords, ledgerPage]
    );

    // ── Deep Metrics & Analytical Datasets ──
    const analytics = useMemo(() => {
        const totalDownload = filteredRecords.reduce((s, r) => s + r.bytesIn, 0);
        const totalUpload = filteredRecords.reduce((s, r) => s + r.bytesOut, 0);
        const totalData = totalDownload + totalUpload;
        const onlineCount = filteredRecords.filter((r) => r.isOnline).length;
        const totalPackets = filteredRecords.reduce((s, r) => s + r.packetsIn + r.packetsOut, 0);
        const totalRevenue = filteredRecords.reduce((s, r) => s + (r.amountPaid || 0), 0);
        const avgPerUser = filteredRecords.length > 0 ? totalData / filteredRecords.length : 0;
        const heavyUsers = filteredRecords.filter((r) => r.totalBytes >= heavyThresholdBytes);
        const heavyData = heavyUsers.reduce((s, r) => s + r.totalBytes, 0);
        const heavySharePct = totalData > 0 ? Math.round((heavyData / totalData) * 100) : 0;
        const downSharePct = totalData > 0 ? Math.round((totalDownload / totalData) * 100) : 0;
        const upSharePct = totalData > 0 ? 100 - downSharePct : 0;
        const peakUser = filteredRecords.reduce<UnifiedTrafficRecord | null>(
            (best, r) => (!best || r.totalBytes > best.totalBytes ? r : best),
            null
        );
        const uniquePhones = new Set(filteredRecords.map((r) => r.phoneNumber).filter(Boolean)).size;
        const costPerGb = totalData > 0 && totalRevenue > 0
            ? totalRevenue / (totalData / (1024 * 1024 * 1024))
            : 0;

        // 1. Timeline Buckets (hourly if span <= 48h, daily otherwise)
        const timestamps = filteredRecords
            .map((r) => new Date(r.startedAt).getTime())
            .filter((t) => !Number.isNaN(t) && t > 0);
        const minTs = timestamps.length ? Math.min(...timestamps) : 0;
        const maxTs = timestamps.length ? Math.max(...timestamps) : 0;
        const useHourly = maxTs - minTs <= 48 * 3600000;

        const bucketMap = new Map<string, { sortKey: number; label: string; fullLabel: string; download: number; upload: number; total: number; sessions: number; revenue: number }>();
        filteredRecords.forEach((r) => {
            const d = new Date(r.startedAt);
            if (Number.isNaN(d.getTime())) return;
            const key = useHourly
                ? `${d.getFullYear()}-${d.getMonth()}-${d.getDate()}-${d.getHours()}`
                : `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
            const label = useHourly
                ? `${String(d.getHours()).padStart(2, '0')}:00`
                : d.toLocaleDateString('en-KE', { day: '2-digit', month: 'short' });
            const fullLabel = useHourly
                ? d.toLocaleString('en-KE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })
                : d.toLocaleDateString('en-KE', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric' });
            const existing = bucketMap.get(key) || {
                sortKey: d.getTime(),
                label,
                fullLabel,
                download: 0,
                upload: 0,
                total: 0,
                sessions: 0,
                revenue: 0,
            };
            existing.download += r.bytesIn;
            existing.upload += r.bytesOut;
            existing.total += r.totalBytes;
            existing.sessions += 1;
            existing.revenue += r.amountPaid || 0;
            bucketMap.set(key, existing);
        });

        const timelinePoints: TrafficPoint[] = Array.from(bucketMap.values())
            .sort((a, b) => a.sortKey - b.sortKey)
            .map(({ label, fullLabel, download, upload, total, sessions, revenue }) => ({
                label,
                fullLabel,
                download,
                upload,
                total,
                sessions,
                revenue,
            }));

        // 2. 24h Hourly Peak Profile
        const hourly24Points: TrafficPoint[] = Array.from({ length: 24 }, (_, hr) => ({
            label: `${String(hr).padStart(2, '0')}h`,
            fullLabel: `${String(hr).padStart(2, '0')}:00 – ${String(hr).padStart(2, '0')}:59`,
            download: 0,
            upload: 0,
            total: 0,
            sessions: 0,
            revenue: 0,
        }));
        filteredRecords.forEach((r) => {
            const d = new Date(r.startedAt);
            if (Number.isNaN(d.getTime())) return;
            const hr = d.getHours();
            hourly24Points[hr].download += r.bytesIn;
            hourly24Points[hr].upload += r.bytesOut;
            hourly24Points[hr].total += r.totalBytes;
            hourly24Points[hr].sessions += 1;
            hourly24Points[hr].revenue += r.amountPaid || 0;
        });

        // 3. Period-over-Period Comparison (Split chronological records into prior half vs current half)
        const midTs = timestamps.length >= 2 ? (minTs + maxTs) / 2 : minTs;
        const priorHalf = filteredRecords.filter((r) => new Date(r.startedAt).getTime() < midTs);
        const currentHalf = filteredRecords.filter((r) => new Date(r.startedAt).getTime() >= midTs);
        const previousTotal = priorHalf.reduce((s, r) => s + r.totalBytes, 0);
        const currentTotal = currentHalf.reduce((s, r) => s + r.totalBytes, 0);

        const sliceCount = Math.max(4, Math.min(8, Math.max(priorHalf.length, currentHalf.length, 4)));
        const compPoints: ComparisonPoint[] = Array.from({ length: sliceCount }, (_, i) => ({
            indexLabel: `T${i + 1}`,
            currentTotal: 0,
            previousTotal: 0,
            currentDown: 0,
            previousDown: 0,
            currentSessions: 0,
            previousSessions: 0,
        }));
        if (priorHalf.length > 0) {
            const span = Math.max(1, midTs - minTs);
            priorHalf.forEach((r) => {
                const pos = Math.min(sliceCount - 1, Math.floor(((new Date(r.startedAt).getTime() - minTs) / span) * sliceCount));
                compPoints[pos].previousTotal += r.totalBytes;
                compPoints[pos].previousDown += r.bytesIn;
                compPoints[pos].previousSessions = (compPoints[pos].previousSessions || 0) + 1;
            });
        }
        if (currentHalf.length > 0) {
            const span = Math.max(1, maxTs - midTs);
            currentHalf.forEach((r) => {
                const pos = Math.min(sliceCount - 1, Math.floor(((new Date(r.startedAt).getTime() - midTs) / span) * sliceCount));
                compPoints[pos].currentTotal += r.totalBytes;
                compPoints[pos].currentDown += r.bytesIn;
                compPoints[pos].currentSessions = (compPoints[pos].currentSessions || 0) + 1;
            });
        }

        // 4. Package Comparison
        const pkgMap = new Map<string, PackageComparisonItem>();
        filteredRecords.forEach((r) => {
            const name = r.packageName || 'Other';
            const existing = pkgMap.get(name) || {
                packageName: name,
                speedLimit: r.speedLimit || '',
                usersCount: 0,
                onlineCount: 0,
                download: 0,
                upload: 0,
                total: 0,
                revenue: 0,
                avgPerUser: 0,
            };
            existing.usersCount += 1;
            if (r.isOnline) existing.onlineCount += 1;
            existing.download += r.bytesIn;
            existing.upload += r.bytesOut;
            existing.total += r.totalBytes;
            existing.revenue += r.amountPaid || 0;
            pkgMap.set(name, existing);
        });
        const packageComparison = Array.from(pkgMap.values())
            .map((p) => ({ ...p, avgPerUser: p.usersCount > 0 ? p.total / p.usersCount : 0 }))
            .sort((a, b) => b.total - a.total);

        // 5. Heavy Users Ranked List
        const heavyRanked: HeavyUserItem[] = [...filteredRecords]
            .sort((a, b) => b.totalBytes - a.totalBytes)
            .map((r) => {
                const hrs = Math.max(0.1, r.uptimeSeconds / 3600);
                return {
                    recordId: r.recordId,
                    user: r.user,
                    phoneNumber: r.phoneNumber,
                    mpesaReference: r.mpesaReference,
                    packageName: r.packageName,
                    speedLimit: r.speedLimit,
                    address: r.address,
                    macAddress: r.macAddress,
                    bytesIn: r.bytesIn,
                    bytesOut: r.bytesOut,
                    totalBytes: r.totalBytes,
                    uptimeSeconds: r.uptimeSeconds,
                    uptime: r.uptime,
                    isOnline: r.isOnline,
                    status: r.status,
                    amountPaid: r.amountPaid,
                    sharePct: totalData > 0 ? Math.round((r.totalBytes / totalData) * 100) : 0,
                    burnRateBytesPerHour: r.totalBytes / hrs,
                };
            });

        const sortedTotalsDesc = heavyRanked.map((h) => h.totalBytes);

        // 6. 7x24 Hourly Intensity Heatmap Matrix (Mon -> Sun)
        const dayOrder = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
        const jsDayToName = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
        const heatMapByDay = new Map<string, HourlyHeatmapDay>();
        dayOrder.forEach((day) => {
            heatMapByDay.set(day, {
                day,
                hours: Array.from({ length: 24 }, () => ({ total: 0, download: 0, upload: 0, sessions: 0 })),
            });
        });
        filteredRecords.forEach((r) => {
            const d = new Date(r.startedAt);
            if (Number.isNaN(d.getTime())) return;
            const dayName = jsDayToName[d.getDay()];
            const hr = d.getHours();
            const row = heatMapByDay.get(dayName);
            if (!row) return;
            row.hours[hr].total += r.totalBytes;
            row.hours[hr].download += r.bytesIn;
            row.hours[hr].upload += r.bytesOut;
            row.hours[hr].sessions += 1;
        });
        const heatmapDays: HourlyHeatmapDay[] = dayOrder.map((d) => heatMapByDay.get(d)!);

        // 7. Purchased Package Summary Grid + Per-Purchase Progress Grid
        const pkgLookup = new Map<string, PackageItem>();
        (apiData?.packages || []).forEach((p) => {
            if (p.name) pkgLookup.set(p.name.toUpperCase(), p);
        });

        type PkgGridAcc = {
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
            uptimeSum: number;
            usedPctSum: number;
            peakUser: string;
            peakUserBytes: number;
        };
        const pkgGridMap = new Map<string, PkgGridAcc>();
        const purchasedPackageSessions: PurchasedPackageSessionRow[] = [];

        filteredRecords.forEach((r) => {
            const name = r.packageName || 'Other';
            const catalogPkg = pkgLookup.get(name.toUpperCase());
            const durationHours = r.durationHours || catalogPkg?.duration_hours || 0;
            const speedLimit = r.speedLimit || catalogPkg?.speed_limit || '';
            const price = r.amountPaid || catalogPkg?.price || 0;

            const totalValiditySec = durationHours > 0 ? durationHours * 3600 : 0;
            let timeUsedPct = 0;
            if (totalValiditySec > 0 && r.uptimeSeconds > 0) {
                timeUsedPct = Math.min(100, Math.round((r.uptimeSeconds / totalValiditySec) * 100));
            } else if (r.startedAt && r.expiresAt) {
                const sMs = new Date(r.startedAt).getTime();
                const eMs = new Date(r.expiresAt).getTime();
                if (!Number.isNaN(sMs) && !Number.isNaN(eMs) && eMs > sMs) {
                    const elapsed = Math.max(0, Math.min(eMs, Date.now()) - sMs);
                    timeUsedPct = Math.min(100, Math.round((elapsed / (eMs - sMs)) * 100));
                }
            } else if (r.status === 'expired' || r.status === 'disconnected') {
                timeUsedPct = 100;
            }

            purchasedPackageSessions.push({
                recordId: r.recordId,
                user: r.user,
                phoneNumber: r.phoneNumber,
                mpesaReference: r.mpesaReference,
                packageName: name,
                speedLimit,
                durationHours,
                amountPaid: price,
                bytesIn: r.bytesIn,
                bytesOut: r.bytesOut,
                totalBytes: r.totalBytes,
                uptime: r.uptime,
                uptimeSeconds: r.uptimeSeconds,
                timeUsedPct,
                isOnline: r.isOnline,
                status: r.status,
                startedAt: r.startedAt,
                expiresAt: r.expiresAt,
            });

            const acc = pkgGridMap.get(name) || {
                packageName: name,
                speedLimit,
                durationHours,
                price: catalogPkg?.price || price,
                purchasesCount: 0,
                onlineCount: 0,
                activeCount: 0,
                expiredCount: 0,
                download: 0,
                upload: 0,
                total: 0,
                revenue: 0,
                uptimeSum: 0,
                usedPctSum: 0,
                peakUser: '',
                peakUserBytes: -1,
            };
            acc.purchasesCount += 1;
            if (r.isOnline) acc.onlineCount += 1;
            else if (r.status === 'active') acc.activeCount += 1;
            else acc.expiredCount += 1;

            acc.download += r.bytesIn;
            acc.upload += r.bytesOut;
            acc.total += r.totalBytes;
            acc.revenue += price;
            acc.uptimeSum += r.uptimeSeconds;
            acc.usedPctSum += timeUsedPct;
            if (r.totalBytes > acc.peakUserBytes) {
                acc.peakUserBytes = r.totalBytes;
                acc.peakUser = r.user;
            }
            pkgGridMap.set(name, acc);
        });

        const purchasedPackageSummary: PurchasedPackageSummaryRow[] = Array.from(pkgGridMap.values())
            .map((a) => ({
                packageName: a.packageName,
                speedLimit: a.speedLimit,
                durationHours: a.durationHours,
                price: a.price,
                purchasesCount: a.purchasesCount,
                onlineCount: a.onlineCount,
                activeCount: a.activeCount,
                expiredCount: a.expiredCount,
                download: a.download,
                upload: a.upload,
                total: a.total,
                revenue: a.revenue,
                avgBytesPerPurchase: a.purchasesCount > 0 ? a.total / a.purchasesCount : 0,
                avgUptimeSeconds: a.purchasesCount > 0 ? a.uptimeSum / a.purchasesCount : 0,
                avgDurationUsedPct: a.purchasesCount > 0 ? Math.round(a.usedPctSum / a.purchasesCount) : 0,
                peakUser: a.peakUser,
                peakUserBytes: Math.max(0, a.peakUserBytes),
                mbPerShilling: a.revenue > 0 ? (a.total / (1024 * 1024)) / a.revenue : 0,
            }))
            .sort((a, b) => b.total - a.total);

        return {
            totalDownload,
            totalUpload,
            totalData,
            onlineCount,
            totalPackets,
            totalRevenue,
            avgPerUser,
            heavyUsersCount: heavyUsers.length,
            heavySharePct,
            downSharePct,
            upSharePct,
            peakUser,
            uniquePhones,
            costPerGb,
            timelinePoints,
            hourly24Points,
            compPoints,
            previousTotal,
            currentTotal,
            previousSessions: priorHalf.length,
            currentSessions: currentHalf.length,
            packageComparison,
            heavyRanked,
            sortedTotalsDesc,
            heatmapDays,
            purchasedPackageSummary,
            purchasedPackageSessions,
        };
    }, [filteredRecords, heavyThresholdBytes, apiData]);

    const activeChartPoints = useMemo<TrafficPoint[]>(() => {
        if (chartMode === 'hourly24') return analytics.hourly24Points;
        if (chartMode === 'liveStream') {
            return liveStream.map((pt) => ({
                label: pt.label,
                fullLabel: `${new Date(pt.timestamp).toLocaleTimeString('en-KE')} · ${pt.onlineUsers} online`,
                download: pt.download,
                upload: pt.upload,
                total: pt.total,
                sessions: pt.onlineUsers,
                revenue: 0,
            }));
        }
        return analytics.timelinePoints;
    }, [chartMode, analytics.hourly24Points, analytics.timelinePoints, liveStream]);

    // ── Active Filter Badges ──
    const activeFilterChips = useMemo(() => {
        const chips: { label: string; onClear: () => void }[] = [];
        if (userQuery.trim()) chips.push({ label: `User: ${userQuery}`, onClear: () => setUserQuery('') });
        if (mpesaQuery.trim()) chips.push({ label: `M-Pesa Ref: ${mpesaQuery}`, onClear: () => setMpesaQuery('') });
        if (phoneQuery.trim()) chips.push({ label: `Phone: ${phoneQuery}`, onClear: () => setPhoneQuery('') });
        if (dateFrom || dateTo) {
            chips.push({
                label: `Date: ${dateFrom || 'Start'} → ${dateTo || 'Now'}`,
                onClear: () => { setDatePreset('all'); setDateFrom(''); setDateTo(''); },
            });
        }
        if (bwMin !== '' || bwMax !== '') {
            chips.push({
                label: `${bwMetric.toUpperCase()} Size: ${bwMin || '0'} – ${bwMax || '∞'} ${bwUnit}`,
                onClear: () => { setBwMin(''); setBwMax(''); },
            });
        }
        if (statusFilter !== 'all') chips.push({ label: `Status: ${statusFilter}`, onClear: () => setStatusFilter('all') });
        if (packageFilter !== 'all') chips.push({ label: `Package: ${packageFilter}`, onClear: () => setPackageFilter('all') });
        if (heavyOnly) chips.push({ label: `Heavy ≥ ${formatBytes(heavyThresholdBytes)}`, onClear: () => setHeavyOnly(false) });
        return chips;
    }, [userQuery, mpesaQuery, phoneQuery, dateFrom, dateTo, bwMetric, bwMin, bwMax, bwUnit, statusFilter, packageFilter, heavyOnly, heavyThresholdBytes]);

    // ── Actions ──
    const handleDisconnect = async (rec: UnifiedTrafficRecord) => {
        if (!confirm(`Disconnect "${rec.user}" from MikroTik?`)) return;
        setDisconnecting(rec.sessionId);
        try {
            const res = await fetch('/api/mikrotik/remove-user', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: rec.user }),
            });
            const data = await res.json();
            if (data.success !== false) {
                toast.success(`Disconnected ${rec.user}`);
                loadTraffic(false);
            } else {
                toast.error(data.message || 'Failed');
            }
        } catch {
            toast.error('Connection error');
        } finally {
            setDisconnecting(null);
        }
    };

    const handleChangeProfile = async (rec: UnifiedTrafficRecord, profile: string) => {
        setChangingProfile(rec.sessionId);
        try {
            const res = await fetch('/api/mikrotik/set-profile', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: rec.user, profile }),
            });
            const data = await res.json();
            if (data.success) toast.success(`Speed changed to ${profile} for ${rec.user}`);
            else toast.error(data.message || 'Failed');
        } catch {
            toast.error('Connection error');
        } finally {
            setChangingProfile(null);
        }
    };

    const handleExpireSessions = async () => {
        try {
            const res = await fetch('/api/cron/expire-sessions');
            const data = await res.json();
            if (data.expiredSessions > 0) toast.success(`Expired ${data.expiredSessions} sessions`);
            else toast.success('No expired sessions');
            loadTraffic(false);
        } catch {
            toast.error('Failed');
        }
    };

    const handleExportCSV = () => {
        if (!filteredRecords.length) {
            toast.error('No filtered traffic records to export');
            return;
        }
        const headers = [
            'User', 'Voucher', 'Phone Number', 'M-Pesa Reference', 'Package',
            'Speed Limit', 'Amount KSh', 'Status', 'Online', 'IP Address', 'MAC Address',
            'Started At', 'Uptime', 'Download Bytes', 'Download Formatted',
            'Upload Bytes', 'Upload Formatted', 'Total Bytes', 'Total Formatted',
            'Packets In', 'Packets Out',
        ];
        const rows = filteredRecords.map((r) => [
            r.user, r.voucherCode, r.phoneNumber, r.mpesaReference, r.packageName,
            r.speedLimit, String(r.amountPaid), r.status, r.isOnline ? 'YES' : 'NO',
            r.address, r.macAddress, r.startedAt, r.uptime,
            String(r.bytesIn), formatBytes(r.bytesIn),
            String(r.bytesOut), formatBytes(r.bytesOut),
            String(r.totalBytes), formatBytes(r.totalBytes),
            String(r.packetsIn), String(r.packetsOut),
        ]);
        const csv = [headers, ...rows].map((row) => row.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `alphabn-traffic-analytics-${toDateInput(new Date())}.csv`;
        a.click();
        URL.revokeObjectURL(url);
        toast.success(`Exported ${filteredRecords.length} traffic records`);
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="text-center">
                    <div className="w-8 h-8 border-2 border-emerald-200 border-t-emerald-600 rounded-full animate-spin mx-auto mb-3" />
                    <p className="text-sm text-gray-500">Loading deep traffic telemetry &amp; billing links...</p>
                </div>
            </div>
        );
    }

    const totalShareBase = Math.max(analytics.totalData, 1);

    return (
        <div className="max-w-[1600px] mx-auto space-y-6">
            {/* ═══ HEADER ═══ */}
            <div className="flex items-center justify-between flex-wrap gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-12 h-12 bg-gradient-to-br from-orange-500 to-red-600 rounded-2xl flex items-center justify-center shadow-md shadow-orange-500/20">
                        <FiActivity className="text-white" size={22} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Traffic Intelligence &amp; Deep Analytics</h1>
                        <p className="text-sm text-gray-500 flex items-center gap-2 flex-wrap">
                            <span>
                                {samplePreview
                                    ? 'Sample Preview Active'
                                    : apiData?.mikrotikReachable
                                        ? `Live MikroTik Connected · ${apiData.totalActiveUsers} online`
                                        : 'Supabase Historical & Billing Telemetry (MikroTik offline)'}
                            </span>
                            <span className="text-gray-300">•</span>
                            <span>{filteredRecords.length} of {rawRecords.length} records shown</span>
                            {apiData?.checkedAt && (
                                <>
                                    <span className="text-gray-300">•</span>
                                    <span className="inline-flex items-center gap-1 text-xs text-gray-400">
                                        <FiClock size={11} /> {new Date(apiData.checkedAt).toLocaleTimeString('en-KE')}
                                    </span>
                                </>
                            )}
                        </p>
                    </div>
                </div>

                <div className="flex items-center gap-2 flex-wrap">
                    <button
                        type="button"
                        onClick={() => setSamplePreview(!samplePreview)}
                        className={`flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium border transition-all ${
                            samplePreview
                                ? 'bg-amber-50 text-amber-800 border-amber-300'
                                : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-50 shadow-sm'
                        }`}
                    >
                        <FiDatabase size={13} /> {samplePreview ? 'Exit Sample Preview' : 'Preview Sample Data'}
                    </button>
                    <label className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm text-gray-600 cursor-pointer shadow-sm">
                        <input
                            type="checkbox"
                            checked={autoRefresh}
                            onChange={(e) => setAutoRefresh(e.target.checked)}
                            className="rounded"
                        />
                        Auto (10s)
                    </label>
                    <button
                        type="button"
                        onClick={() => setShowFilters(!showFilters)}
                        className={`flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-sm font-medium border transition-all ${
                            showFilters ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-gray-600 border-gray-200 shadow-sm'
                        }`}
                    >
                        <FiSliders size={14} /> Filters {activeFilterChips.length > 0 ? `(${activeFilterChips.length})` : ''}
                    </button>
                    <button
                        type="button"
                        onClick={handleExportCSV}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-emerald-50 text-emerald-700 rounded-xl text-sm hover:bg-emerald-100 border border-emerald-200 font-medium"
                    >
                        <FiDownload size={14} /> Export CSV
                    </button>
                    <button
                        type="button"
                        onClick={handleExpireSessions}
                        className="flex items-center gap-1.5 px-3.5 py-2 bg-red-50 text-red-600 rounded-xl text-sm hover:bg-red-100 border border-red-200 font-medium"
                    >
                        <FiAlertCircle size={14} /> Expire Now
                    </button>
                    <button
                        type="button"
                        onClick={() => loadTraffic(false)}
                        className="flex items-center gap-1.5 px-4 py-2 bg-white border border-gray-200 text-gray-700 rounded-xl text-sm hover:bg-gray-50 shadow-sm font-medium"
                    >
                        <FiRefreshCw size={14} className={refreshing ? 'animate-spin' : ''} /> Refresh
                    </button>
                </div>
            </div>

            {/* ═══ STATUS BANNERS ═══ */}
            {samplePreview && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3">
                        <FiDatabase className="text-amber-600 flex-shrink-0" size={18} />
                        <div>
                            <p className="text-amber-900 text-sm font-semibold">Sample Preview Mode Enabled (Demo Telemetry)</p>
                            <p className="text-amber-700 text-xs">Showing simulated Kenyan M-Pesa &amp; MikroTik usage records so you can explore charts and filters. Click &ldquo;Exit Sample Preview&rdquo; to view live data.</p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={() => setSamplePreview(false)}
                        className="px-3 py-1.5 bg-white border border-amber-300 text-amber-800 rounded-xl text-xs font-semibold hover:bg-amber-100"
                    >
                        Switch to Live Data
                    </button>
                </div>
            )}

            {!samplePreview && apiData && !apiData.mikrotikReachable && (
                <div className="p-4 bg-amber-50 border border-amber-200 rounded-2xl flex items-center justify-between gap-3 flex-wrap">
                    <div className="flex items-center gap-3">
                        <FiAlertCircle className="text-amber-600 flex-shrink-0" size={19} />
                        <div>
                            <p className="text-amber-900 text-sm font-semibold">MikroTik Live Router Not Reachable — Showing Supabase Traffic &amp; Billing Data</p>
                            <p className="text-amber-700 text-xs">
                                Router at local IP is unreachable from this host, so live active bytes cannot be polled right now. Historical sessions, vouchers, M-Pesa references, and phone records from Supabase remain fully searchable below.
                            </p>
                        </div>
                    </div>
                </div>
            )}

            {/* ═══ ULTRA FILTER COMMAND CENTER ═══ */}
            {showFilters && (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-5 space-y-4">
                    <div className="flex items-center justify-between flex-wrap gap-2">
                        <div className="flex items-center gap-2">
                            <FiFilter className="text-emerald-600" size={16} />
                            <h2 className="text-sm font-semibold text-gray-900">Ultra Traffic &amp; Billing Filters</h2>
                            <span className="text-xs text-gray-400">Combine User, M-Pesa Ref, Phone, Date Range &amp; Bandwidth Size</span>
                        </div>
                        <div className="flex items-center gap-2">
                            {activeFilterChips.length > 0 && (
                                <button
                                    type="button"
                                    onClick={resetAllFilters}
                                    className="px-3 py-1.5 rounded-lg bg-red-50 text-red-600 text-xs font-semibold hover:bg-red-100 border border-red-100"
                                >
                                    Reset All Filters
                                </button>
                            )}
                        </div>
                    </div>

                    {/* Row 1: Identity & Billing Search Filters */}
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-3">
                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1">User / Voucher / IP / MAC</label>
                            <div className="relative">
                                <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                                <input
                                    type="text"
                                    value={userQuery}
                                    onChange={(e) => setUserQuery(e.target.value)}
                                    placeholder="e.g. WF8K2M, 192.168..."
                                    className={`${INPUT_CLS} pl-9`}
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1">M-Pesa Reference Number</label>
                            <div className="relative">
                                <FiHash className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                                <input
                                    type="text"
                                    value={mpesaQuery}
                                    onChange={(e) => setMpesaQuery(e.target.value)}
                                    placeholder="e.g. UAK49X82LP..."
                                    className={`${INPUT_CLS} pl-9 font-mono`}
                                />
                            </div>
                        </div>

                        <div>
                            <label className="block text-xs font-semibold text-gray-600 mb-1">Phone Number</label>
                            <div className="relative">
                                <FiPhone className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={14} />
                                <input
                                    type="text"
                                    value={phoneQuery}
                                    onChange={(e) => setPhoneQuery(e.target.value)}
                                    placeholder="0720... or 2547..."
                                    className={`${INPUT_CLS} pl-9 font-mono`}
                                />
                            </div>
                        </div>

                        <div className="grid grid-cols-2 gap-2">
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Status</label>
                                <select
                                    value={statusFilter}
                                    onChange={(e) => setStatusFilter(e.target.value)}
                                    className={INPUT_CLS}
                                >
                                    <option value="all">All Status</option>
                                    <option value="online">Live Online</option>
                                    <option value="active">Active</option>
                                    <option value="expired">Expired</option>
                                    <option value="disconnected">Disconnected</option>
                                    <option value="revoked">Revoked</option>
                                </select>
                            </div>
                            <div>
                                <label className="block text-xs font-semibold text-gray-600 mb-1">Package</label>
                                <select
                                    value={packageFilter}
                                    onChange={(e) => setPackageFilter(e.target.value)}
                                    className={INPUT_CLS}
                                >
                                    <option value="all">All Packages</option>
                                    {availablePackages.map((pkg) => (
                                        <option key={pkg} value={pkg}>{pkg}</option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    </div>

                    {/* Row 2: Ultra Date Range + Bandwidth Size From-To Filters */}
                    <div className="grid grid-cols-1 xl:grid-cols-12 gap-4 pt-2 border-t border-gray-100">
                        {/* Date From / Date To */}
                        <div className="xl:col-span-6 p-3.5 rounded-xl bg-gray-50/70 border border-gray-200/80 space-y-2.5">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                                <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                                    <FiCalendar className="text-emerald-600" size={13} /> Date Range Filter (From → To)
                                </span>
                                <div className="flex items-center gap-1 flex-wrap">
                                    {([
                                        ['all', 'All Time'],
                                        ['today', 'Today'],
                                        ['yesterday', 'Yesterday'],
                                        ['7d', '7D'],
                                        ['30d', '30D'],
                                        ['month', 'This Month'],
                                    ] as [DatePreset, string][]).map(([key, label]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            onClick={() => handleDatePreset(key)}
                                            className={`px-2 py-0.5 rounded-md text-[11px] font-medium border transition-all ${
                                                datePreset === key
                                                    ? 'bg-emerald-600 text-white border-emerald-600'
                                                    : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                                            }`}
                                        >
                                            {label}
                                        </button>
                                    ))}
                                </div>
                            </div>
                            <div className="grid grid-cols-2 gap-2.5">
                                <div>
                                    <label className="block text-[11px] text-gray-500 mb-1">Date From</label>
                                    <input
                                        type="date"
                                        value={dateFrom}
                                        onChange={(e) => { setDatePreset('custom'); setDateFrom(e.target.value); }}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-800 outline-none focus:border-emerald-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] text-gray-500 mb-1">Date To</label>
                                    <input
                                        type="date"
                                        value={dateTo}
                                        onChange={(e) => { setDatePreset('custom'); setDateTo(e.target.value); }}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-800 outline-none focus:border-emerald-500"
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Bandwidth Size From / To */}
                        <div className="xl:col-span-6 p-3.5 rounded-xl bg-gray-50/70 border border-gray-200/80 space-y-2.5">
                            <div className="flex items-center justify-between flex-wrap gap-2">
                                <span className="text-xs font-semibold text-gray-700 flex items-center gap-1.5">
                                    <FiBarChart2 className="text-cyan-600" size={13} /> Bandwidth Size Filter (From → To)
                                </span>
                                <div className="flex items-center gap-1 flex-wrap">
                                    <button
                                        type="button"
                                        onClick={() => applyBwPreset('', '', 'MB')}
                                        className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${
                                            bwMin === '' && bwMax === '' ? 'bg-cyan-600 text-white border-cyan-600' : 'bg-white text-gray-600 border-gray-200 hover:bg-gray-100'
                                        }`}
                                    >
                                        Any
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyBwPreset('0', '50', 'MB')}
                                        className="px-2 py-0.5 rounded-md text-[11px] font-medium border bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
                                    >
                                        0–50 MB
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyBwPreset('50', '500', 'MB')}
                                        className="px-2 py-0.5 rounded-md text-[11px] font-medium border bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
                                    >
                                        50–500 MB
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyBwPreset('500', '2048', 'MB')}
                                        className="px-2 py-0.5 rounded-md text-[11px] font-medium border bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
                                    >
                                        500 MB–2 GB
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyBwPreset('1', '', 'GB')}
                                        className="px-2 py-0.5 rounded-md text-[11px] font-medium border bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
                                    >
                                        &gt; 1 GB
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => applyBwPreset('3', '', 'GB')}
                                        className="px-2 py-0.5 rounded-md text-[11px] font-medium border bg-white text-gray-600 border-gray-200 hover:bg-gray-100"
                                    >
                                        &gt; 3 GB
                                    </button>
                                </div>
                            </div>

                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                                <div>
                                    <label className="block text-[11px] text-gray-500 mb-1">Metric</label>
                                    <select
                                        value={bwMetric}
                                        onChange={(e) => setBwMetric(e.target.value as BandwidthMetric)}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-2.5 py-2 text-sm text-gray-800 outline-none focus:border-cyan-500"
                                    >
                                        <option value="total">Total Data</option>
                                        <option value="download">Download ↓</option>
                                        <option value="upload">Upload ↑</option>
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-[11px] text-gray-500 mb-1">Size From</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={bwMin}
                                        onChange={(e) => setBwMin(e.target.value)}
                                        placeholder="Min"
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-800 outline-none focus:border-cyan-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] text-gray-500 mb-1">Size To</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="any"
                                        value={bwMax}
                                        onChange={(e) => setBwMax(e.target.value)}
                                        placeholder="Max"
                                        className="w-full bg-white border border-gray-200 rounded-xl px-3 py-2 text-sm text-gray-800 outline-none focus:border-cyan-500"
                                    />
                                </div>
                                <div>
                                    <label className="block text-[11px] text-gray-500 mb-1">Unit</label>
                                    <select
                                        value={bwUnit}
                                        onChange={(e) => setBwUnit(e.target.value as BandwidthUnit)}
                                        className="w-full bg-white border border-gray-200 rounded-xl px-2.5 py-2 text-sm text-gray-800 outline-none focus:border-cyan-500"
                                    >
                                        <option value="KB">KB</option>
                                        <option value="MB">MB</option>
                                        <option value="GB">GB</option>
                                    </select>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* Row 3: Heavy Toggle, Sort & Active Filter Chips */}
                    <div className="flex items-center justify-between flex-wrap gap-3 pt-2 border-t border-gray-100">
                        <div className="flex items-center gap-2 flex-wrap">
                            <button
                                type="button"
                                onClick={() => setHeavyOnly(!heavyOnly)}
                                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold border transition-all ${
                                    heavyOnly
                                        ? 'bg-orange-50 text-orange-700 border-orange-300'
                                        : 'bg-gray-50 text-gray-600 border-gray-200 hover:bg-gray-100'
                                }`}
                            >
                                <FiZap size={12} /> Heavy Consumers Only (≥ {formatBytes(heavyThresholdBytes)})
                            </button>

                            {activeFilterChips.map((chip) => (
                                <span
                                    key={chip.label}
                                    className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-800 border border-emerald-200 text-xs font-medium"
                                >
                                    {chip.label}
                                    <button type="button" onClick={chip.onClear} className="hover:text-red-600">
                                        <FiX size={12} />
                                    </button>
                                </span>
                            ))}
                        </div>

                        <div className="flex items-center gap-2">
                            <span className="text-xs text-gray-500 font-medium">Sort by:</span>
                            <select
                                value={sortBy}
                                onChange={(e) => setSortBy(e.target.value as SortOption)}
                                className="bg-gray-50 border border-gray-200 rounded-xl px-3 py-1.5 text-xs font-medium text-gray-700 outline-none focus:border-emerald-500"
                            >
                                <option value="total_desc">Highest Total Consumed</option>
                                <option value="download_desc">Highest Download</option>
                                <option value="upload_desc">Highest Upload</option>
                                <option value="newest">Newest Session</option>
                                <option value="uptime_desc">Longest Uptime</option>
                                <option value="spend_desc">Highest Spend (KSh)</option>
                            </select>
                        </div>
                    </div>
                </div>
            )}

            {/* ═══ 8 DEEP TELEMETRY KPI METRICS ═══ */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                <div className="bg-white rounded-2xl border border-emerald-100 p-5 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
                            <FiActivity className="text-emerald-600" size={20} />
                        </div>
                        <span className="text-xs font-semibold text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded-full">
                            ↓{analytics.downSharePct}% / ↑{analytics.upSharePct}%
                        </span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{formatBytes(analytics.totalData)}</p>
                    <p className="text-xs text-gray-500 mt-1">Total Data Consumed (Filtered)</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Avg {formatBytes(analytics.avgPerUser)} / session</p>
                </div>

                <div className="bg-white rounded-2xl border border-cyan-100 p-5 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-cyan-50 rounded-xl flex items-center justify-center">
                            <FiDownload className="text-cyan-600" size={20} />
                        </div>
                        <span className="text-xs font-semibold text-cyan-700 bg-cyan-50 px-2 py-0.5 rounded-full">
                            {analytics.downSharePct}% of total
                        </span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{formatBytes(analytics.totalDownload)}</p>
                    <p className="text-xs text-gray-500 mt-1">Total Download Traffic</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Live router: {formatBytes(apiData?.totalBytesIn || 0)}</p>
                </div>

                <div className="bg-white rounded-2xl border border-violet-100 p-5 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-violet-50 rounded-xl flex items-center justify-center">
                            <FiUpload className="text-violet-600" size={20} />
                        </div>
                        <span className="text-xs font-semibold text-violet-700 bg-violet-50 px-2 py-0.5 rounded-full">
                            {analytics.upSharePct}% of total
                        </span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{formatBytes(analytics.totalUpload)}</p>
                    <p className="text-xs text-gray-500 mt-1">Total Upload Traffic</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Packets: {analytics.totalPackets.toLocaleString()}</p>
                </div>

                <div className="bg-white rounded-2xl border border-blue-100 p-5 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
                            <FiUsers className="text-blue-600" size={20} />
                        </div>
                        <span className="text-xs font-semibold text-blue-700 bg-blue-50 px-2 py-0.5 rounded-full">
                            {analytics.onlineCount} online
                        </span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{filteredRecords.length}</p>
                    <p className="text-xs text-gray-500 mt-1">Filtered Sessions / Users</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">{analytics.uniquePhones} unique phone numbers</p>
                </div>

                <div className="bg-white rounded-2xl border border-orange-100 p-5 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-orange-50 rounded-xl flex items-center justify-center">
                            <FiZap className="text-orange-600" size={20} />
                        </div>
                        <span className="text-xs font-semibold text-orange-700 bg-orange-50 px-2 py-0.5 rounded-full">
                            {analytics.heavySharePct}% bandwidth
                        </span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{analytics.heavyUsersCount}</p>
                    <p className="text-xs text-gray-500 mt-1">Heavy Traffic Users</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Threshold: ≥ {formatBytes(heavyThresholdBytes)}</p>
                </div>

                <div className="bg-white rounded-2xl border border-rose-100 p-5 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-rose-50 rounded-xl flex items-center justify-center">
                            <FiTrendingUp className="text-rose-600" size={20} />
                        </div>
                        <span className="text-xs font-semibold text-rose-700 bg-rose-50 px-2 py-0.5 rounded-full font-mono">
                            {analytics.peakUser?.user || '-'}
                        </span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{formatBytes(analytics.peakUser?.totalBytes || 0)}</p>
                    <p className="text-xs text-gray-500 mt-1">Peak Single User Consumed</p>
                    <p className="text-[11px] text-gray-400 mt-0.5 truncate">{analytics.peakUser?.packageName || 'No peak user yet'}</p>
                </div>

                <div className="bg-white rounded-2xl border border-teal-100 p-5 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-teal-50 rounded-xl flex items-center justify-center">
                            <FiDollarSign className="text-teal-600" size={20} />
                        </div>
                        <span className="text-xs font-semibold text-teal-700 bg-teal-50 px-2 py-0.5 rounded-full">
                            M-Pesa Linked
                        </span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">KSh {analytics.totalRevenue.toLocaleString()}</p>
                    <p className="text-xs text-gray-500 mt-1">Linked Session Revenue</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">
                        {analytics.costPerGb > 0 ? `Avg KSh ${Math.round(analytics.costPerGb)} / GB` : 'Awaiting usage ratio'}
                    </p>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm hover:shadow-md transition-all">
                    <div className="flex items-center justify-between mb-2">
                        <div className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center">
                            <FiWifi className={apiData?.mikrotikReachable ? 'text-emerald-600' : 'text-amber-600'} size={20} />
                        </div>
                        <span className={`text-xs font-semibold px-2 py-0.5 rounded-full ${
                            apiData?.mikrotikReachable ? 'bg-emerald-50 text-emerald-700' : 'bg-amber-50 text-amber-700'
                        }`}>
                            {apiData?.mikrotikReachable ? 'Router Online' : 'Router Offline'}
                        </span>
                    </div>
                    <p className="text-2xl font-bold text-gray-900">{apiData?.totalRegisteredUsers || rawRecords.length}</p>
                    <p className="text-xs text-gray-500 mt-1">Registered Hotspot Users</p>
                    <p className="text-[11px] text-gray-400 mt-0.5">Live active: {apiData?.totalActiveUsers || 0}</p>
                </div>
            </div>

            {/* ═══ PRIMARY MULTI-SERIES LINEAR CHART WITH MODE SWITCHER ═══ */}
            <div className="space-y-3">
                <div className="flex items-center justify-between flex-wrap gap-2">
                    <div className="flex items-center gap-1.5 bg-white p-1 rounded-xl border border-gray-200 shadow-sm">
                        {([
                            ['timeline', 'Date / Hour Linear Timeline'],
                            ['hourly24', '24-Hour Peak Usage Curve'],
                            ['liveStream', `Live 10s Telemetry (${liveStream.length} pts)`],
                        ] as [ChartViewMode, string][]).map(([mode, label]) => (
                            <button
                                key={mode}
                                type="button"
                                onClick={() => setChartMode(mode)}
                                className={`px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                    chartMode === mode
                                        ? 'bg-emerald-600 text-white shadow-sm'
                                        : 'text-gray-600 hover:bg-gray-50'
                                }`}
                            >
                                {label}
                            </button>
                        ))}
                    </div>
                </div>

                <TrafficLinearChart
                    points={activeChartPoints}
                    title={
                        chartMode === 'hourly24'
                            ? '24-Hour Traffic Distribution (Download vs Upload vs Total)'
                            : chartMode === 'liveStream'
                                ? 'Live Real-Time Polling Stream (10s Intervals)'
                                : 'Traffic Consumption Linear Timeline (Download vs Upload vs Total)'
                    }
                    subtitle={
                        chartMode === 'hourly24'
                            ? 'Identifies peak network congestion hours across filtered sessions'
                            : chartMode === 'liveStream'
                                ? 'Real-time snapshots captured from MikroTik every 10 seconds while page is open'
                                : 'Chronological linear comparison across your selected filters'
                    }
                    emptyMessage="No traffic data available for this chart view yet. Try adjusting filters or enabling Preview Sample Data."
                />
            </div>

            {/* ═══ MASSIVE COMPARISON LINEAR CHARTS ROW ═══ */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <PeriodComparisonChart
                    points={analytics.compPoints}
                    currentTotal={analytics.currentTotal}
                    previousTotal={analytics.previousTotal}
                    currentSessions={analytics.currentSessions}
                    previousSessions={analytics.previousSessions}
                />
                <HeavyConcentrationChart
                    sortedTotals={analytics.sortedTotalsDesc}
                    fallbackValues={filteredRecords.map((r) => r.amountPaid || 0)}
                    heavyThresholdBytes={heavyThresholdBytes}
                />
            </div>

            {/* ═══ DEEP NETWORK LATENCY, JITTER & CONNECTION QUALITY ANALYSIS ═══ */}
            <LatencyAnalysisPanel
                samples={latencySamples}
                probing={probingLatency}
                onRunBurstProbe={runLatencyBurstProbe}
                activeIdleSeconds={filteredRecords
                    .filter((r) => r.isOnline)
                    .map((r) => parseIdleSeconds(r.idleTime))}
                onlineSessionsCount={analytics.onlineCount}
            />

            {/* ═══ PACKAGE COMPARISON + HEAVY TRAFFIC USERS LEADERBOARD ═══ */}
            <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
                <div className="xl:col-span-5">
                    <PackageTrafficBreakdown items={analytics.packageComparison} />
                </div>
                <div className="xl:col-span-7">
                    <HeavyUsersLeaderboard
                        users={analytics.heavyRanked}
                        thresholdBytes={heavyThresholdBytes}
                        onThresholdChange={setHeavyThresholdBytes}
                        onInspectUser={(recordId) => {
                            const found = filteredRecords.find((r) => r.recordId === recordId);
                            if (found) setInspectedRecord(found);
                        }}
                    />
                </div>
            </div>

            {/* ═══ HOURLY PEAK & SLOW-PEAK TRAFFIC ANALYSIS (24H + 7x24 HEATMAP) ═══ */}
            <HourlyPeakAnalysisPanel
                hourly24={analytics.hourly24Points}
                heatmapDays={analytics.heatmapDays}
            />

            {/* ═══ PURCHASED PACKAGE DATA GRID WITH CONSUMED DATA PROGRESS BARS ═══ */}
            <PurchasedPackageDataGrid
                summaryRows={analytics.purchasedPackageSummary}
                purchaseRows={analytics.purchasedPackageSessions}
                totalNetworkBytes={analytics.totalData}
                onInspectUser={(recordId) => {
                    const found = filteredRecords.find((r) => r.recordId === recordId);
                    if (found) setInspectedRecord(found);
                }}
            />

            {/* ═══ DEEP TRAFFIC DETAILS TABLE ═══ */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between flex-wrap gap-2">
                    <div>
                        <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2">
                            <FiZap className="text-orange-500" size={18} />
                            Detailed User Traffic &amp; Billing Ledger
                        </h2>
                        <p className="text-xs text-gray-500">
                            Showing {filteredRecords.length} matching records · Click Inspect on any row for deep packet/cost/consumption analysis
                        </p>
                    </div>
                    <span className="text-xs text-gray-500 font-medium">
                        Filtered Total: <strong className="text-gray-900">{formatBytes(analytics.totalData)}</strong>
                    </span>
                </div>

                {filteredRecords.length === 0 ? (
                    <div className="text-center py-16 px-4 text-gray-400">
                        <FiWifi size={40} className="mx-auto mb-3 opacity-50" />
                        <p className="font-medium text-gray-600">No traffic records match your current filters</p>
                        <p className="text-xs text-gray-400 mt-1">
                            {activeFilterChips.length > 0
                                ? 'Clear one or more filters above to see all records.'
                                : 'Traffic appears here as users connect via MikroTik or create sessions in Supabase.'}
                        </p>
                        {activeFilterChips.length > 0 && (
                            <button
                                type="button"
                                onClick={resetAllFilters}
                                className="mt-4 px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 rounded-xl text-xs font-semibold hover:bg-emerald-100"
                            >
                                Reset All Filters
                            </button>
                        )}
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-gray-50">
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">User / Voucher</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Phone &amp; M-Pesa Ref</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Package / Speed</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">IP / MAC</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Date &amp; Uptime</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Data Consumed</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {pagedLedgerRecords.map((rec) => {
                                    const sharePct = Math.round((rec.totalBytes / totalShareBase) * 100);
                                    const downRatio = rec.totalBytes > 0 ? Math.round((rec.bytesIn / rec.totalBytes) * 100) : 0;
                                    const isHeavy = rec.totalBytes >= heavyThresholdBytes && rec.totalBytes > 0;
                                    return (
                                        <tr key={rec.recordId} className="hover:bg-gray-50/80 transition-colors">
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-2">
                                                    <span className="font-mono text-sm font-semibold text-gray-900">{rec.user}</span>
                                                    {isHeavy && (
                                                        <span className="px-1.5 py-0.5 rounded bg-orange-50 text-orange-700 border border-orange-200 text-[10px] font-semibold">
                                                            HEAVY
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-[11px] text-gray-400 mt-0.5">{rec.source.replace('_', ' ')}</p>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="font-mono text-xs font-medium text-gray-800">{rec.phoneNumber || '-'}</p>
                                                {rec.mpesaReference ? (
                                                    <span className="inline-block mt-1 px-2 py-0.5 rounded bg-blue-50 text-blue-700 border border-blue-100 font-mono text-[11px]">
                                                        {rec.mpesaReference}
                                                    </span>
                                                ) : (
                                                    <span className="text-[11px] text-gray-400">No ref</span>
                                                )}
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="text-xs font-semibold text-gray-900">{rec.packageName}</p>
                                                <div className="flex items-center gap-1.5 mt-1">
                                                    {rec.speedLimit && (
                                                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 text-emerald-700 border border-emerald-100 text-[10px] font-medium">
                                                            {rec.speedLimit}
                                                        </span>
                                                    )}
                                                    {rec.amountPaid > 0 && (
                                                        <span className="text-[11px] text-gray-500">KSh {rec.amountPaid}</span>
                                                    )}
                                                </div>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="font-mono text-xs text-gray-700">{rec.address || '-'}</p>
                                                <p className="font-mono text-[11px] text-gray-400 mt-0.5">{rec.macAddress || '-'}</p>
                                            </td>

                                            <td className="px-5 py-4">
                                                <p className="text-xs text-gray-700">
                                                    {rec.startedAt ? new Date(rec.startedAt).toLocaleString('en-KE', { dateStyle: 'short', timeStyle: 'short' }) : '-'}
                                                </p>
                                                <span className="inline-flex items-center mt-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                                                    {rec.uptime}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4 min-w-[210px]">
                                                <div className="flex items-center justify-between text-xs mb-1">
                                                    <span className="font-bold text-gray-900">{formatBytes(rec.totalBytes)}</span>
                                                    <span className="text-[11px] text-gray-500">{sharePct}% share</span>
                                                </div>
                                                <div className="w-full h-2 bg-gray-100 rounded-full overflow-hidden flex mb-1">
                                                    <div className="h-full bg-cyan-500" style={{ width: `${downRatio}%` }} />
                                                    <div className="h-full bg-violet-500" style={{ width: `${rec.totalBytes > 0 ? 100 - downRatio : 0}%` }} />
                                                </div>
                                                <div className="flex items-center justify-between text-[11px]">
                                                    <span className="text-cyan-700 font-medium">↓ {formatBytes(rec.bytesIn)}</span>
                                                    <span className="text-violet-700 font-medium">↑ {formatBytes(rec.bytesOut)}</span>
                                                </div>
                                            </td>

                                            <td className="px-5 py-4">
                                                <span className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full text-xs font-semibold border ${
                                                    rec.isOnline
                                                        ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
                                                        : rec.status === 'active'
                                                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                                                            : rec.status === 'expired'
                                                                ? 'bg-gray-100 text-gray-600 border-gray-200'
                                                                : 'bg-red-50 text-red-700 border-red-200'
                                                }`}>
                                                    {rec.isOnline && <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />}
                                                    {rec.isOnline ? 'Online' : rec.status}
                                                </span>
                                            </td>

                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-1.5 flex-wrap">
                                                    <button
                                                        type="button"
                                                        onClick={() => setInspectedRecord(rec)}
                                                        className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-gray-100 text-gray-700 rounded-lg text-xs hover:bg-gray-200 font-medium"
                                                    >
                                                        <FiEye size={12} /> Inspect
                                                    </button>
                                                    {!samplePreview && (
                                                        <>
                                                            <select
                                                                onChange={(e) => { if (e.target.value) handleChangeProfile(rec, e.target.value); }}
                                                                disabled={changingProfile === rec.sessionId}
                                                                className="bg-gray-50 border border-gray-200 rounded-lg px-2 py-1.5 text-xs text-gray-700 outline-none focus:border-emerald-500"
                                                                defaultValue=""
                                                            >
                                                                <option value="" disabled>Speed...</option>
                                                                {(apiData?.packages && apiData.packages.length > 0
                                                                    ? Array.from(new Map(apiData.packages.map((p) => [p.mikrotik_profile, p])).values()).map((p) => (
                                                                        <option key={p.mikrotik_profile} value={p.mikrotik_profile}>
                                                                            {p.duration_label || p.name}
                                                                        </option>
                                                                    ))
                                                                    : (
                                                                        <>
                                                                            <option value="wifi-3h">3H</option>
                                                                            <option value="wifi-12h">12H</option>
                                                                            <option value="wifi-24h">24H</option>
                                                                            <option value="wifi-2d">2D</option>
                                                                            <option value="wifi-1w">1W</option>
                                                                            <option value="wifi-1m">1M</option>
                                                                        </>
                                                                    ))}
                                                                <option value="default">Default</option>
                                                            </select>
                                                            {rec.isOnline && (
                                                                <button
                                                                    type="button"
                                                                    onClick={() => handleDisconnect(rec)}
                                                                    disabled={disconnecting === rec.sessionId}
                                                                    className="inline-flex items-center gap-1 px-2.5 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs hover:bg-red-100 border border-red-100 disabled:opacity-50 font-medium"
                                                                >
                                                                    <FiXCircle size={12} /> Disconnect
                                                                </button>
                                                            )}
                                                        </>
                                                    )}
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                        <PaginationBar
                            currentPage={ledgerPage}
                            totalItems={filteredRecords.length}
                            pageSize={LEDGER_PAGE_SIZE}
                            onPageChange={setLedgerPage}
                            label="transactions"
                        />
                    </div>
                )}
            </div>

            {/* ═══ DEEP NETWORK OUTAGES, FUNNEL, PACKET BEHAVIOR & VIP ANALYSIS ═══ */}
            <DeepNetworkAnalysis
                records={filteredRecords}
                payments={
                    samplePreview
                        ? [
                            ...rawRecords.map((r, i) => ({
                                id: i + 1,
                                phone_number: r.phoneNumber,
                                amount: r.amountPaid,
                                package_name: r.packageName,
                                payment_method: 'mpesa',
                                payment_reference: r.mpesaReference,
                                status: 'completed',
                                created_at: r.startedAt,
                            })),
                            { id: 901, phone_number: '254712000111', amount: 150, package_name: '1 WEEK UNLIMITED', payment_method: 'mpesa', payment_reference: '', status: 'failed', created_at: new Date(Date.now() - 5 * 3600000).toISOString() },
                            { id: 902, phone_number: '254723000222', amount: 30, package_name: '24 HOURS UNLIMITED', payment_method: 'mpesa', payment_reference: '', status: 'pending', created_at: new Date(Date.now() - 2 * 3600000).toISOString() },
                        ]
                        : (apiData?.payments || [])
                }
                outages={
                    samplePreview
                        ? [
                            { id: 1, title: 'Safaricom Fiber Cut (Area Maintenance)', reason: 'Upstream ISP outage', area_scope: 'global', starts_at: new Date(Date.now() - 46 * 3600000).toISOString(), ends_at: new Date(Date.now() - 43.5 * 3600000).toISOString(), status: 'resolved' },
                            { id: 2, title: 'Power Backup Switchover', reason: 'Mains interruption', area_scope: 'global', starts_at: new Date(Date.now() - 18 * 3600000).toISOString(), ends_at: new Date(Date.now() - 17.2 * 3600000).toISOString(), status: 'resolved' },
                        ]
                        : (apiData?.outages || [])
                }
                compensations={
                    samplePreview
                        ? [
                            { id: 1, outage_id: 1, phone_number: '254720316175', compensation_type: 'extend', requested_hours: 3, granted_hours: 2.5, reason: 'Outage compensation', created_at: new Date(Date.now() - 42 * 3600000).toISOString() },
                            { id: 2, outage_id: 1, phone_number: '254712849302', compensation_type: 'extend', requested_hours: 2, granted_hours: 2, reason: 'Outage compensation', created_at: new Date(Date.now() - 41 * 3600000).toISOString() },
                        ]
                        : (apiData?.compensations || [])
                }
                outagesSchemaReady={samplePreview ? true : (apiData?.outagesSchemaReady ?? true)}
                mikrotikReachable={samplePreview ? true : Boolean(apiData?.mikrotikReachable)}
                dateFrom={dateFrom}
                dateTo={dateTo}
                phoneQuery={phoneQuery}
                mpesaQuery={mpesaQuery}
            />

            {/* ═══ DEEP USER CONSUMPTION INSPECTOR MODAL ═══ */}
            {inspectedRecord && (
                <div
                    className="fixed inset-0 z-50 bg-black/40 backdrop-blur-sm flex items-center justify-center p-4"
                    onClick={() => setInspectedRecord(null)}
                >
                    <div
                        className="bg-white rounded-2xl border border-gray-200 shadow-2xl w-full max-w-2xl overflow-hidden"
                        onClick={(e) => e.stopPropagation()}
                    >
                        <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center">
                                    <FiActivity className="text-white" size={18} />
                                </div>
                                <div>
                                    <h3 className="text-lg font-bold text-gray-900 font-mono">{inspectedRecord.user}</h3>
                                    <p className="text-xs text-gray-500">Deep Traffic &amp; Billing Session Analysis</p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={() => setInspectedRecord(null)}
                                className="p-2 rounded-xl text-gray-400 hover:text-gray-700 hover:bg-gray-100"
                            >
                                <FiX size={18} />
                            </button>
                        </div>

                        <div className="p-6 space-y-5 max-h-[80vh] overflow-y-auto">
                            {/* Consumption Split Bar */}
                            <div className="p-4 rounded-xl bg-gray-50 border border-gray-200">
                                <div className="flex items-center justify-between mb-2">
                                    <span className="text-xs font-semibold text-gray-600 uppercase">Total Data Consumed</span>
                                    <span className="text-xl font-bold text-gray-900">{formatBytes(inspectedRecord.totalBytes)}</span>
                                </div>
                                <div className="w-full h-3 bg-gray-200 rounded-full overflow-hidden flex mb-2">
                                    <div
                                        className="h-full bg-cyan-500"
                                        style={{ width: `${inspectedRecord.totalBytes > 0 ? (inspectedRecord.bytesIn / inspectedRecord.totalBytes) * 100 : 0}%` }}
                                    />
                                    <div
                                        className="h-full bg-violet-500"
                                        style={{ width: `${inspectedRecord.totalBytes > 0 ? (inspectedRecord.bytesOut / inspectedRecord.totalBytes) * 100 : 0}%` }}
                                    />
                                </div>
                                <div className="flex items-center justify-between text-xs">
                                    <span className="text-cyan-700 font-semibold">↓ Download: {formatBytes(inspectedRecord.bytesIn)} ({inspectedRecord.packetsIn.toLocaleString()} pkts)</span>
                                    <span className="text-violet-700 font-semibold">↑ Upload: {formatBytes(inspectedRecord.bytesOut)} ({inspectedRecord.packetsOut.toLocaleString()} pkts)</span>
                                </div>
                            </div>

                            {/* Key Metrics Grid */}
                            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                <div className="p-3 rounded-xl border border-gray-200">
                                    <p className="text-[11px] text-gray-500">Network Share</p>
                                    <p className="text-base font-bold text-gray-900">
                                        {Math.round((inspectedRecord.totalBytes / totalShareBase) * 100)}%
                                    </p>
                                </div>
                                <div className="p-3 rounded-xl border border-gray-200">
                                    <p className="text-[11px] text-gray-500">Avg Burn Rate</p>
                                    <p className="text-base font-bold text-gray-900">
                                        {formatBytes(inspectedRecord.totalBytes / Math.max(0.1, inspectedRecord.uptimeSeconds / 3600))}/hr
                                    </p>
                                </div>
                                <div className="p-3 rounded-xl border border-gray-200">
                                    <p className="text-[11px] text-gray-500">Amount Paid</p>
                                    <p className="text-base font-bold text-emerald-700">KSh {inspectedRecord.amountPaid.toLocaleString()}</p>
                                </div>
                                <div className="p-3 rounded-xl border border-gray-200">
                                    <p className="text-[11px] text-gray-500">Data / KSh</p>
                                    <p className="text-base font-bold text-gray-900">
                                        {inspectedRecord.amountPaid > 0
                                            ? formatBytes(inspectedRecord.totalBytes / inspectedRecord.amountPaid)
                                            : '-'}
                                    </p>
                                </div>
                            </div>

                            {/* Full Identity & Session Details */}
                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
                                    <p className="font-semibold text-gray-800 uppercase text-[11px]">Billing &amp; Voucher</p>
                                    <div className="flex justify-between"><span className="text-gray-500">Voucher Code:</span><span className="font-mono font-semibold text-gray-900">{inspectedRecord.voucherCode}</span></div>
                                    <div className="flex justify-between"><span className="text-gray-500">Phone Number:</span><span className="font-mono font-semibold text-gray-900">{inspectedRecord.phoneNumber || '-'}</span></div>
                                    <div className="flex justify-between"><span className="text-gray-500">M-Pesa Ref:</span><span className="font-mono font-semibold text-blue-700">{inspectedRecord.mpesaReference || '-'}</span></div>
                                    <div className="flex justify-between"><span className="text-gray-500">Package:</span><span className="font-semibold text-gray-900">{inspectedRecord.packageName}</span></div>
                                    <div className="flex justify-between"><span className="text-gray-500">Speed Profile:</span><span className="font-semibold text-emerald-700">{inspectedRecord.speedLimit || inspectedRecord.mikrotikProfile}</span></div>
                                </div>

                                <div className="p-3.5 rounded-xl bg-gray-50 border border-gray-100 space-y-2">
                                    <p className="font-semibold text-gray-800 uppercase text-[11px]">Network &amp; Timing</p>
                                    <div className="flex justify-between"><span className="text-gray-500">IP Address:</span><span className="font-mono text-gray-900">{inspectedRecord.address || '-'}</span></div>
                                    <div className="flex justify-between"><span className="text-gray-500">MAC Address:</span><span className="font-mono text-gray-900">{inspectedRecord.macAddress || '-'}</span></div>
                                    <div className="flex justify-between"><span className="text-gray-500">Uptime / Idle:</span><span className="font-semibold text-gray-900">{inspectedRecord.uptime} / {inspectedRecord.idleTime}</span></div>
                                    <div className="flex justify-between"><span className="text-gray-500">Started:</span><span className="text-gray-900">{inspectedRecord.startedAt ? new Date(inspectedRecord.startedAt).toLocaleString('en-KE') : '-'}</span></div>
                                    <div className="flex justify-between"><span className="text-gray-500">Expires:</span><span className="text-gray-900">{inspectedRecord.expiresAt ? new Date(inspectedRecord.expiresAt).toLocaleString('en-KE') : '-'}</span></div>
                                </div>
                            </div>
                        </div>

                        <div className="px-6 py-3.5 bg-gray-50 border-t border-gray-100 flex items-center justify-end gap-2">
                            {!samplePreview && inspectedRecord.isOnline && (
                                <button
                                    type="button"
                                    onClick={() => {
                                        handleDisconnect(inspectedRecord);
                                        setInspectedRecord(null);
                                    }}
                                    className="inline-flex items-center gap-1.5 px-4 py-2 bg-red-50 text-red-600 border border-red-200 rounded-xl text-xs font-semibold hover:bg-red-100"
                                >
                                    <FiXCircle size={13} /> Disconnect User
                                </button>
                            )}
                            <button
                                type="button"
                                onClick={() => setInspectedRecord(null)}
                                className="inline-flex items-center gap-1.5 px-4 py-2 bg-emerald-600 text-white rounded-xl text-xs font-semibold hover:bg-emerald-700"
                            >
                                <FiCheck size={13} /> Done
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
