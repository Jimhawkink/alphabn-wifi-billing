import { NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';
import { removeHotspotUser } from '@/lib/mikrotik';

export const dynamic = 'force-dynamic';

// Cron endpoint: Expire sessions whose time has passed
// Called every 5 minutes by Vercel Cron or manually
export async function GET() {
    const results = {
        expiredSessions: 0,
        expiredVouchers: 0,
        disconnectedUsers: 0,
        errors: [] as string[],
    };

    try {
        // 1. Find all active sessions that have expired
        const now = new Date().toISOString();
        const { data: expiredSessions, error: sessErr } = await supabase
            .from('wifi_sessions')
            .select('*')
            .eq('status', 'active')
            .lt('expires_at', now);

        if (sessErr) {
            results.errors.push(`Session query error: ${sessErr.message}`);
            return NextResponse.json(results, { status: 500 });
        }

        if (!expiredSessions || expiredSessions.length === 0) {
            return NextResponse.json({
                ...results,
                message: 'No expired sessions found',
                checkedAt: now,
            });
        }

        console.log(`[CRON] Found ${expiredSessions.length} expired sessions to process`);

        for (const session of expiredSessions) {
            // 2. Remove user from MikroTik hotspot
            try {
                await removeHotspotUser(session.username);
                results.disconnectedUsers++;
                console.log(`[CRON] Disconnected MikroTik user: ${session.username}`);
            } catch (mkErr) {
                // MikroTik might not be reachable — still mark as expired
                console.warn(`[CRON] MikroTik disconnect failed for ${session.username}:`, mkErr);
            }

            // 3. Update session status to 'expired'
            const { error: updateErr } = await supabase
                .from('wifi_sessions')
                .update({
                    status: 'expired',
                    ended_at: now,
                })
                .eq('id', session.id);

            if (updateErr) {
                results.errors.push(`Session ${session.id} update error: ${updateErr.message}`);
            } else {
                results.expiredSessions++;
            }

            // 4. Update corresponding voucher to 'expired'
            if (session.voucher_id) {
                const { error: vErr } = await supabase
                    .from('wifi_vouchers')
                    .update({ status: 'expired' })
                    .eq('id', session.voucher_id)
                    .eq('status', 'active');

                if (!vErr) {
                    results.expiredVouchers++;
                }
            }
        }

        console.log(`[CRON] Expired ${results.expiredSessions} sessions, ${results.expiredVouchers} vouchers, disconnected ${results.disconnectedUsers} users`);

        return NextResponse.json({
            ...results,
            message: `Processed ${expiredSessions.length} expired sessions`,
            checkedAt: now,
        });
    } catch (error) {
        console.error('[CRON] Expire sessions error:', error);
        return NextResponse.json(
            { ...results, message: 'Cron job failed', error: String(error) },
            { status: 500 }
        );
    }
}
