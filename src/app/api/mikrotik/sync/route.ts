import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// MikroTik polls this endpoint every 30s to get pending vouchers
// Returns: profile update commands + user creation commands
export async function GET(req: NextRequest) {
    const key = req.nextUrl.searchParams.get('key');
    const syncKey = (process.env.MIKROTIK_SYNC_KEY || 'alphabn2026').trim();
    if (key !== syncKey) {
        return new Response('unauthorized', { status: 401 });
    }

    try {
        let commands = '';

        // ========== STEP 1: ALWAYS sync profile rate-limits ==========
        // This ensures ALL hotspot profiles have correct speed limits
        const { data: packages } = await supabase
            .from('wifi_packages')
            .select('*')
            .eq('is_active', true);

        if (packages && packages.length > 0) {
            commands += '# Profile rate-limit updates\n';
            for (const pkg of packages) {
                if (pkg.mikrotik_profile && pkg.mikrotik_profile !== 'default' && pkg.speed_limit) {
                    const speedMatch = pkg.speed_limit.match(/(\d+)/);
                    if (speedMatch) {
                        const speedMbps = speedMatch[1];
                        const rateLimit = `${speedMbps}M/${speedMbps}M`;
                        // Try to create profile (will fail silently if exists), then set rate-limit
                        commands += `:do { /ip/hotspot/user/profile/add name=${pkg.mikrotik_profile} rate-limit=${rateLimit} } on-error={}\n`;
                        commands += `:do { /ip/hotspot/user/profile/set [find name=${pkg.mikrotik_profile}] rate-limit=${rateLimit} } on-error={}\n`;
                    }
                }
            }
            commands += '\n';
        }

        // ========== STEP 2: Sync pending voucher users ==========
        const { data: vouchers, error } = await supabase
            .from('wifi_vouchers')
            .select('*, wifi_packages(*)')
            .in('status', ['unused', 'active'])
            .eq('mikrotik_synced', false)
            .order('created_at', { ascending: true })
            .limit(50);

        if (error) {
            console.error('Sync query error:', error.message);
            commands += '# sync query error\n';
            return new Response(commands, { headers: { 'Content-Type': 'text/plain' } });
        }

        if (!vouchers || vouchers.length === 0) {
            commands += '# no pending users\n';
            return new Response(commands, { headers: { 'Content-Type': 'text/plain' } });
        }

        // Get MAC addresses from payment records
        const paymentIds = Array.from(new Set(vouchers.map(v => v.payment_id).filter(Boolean)));
        let macMap: Record<number, string> = {};
        if (paymentIds.length > 0) {
            const { data: payments } = await supabase
                .from('wifi_payments')
                .select('id, mac_address')
                .in('id', paymentIds);
            if (payments) {
                for (const p of payments) {
                    if (p.mac_address) macMap[p.id] = p.mac_address;
                }
            }
        }

        // Generate MikroTik commands for each voucher
        commands += '# New hotspot users\n';
        const syncedIds: number[] = [];

        for (const v of vouchers) {
            const pkg = v.wifi_packages;
            const profile = pkg?.mikrotik_profile || 'default';
            
            // Calculate remaining time from expires_at (handles compensated/recovered vouchers)
            const nowMs = Date.now();
            const expiresMs = v.expires_at ? new Date(v.expires_at).getTime() : 0;
            let remainingHours: number;
            if (expiresMs > nowMs) {
                // Voucher has future expiry — use remaining time
                remainingHours = Math.max(0.1, (expiresMs - nowMs) / (1000 * 60 * 60));
            } else if (v.status === 'unused') {
                // Unused voucher — use original duration
                remainingHours = v.duration_hours || pkg?.duration_hours || 1;
            } else {
                // Active voucher with no future expiry — use original duration
                remainingHours = v.duration_hours || pkg?.duration_hours || 1;
            }
            const totalMinutes = Math.round(remainingHours * 60);
            const hrs = Math.floor(totalMinutes / 60);
            const mins = totalMinutes % 60;
            const uptimeLimit = hrs > 0 ? `${hrs}h${mins > 0 ? mins + 'm' : ''}` : `${mins}m`;

            // Parse speed_limit from package (e.g. "7 Mbps" → "7M/7M")
            let rateLimit = '';
            if (pkg?.speed_limit) {
                const speedMatch = pkg.speed_limit.match(/(\d+)/);
                if (speedMatch) {
                    const speedMbps = speedMatch[1];
                    rateLimit = `${speedMbps}M/${speedMbps}M`;
                }
            }

            // Get MAC address from payment
            const mac = macMap[v.payment_id] || '';

            // Remove old user first (needed for recovered/compensated vouchers)
            // Then re-add with new remaining time
            commands += `:do { /ip/hotspot/user/remove [find name=${v.code}] } on-error={}\n`;
            // Build command — speed limits are on PROFILES, not users
            // (rate-limit is NOT valid on /ip/hotspot/user/add — it causes silent failure!)
            const cmd = `:do { /ip/hotspot/user/add name=${v.code} password=${v.password} profile=${profile} limit-uptime=${uptimeLimit} comment="WiFi-voucher" } on-error={}\n`;
            commands += cmd;

            syncedIds.push(v.id);
        }

        // Mark vouchers as synced
        if (syncedIds.length > 0) {
            await supabase
                .from('wifi_vouchers')
                .update({ mikrotik_synced: true })
                .in('id', syncedIds);
        }

        return new Response(commands, { 
            headers: { 'Content-Type': 'text/plain' } 
        });
    } catch (err) {
        console.error('Sync error:', err);
        return new Response('# error\n', { 
            headers: { 'Content-Type': 'text/plain' } 
        });
    }
}
