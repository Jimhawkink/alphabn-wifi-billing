import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Debug endpoint to check the full billing pipeline
export async function GET(req: NextRequest) {
    const key = req.nextUrl.searchParams.get('key');
    if (key !== 'alphabn2026') {
        return NextResponse.json({ error: 'unauthorized' }, { status: 401 });
    }

    try {
        // Check recent payments
        const { data: payments, error: payError } = await supabase
            .from('wifi_payments')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(5);

        // Check recent vouchers
        const { data: vouchers, error: vouchError } = await supabase
            .from('wifi_vouchers')
            .select('*')
            .order('created_at', { ascending: false })
            .limit(5);

        // Check if mikrotik_synced column exists
        let syncColumnExists = false;
        try {
            const { data: testSync, error: syncErr } = await supabase
                .from('wifi_vouchers')
                .select('mikrotik_synced')
                .limit(1);
            syncColumnExists = !syncErr;
        } catch {
            syncColumnExists = false;
        }

        // Check packages
        const { data: packages } = await supabase
            .from('wifi_packages')
            .select('id, name, duration_hours, price, is_active')
            .order('sort_order');

        return NextResponse.json({
            status: 'debug',
            timestamp: new Date().toISOString(),
            mikrotik_synced_column_exists: syncColumnExists,
            recent_payments: payments || [],
            payment_error: payError?.message || null,
            recent_vouchers: vouchers || [],
            voucher_error: vouchError?.message || null,
            packages: packages || [],
            env_check: {
                mpesa_shortcode: process.env.MPESA_SHORTCODE || 'NOT SET',
                mpesa_till: process.env.MPESA_TILL_NUMBER || 'NOT SET',
                mpesa_env: process.env.MPESA_ENV || 'NOT SET',
                callback_url: process.env.MPESA_CALLBACK_URL || 'NOT SET',
                has_consumer_key: !!process.env.MPESA_CONSUMER_KEY,
                has_consumer_secret: !!process.env.MPESA_CONSUMER_SECRET,
                has_passkey: !!process.env.MPESA_PASSKEY,
            }
        }, { status: 200 });
    } catch (err) {
        return NextResponse.json({ 
            error: 'Debug failed', 
            message: err instanceof Error ? err.message : String(err) 
        }, { status: 500 });
    }
}
