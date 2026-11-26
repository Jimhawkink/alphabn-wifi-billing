import { NextRequest, NextResponse } from 'next/server';
import { getActiveHotspotUsers, getHotspotUsers } from '@/lib/mikrotik';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

interface MikroTikActiveRaw {
    '.id'?: string;
    user?: string;
    address?: string;
    'mac-address'?: string;
    uptime?: string;
    'bytes-in'?: string | number;
    'bytes-out'?: string | number;
    'packets-in'?: string | number;
    'packets-out'?: string | number;
    'idle-time'?: string;
    server?: string;
}

interface MikroTikUserRaw {
    '.id'?: string;
    name?: string;
    profile?: string;
    'limit-uptime'?: string;
    uptime?: string;
    'bytes-in'?: string | number;
    'bytes-out'?: string | number;
    'packets-in'?: string | number;
    'packets-out'?: string | number;
    disabled?: string;
    comment?: string;
}

interface VoucherRow {
    id: number;
    code: string;
    username: string;
    package_id?: number;
    package_name?: string;
    payment_id?: number;
    duration_hours?: number;
    status: string;
    created_at?: string;
    activated_at?: string;
    expires_at?: string;
}

interface PaymentRow {
    id: number;
    phone_number: string;
    amount: number;
    package_id?: number;
    package_name?: string;
    payment_method?: string;
    payment_reference?: string;
    jenga_reference?: string;
    jenga_checkout_request_id?: string;
    status: string;
    mac_address?: string;
    ip_address?: string;
    created_at?: string;
    completed_at?: string;
}

interface SessionRow {
    id: number;
    voucher_id?: number;
    voucher_code?: string;
    username: string;
    mac_address?: string;
    ip_address?: string;
    package_name?: string;
    started_at?: string;
    expires_at?: string;
    ended_at?: string;
    status: string;
    bytes_in?: number;
    bytes_out?: number;
}

interface PackageRow {
    id: number;
    name: string;
    duration_hours: number;
    duration_label: string;
    price: number;
    speed_limit?: string;
    data_limit?: string;
    mikrotik_profile: string;
    is_active: boolean;
    sort_order: number;
}

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
    return Promise.race([
        promise,
        new Promise<T>((_, reject) =>
            setTimeout(() => reject(new Error(`${label} timed out after ${ms}ms`)), ms)
        ),
    ]);
}

function parseMikrotikDurationToSeconds(dur: string): number {
    if (!dur) return 0;
    let total = 0;
    const w = dur.match(/(\d+)w/);
    const d = dur.match(/(\d+)d/);
    const h = dur.match(/(\d+)h/);
    const m = dur.match(/(\d+)m/);
    const s = dur.match(/(\d+)s/);
    if (w) total += parseInt(w[1], 10) * 7 * 86400;
    if (d) total += parseInt(d[1], 10) * 86400;
    if (h) total += parseInt(h[1], 10) * 3600;
    if (m) total += parseInt(m[1], 10) * 60;
    if (s) total += parseInt(s[1], 10);
    return total;
}

export interface UnifiedTrafficRecord {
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
    source: 'mikrotik_live' | 'mikrotik_registered' | 'supabase_session' | 'supabase_voucher';
}

