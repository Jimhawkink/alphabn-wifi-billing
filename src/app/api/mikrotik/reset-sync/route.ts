import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Reset mikrotik_synced for all active/unused vouchers so sync recreates them
export async function POST(req: NextRequest) {
    const key = req.nextUrl.searchParams.get('key');
    const syncKey = (process.env.MIKROTIK_SYNC_KEY || 'alphabn2026').trim();
    if (key !== syncKey) {
        return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    try {
        const { data, error } = await supabase
            .from('wifi_vouchers')
            .update({ mikrotik_synced: false })
            .in('status', ['unused', 'active'])
            .eq('mikrotik_synced', true)
            .select('id');

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ 
            message: `Reset ${data?.length || 0} vouchers for re-sync`,
            count: data?.length || 0 
        });
    } catch (err) {
        return NextResponse.json({ error: 'Server error' }, { status: 500 });
    }
}
