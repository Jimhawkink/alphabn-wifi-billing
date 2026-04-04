import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// MikroTik polls this endpoint to get pending vouchers that need hotspot users created
// Returns MikroTik-compatible commands as plain text
export async function GET(req: NextRequest) {
    const key = req.nextUrl.searchParams.get('key');
    // Simple auth — set MIKROTIK_SYNC_KEY env var or use default
    const syncKey = (process.env.MIKROTIK_SYNC_KEY || 'alphabn2026').trim();
    if (key !== syncKey) {
        return new Response('unauthorized', { status: 401 });
    }

    try {
        // Find vouchers that haven't been synced to MikroTik yet
        const { data: vouchers, error } = await supabase
            .from('wifi_vouchers')
            .select('*, wifi_packages(*)')
            .in('status', ['unused', 'active'])
            .eq('mikrotik_synced', false)
            .order('created_at', { ascending: true })
            .limit(10);

        if (error) {
            // If mikrotik_synced column doesn't exist, return empty
            console.error('Sync query error:', error.message);
            return new Response('# no pending users\n', { 
                headers: { 'Content-Type': 'text/plain' } 
            });
        }

        if (!vouchers || vouchers.length === 0) {
            return new Response('# no pending users\n', { 
                headers: { 'Content-Type': 'text/plain' } 
            });
        }

        // Generate MikroTik commands for each voucher
        let commands = '';
        const syncedIds: number[] = [];

        for (const v of vouchers) {
            const pkg = v.wifi_packages;
            const profile = pkg?.mikrotik_profile || 'default';
            
            // Convert duration_hours to MikroTik uptime format
            const totalMinutes = Math.round((pkg?.duration_hours || 1) * 60);
            const hrs = Math.floor(totalMinutes / 60);
            const mins = totalMinutes % 60;
            const uptimeLimit = hrs > 0 ? `${hrs}h${mins > 0 ? mins + 'm' : ''}` : `${mins}m`;

            commands += `/ip/hotspot/user/add name=${v.code} password=${v.password} profile=${profile} limit-uptime=${uptimeLimit}\n`;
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