// Get live MikroTik traffic enriched with Supabase sessions, vouchers, M-Pesa payments & packages
export async function GET(request: NextRequest) {
    try {
        const { searchParams } = request.nextUrl;
        const skipMikrotik = searchParams.get('skipMikrotik') === '1';

        let activeUsers: MikroTikActiveRaw[] = [];
        let allUsers: MikroTikUserRaw[] = [];
        let mikrotikReachable = !skipMikrotik;
        let mikrotikError: string | null = null;

        const mikrotikPromise = skipMikrotik
            ? Promise.resolve([[], []] as [MikroTikActiveRaw[], MikroTikUserRaw[]])
            : withTimeout(
                  Promise.all([getActiveHotspotUsers(), getHotspotUsers()]),
                  3500,
                  'MikroTik API'
              ).catch((err) => {
                  mikrotikReachable = false;
                  mikrotikError = err instanceof Error ? err.message : String(err);
                  console.warn('MikroTik not reachable:', mikrotikError);
                  return [[], []] as [MikroTikActiveRaw[], MikroTikUserRaw[]];
              });

        const [
            [mkActive, mkAll],
            sessionsRes,
            vouchersRes,
            paymentsRes,
            packagesRes,
        ] = await Promise.all([
            mikrotikPromise,
            supabase.from('wifi_sessions').select('*').order('started_at', { ascending: false }).limit(1000),
            supabase.from('wifi_vouchers').select('*').order('created_at', { ascending: false }).limit(1000),
            supabase.from('wifi_payments').select('*').order('created_at', { ascending: false }).limit(1000),
            supabase.from('wifi_packages').select('*').order('sort_order', { ascending: true }),
        ]);

        activeUsers = mkActive || [];
        allUsers = mkAll || [];

        const sessions = (sessionsRes.data || []) as SessionRow[];
        const vouchers = (vouchersRes.data || []) as VoucherRow[];
        const payments = (paymentsRes.data || []) as PaymentRow[];
        const packages = (packagesRes.data || []) as PackageRow[];

        // Index lookup maps for fast O(1) enrichment
        const paymentById = new Map<number, PaymentRow>();
        payments.forEach((p) => paymentById.set(p.id, p));

        const packageById = new Map<number, PackageRow>();
        const packageByName = new Map<string, PackageRow>();
        const packageByProfile = new Map<string, PackageRow>();
        packages.forEach((pkg) => {
            packageById.set(pkg.id, pkg);
            if (pkg.name) packageByName.set(pkg.name.toUpperCase(), pkg);
            if (pkg.mikrotik_profile) packageByProfile.set(pkg.mikrotik_profile.toLowerCase(), pkg);
        });

        const voucherById = new Map<number, VoucherRow>();
        const voucherByKey = new Map<string, VoucherRow>();
        vouchers.forEach((v) => {
            voucherById.set(v.id, v);
            if (v.code) voucherByKey.set(v.code.toUpperCase(), v);
            if (v.username) voucherByKey.set(v.username.toUpperCase(), v);
        });

        const mkRegisteredByName = new Map<string, MikroTikUserRaw>();
        allUsers.forEach((u) => {
            if (u.name) mkRegisteredByName.set(String(u.name).toUpperCase(), u);
        });

        // Map latest session per voucher/username
        const sessionByVoucherId = new Map<number, SessionRow>();
        const sessionByKey = new Map<string, SessionRow>();
        sessions.forEach((s) => {
            if (s.voucher_id && !sessionByVoucherId.has(s.voucher_id)) {
                sessionByVoucherId.set(s.voucher_id, s);
            }
            if (s.voucher_code && !sessionByKey.has(s.voucher_code.toUpperCase())) {
                sessionByKey.set(s.voucher_code.toUpperCase(), s);
            }
            if (s.username && !sessionByKey.has(s.username.toUpperCase())) {
                sessionByKey.set(s.username.toUpperCase(), s);
            }
        });

        const resolvePackage = (pkgId?: number, pkgName?: string, profile?: string): PackageRow | undefined => {
            if (pkgId && packageById.has(pkgId)) return packageById.get(pkgId);
            if (pkgName && packageByName.has(pkgName.toUpperCase())) return packageByName.get(pkgName.toUpperCase());
            if (profile && packageByProfile.has(profile.toLowerCase())) return packageByProfile.get(profile.toLowerCase());
            return undefined;
        };

        const resolveMpesaRef = (payment?: PaymentRow): string => {
            if (!payment) return '';
            return payment.payment_reference || payment.jenga_reference || payment.jenga_checkout_request_id || '';
        };

        // 1. Backward-compatible activeUsers array (enriched with phone/mpesaRef/package)
        const formattedActive = activeUsers.map((u) => {
            const uname = String(u['user'] || '');
            const key = uname.toUpperCase();
            const voucher = voucherByKey.get(key);
            const payment = voucher?.payment_id ? paymentById.get(voucher.payment_id) : undefined;
            const sess = (voucher ? sessionByVoucherId.get(voucher.id) : undefined) || sessionByKey.get(key);
            const mkUser = mkRegisteredByName.get(key);
            const pkg = resolvePackage(
                voucher?.package_id ?? payment?.package_id,
                voucher?.package_name || sess?.package_name || payment?.package_name,
                mkUser?.profile
            );

            return {
                id: String(u['.id'] || ''),
                user: uname,
                address: String(u['address'] || ''),
                macAddress: String(u['mac-address'] || ''),
                uptime: String(u['uptime'] || '0s'),
                bytesIn: parseInt(String(u['bytes-in'] || '0'), 10) || 0,
                bytesOut: parseInt(String(u['bytes-out'] || '0'), 10) || 0,
                packetsIn: parseInt(String(u['packets-in'] || '0'), 10) || 0,
                packetsOut: parseInt(String(u['packets-out'] || '0'), 10) || 0,
                idleTime: String(u['idle-time'] || '0s'),
                server: String(u['server'] || ''),
                sessionId: String(u['.id'] || ''),
                phoneNumber: payment?.phone_number || '',
                mpesaReference: resolveMpesaRef(payment),
                packageName: pkg?.name || voucher?.package_name || sess?.package_name || '',
                speedLimit: pkg?.speed_limit || '',
                mikrotikProfile: pkg?.mikrotik_profile || mkUser?.profile || 'default',
                amountPaid: Number(payment?.amount || pkg?.price || 0),
                startedAt: sess?.started_at || voucher?.activated_at || voucher?.created_at || new Date().toISOString(),
                expiresAt: sess?.expires_at || voucher?.expires_at || '',
            };
        });

        // 2. Unified deep-analysis traffic records (Live MikroTik + Registered + Supabase Sessions + Active/Used Vouchers)
        const unifiedRecords: UnifiedTrafficRecord[] = [];
        const coveredKeys = new Set<string>();
        const coveredSessionIds = new Set<number>();
        const coveredVoucherIds = new Set<number>();

        // 2a. Live active MikroTik sessions first
        formattedActive.forEach((au, idx) => {
            const key = au.user.toUpperCase();
            const voucher = voucherByKey.get(key);
            const payment = voucher?.payment_id ? paymentById.get(voucher.payment_id) : undefined;
            const sess = (voucher ? sessionByVoucherId.get(voucher.id) : undefined) || sessionByKey.get(key);
            const mkUser = mkRegisteredByName.get(key);
            const pkg = resolvePackage(
                voucher?.package_id ?? payment?.package_id,
                au.packageName,
                au.mikrotikProfile
            );

            if (key) coveredKeys.add(key);
            if (sess?.id) coveredSessionIds.add(sess.id);
            if (voucher?.id) coveredVoucherIds.add(voucher.id);

            const bytesIn = Math.max(au.bytesIn, Number(sess?.bytes_in || 0));
            const bytesOut = Math.max(au.bytesOut, Number(sess?.bytes_out || 0));

            unifiedRecords.push({
                recordId: `live-${au.sessionId || idx}-${au.user}`,
                sessionId: au.sessionId || String(sess?.id || idx),
                user: au.user,
                voucherCode: voucher?.code || sess?.voucher_code || au.user,
                phoneNumber: payment?.phone_number || '',
                mpesaReference: resolveMpesaRef(payment),
                paymentMethod: payment?.payment_method || (payment ? 'mpesa' : 'voucher'),
                amountPaid: Number(payment?.amount || pkg?.price || 0),
                paymentStatus: payment?.status || 'completed',
                packageName: pkg?.name || au.packageName || 'Hotspot User',
                speedLimit: pkg?.speed_limit || '',
                mikrotikProfile: pkg?.mikrotik_profile || mkUser?.profile || 'default',
                durationHours: Number(voucher?.duration_hours || pkg?.duration_hours || 0),
                address: au.address || sess?.ip_address || payment?.ip_address || '',
                macAddress: au.macAddress || sess?.mac_address || payment?.mac_address || '',
                uptime: au.uptime,
                uptimeSeconds: parseMikrotikDurationToSeconds(au.uptime),
                idleTime: au.idleTime,
                server: au.server || 'hotspot1',
                bytesIn,
                bytesOut,
                totalBytes: bytesIn + bytesOut,
                packetsIn: au.packetsIn,
                packetsOut: au.packetsOut,
                status: 'online',
                isOnline: true,
                startedAt: sess?.started_at || voucher?.activated_at || voucher?.created_at || new Date().toISOString(),
                expiresAt: sess?.expires_at || voucher?.expires_at || '',
                endedAt: sess?.ended_at || '',
                source: 'mikrotik_live',
            });
        });

        // 2b. MikroTik registered users that aren't currently online but have traffic counters on router
        allUsers.forEach((mu, idx) => {
            const uname = String(mu.name || '');
            const key = uname.toUpperCase();
            if (!key || coveredKeys.has(key)) return;

            const voucher = voucherByKey.get(key);
            const payment = voucher?.payment_id ? paymentById.get(voucher.payment_id) : undefined;
            const sess = (voucher ? sessionByVoucherId.get(voucher.id) : undefined) || sessionByKey.get(key);
            const pkg = resolvePackage(
                voucher?.package_id ?? payment?.package_id,
                voucher?.package_name || sess?.package_name || payment?.package_name,
                mu.profile
            );

            const mkIn = parseInt(String(mu['bytes-in'] || '0'), 10) || 0;
            const mkOut = parseInt(String(mu['bytes-out'] || '0'), 10) || 0;
            const bytesIn = Math.max(mkIn, Number(sess?.bytes_in || 0));
            const bytesOut = Math.max(mkOut, Number(sess?.bytes_out || 0));
            const uptimeStr = String(mu.uptime || '0s');

            coveredKeys.add(key);
            if (sess?.id) coveredSessionIds.add(sess.id);
            if (voucher?.id) coveredVoucherIds.add(voucher.id);

            unifiedRecords.push({
                recordId: `mkreg-${mu['.id'] || idx}-${uname}`,
                sessionId: String(sess?.id || mu['.id'] || idx),
                user: uname,
                voucherCode: voucher?.code || sess?.voucher_code || uname,
                phoneNumber: payment?.phone_number || '',
                mpesaReference: resolveMpesaRef(payment),
                paymentMethod: payment?.payment_method || (payment ? 'mpesa' : 'voucher'),
                amountPaid: Number(payment?.amount || pkg?.price || 0),
                paymentStatus: payment?.status || (voucher ? 'completed' : ''),
                packageName: pkg?.name || voucher?.package_name || sess?.package_name || mu.profile || 'Hotspot User',
                speedLimit: pkg?.speed_limit || '',
                mikrotikProfile: pkg?.mikrotik_profile || mu.profile || 'default',
                durationHours: Number(voucher?.duration_hours || pkg?.duration_hours || 0),
                address: sess?.ip_address || payment?.ip_address || '',
                macAddress: sess?.mac_address || payment?.mac_address || '',
                uptime: uptimeStr,
                uptimeSeconds: parseMikrotikDurationToSeconds(uptimeStr),
                idleTime: '-',
                server: 'hotspot1',
                bytesIn,
                bytesOut,
                totalBytes: bytesIn + bytesOut,
                packetsIn: parseInt(String(mu['packets-in'] || '0'), 10) || 0,
                packetsOut: parseInt(String(mu['packets-out'] || '0'), 10) || 0,
                status: sess?.status || voucher?.status || (mu.disabled === 'true' ? 'disabled' : 'registered'),
                isOnline: false,
                startedAt: sess?.started_at || voucher?.activated_at || voucher?.created_at || new Date().toISOString(),
                expiresAt: sess?.expires_at || voucher?.expires_at || '',
                endedAt: sess?.ended_at || '',
                source: 'mikrotik_registered',
            });
        });

        // 2c. Historical & active Supabase wifi_sessions not covered above
        sessions.forEach((sess) => {
            if (coveredSessionIds.has(sess.id)) return;
            const voucher =
                (sess.voucher_id ? voucherById.get(sess.voucher_id) : undefined) ||
                (sess.voucher_code ? voucherByKey.get(sess.voucher_code.toUpperCase()) : undefined) ||
                (sess.username ? voucherByKey.get(sess.username.toUpperCase()) : undefined);
            const payment = voucher?.payment_id ? paymentById.get(voucher.payment_id) : undefined;
            const pkg = resolvePackage(
                voucher?.package_id ?? payment?.package_id,
                sess.package_name || voucher?.package_name || payment?.package_name
            );

            if (voucher?.id) coveredVoucherIds.add(voucher.id);

            const bytesIn = Number(sess.bytes_in || 0);
            const bytesOut = Number(sess.bytes_out || 0);
            const startMs = sess.started_at ? new Date(sess.started_at).getTime() : 0;
            const endMs = sess.ended_at
                ? new Date(sess.ended_at).getTime()
                : sess.status === 'active'
                    ? Date.now()
                    : sess.expires_at
                        ? new Date(sess.expires_at).getTime()
                        : startMs;
            const uptimeSeconds = startMs > 0 && endMs > startMs ? Math.floor((endMs - startMs) / 1000) : 0;
            const h = Math.floor(uptimeSeconds / 3600);
            const m = Math.floor((uptimeSeconds % 3600) / 60);
            const uptimeStr = h > 0 ? `${h}h${m}m` : `${m}m`;

            unifiedRecords.push({
                recordId: `sess-${sess.id}`,
                sessionId: String(sess.id),
                user: sess.voucher_code || sess.username,
                voucherCode: sess.voucher_code || voucher?.code || sess.username,
                phoneNumber: payment?.phone_number || '',
                mpesaReference: resolveMpesaRef(payment),
                paymentMethod: payment?.payment_method || (payment ? 'mpesa' : 'voucher'),
                amountPaid: Number(payment?.amount || pkg?.price || 0),
                paymentStatus: payment?.status || 'completed',
                packageName: pkg?.name || sess.package_name || voucher?.package_name || 'WiFi Package',
                speedLimit: pkg?.speed_limit || '',
                mikrotikProfile: pkg?.mikrotik_profile || 'default',
                durationHours: Number(voucher?.duration_hours || pkg?.duration_hours || 0),
                address: sess.ip_address || payment?.ip_address || '',
                macAddress: sess.mac_address || payment?.mac_address || '',
                uptime: uptimeStr,
                uptimeSeconds,
                idleTime: '-',
                server: 'supabase',
                bytesIn,
                bytesOut,
                totalBytes: bytesIn + bytesOut,
                packetsIn: 0,
                packetsOut: 0,
                status: sess.status || 'expired',
                isOnline: false,
                startedAt: sess.started_at || voucher?.activated_at || voucher?.created_at || new Date().toISOString(),
                expiresAt: sess.expires_at || voucher?.expires_at || '',
                endedAt: sess.ended_at || '',
                source: 'supabase_session',
            });
        });

        // 2d. Paid / activated vouchers that don't have a wifi_sessions row yet
        vouchers.forEach((voucher) => {
            if (coveredVoucherIds.has(voucher.id)) return;
            if (voucher.status === 'unused' && !voucher.payment_id) return; // skip unissued bulk vouchers unless paid

            const payment = voucher.payment_id ? paymentById.get(voucher.payment_id) : undefined;
            const pkg = resolvePackage(
                voucher.package_id ?? payment?.package_id,
                voucher.package_name || payment?.package_name
            );

            unifiedRecords.push({
                recordId: `vouch-${voucher.id}`,
                sessionId: `v-${voucher.id}`,
                user: voucher.code || voucher.username,
                voucherCode: voucher.code,
                phoneNumber: payment?.phone_number || '',
                mpesaReference: resolveMpesaRef(payment),
                paymentMethod: payment?.payment_method || (payment ? 'mpesa' : 'voucher'),
                amountPaid: Number(payment?.amount || pkg?.price || 0),
                paymentStatus: payment?.status || 'completed',
                packageName: pkg?.name || voucher.package_name || 'WiFi Package',
                speedLimit: pkg?.speed_limit || '',
                mikrotikProfile: pkg?.mikrotik_profile || 'default',
                durationHours: Number(voucher.duration_hours || pkg?.duration_hours || 0),
                address: payment?.ip_address || '',
                macAddress: payment?.mac_address || '',
                uptime: '0m',
                uptimeSeconds: 0,
                idleTime: '-',
                server: 'supabase',
                bytesIn: 0,
                bytesOut: 0,
                totalBytes: 0,
                packetsIn: 0,
                packetsOut: 0,
                status: voucher.status,
                isOnline: false,
                startedAt: voucher.activated_at || voucher.created_at || new Date().toISOString(),
                expiresAt: voucher.expires_at || '',
                endedAt: '',
                source: 'supabase_voucher',
            });
        });

        // Totals across live active & unified records
        const totalBytesIn = formattedActive.reduce((sum, u) => sum + u.bytesIn, 0);
        const totalBytesOut = formattedActive.reduce((sum, u) => sum + u.bytesOut, 0);
        const combinedBytesIn = unifiedRecords.reduce((sum, r) => sum + r.bytesIn, 0);
        const combinedBytesOut = unifiedRecords.reduce((sum, r) => sum + r.bytesOut, 0);

        return NextResponse.json({
            success: true,
            mikrotikReachable,
            mikrotikError,
            activeUsers: formattedActive,
            totalRegisteredUsers: allUsers?.length || vouchers.length,
            totalActiveUsers: formattedActive.length,
            totalBytesIn,
            totalBytesOut,
            combinedBytesIn,
            combinedBytesOut,
            records: unifiedRecords,
            packages,
            paymentsCount: payments.length,
            sessionsCount: sessions.length,
            checkedAt: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Traffic API error:', error);
        return NextResponse.json(
            { success: false, message: 'Failed to fetch traffic data', error: String(error) },
            { status: 500 }
        );
    }
}
