import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Search for unused vouchers by phone number
export async function GET(req: NextRequest) {
    const phone = req.nextUrl.searchParams.get('phone');
    if (!phone || phone.length < 9) {
        return NextResponse.json({ error: 'Invalid phone number' }, { status: 400 });
    }

    // Normalize phone: try both formats (0720... and 254720...)
    const cleaned = phone.replace(/\D/g, '');
    const phoneVariants: string[] = [];
    if (cleaned.startsWith('254')) {
        phoneVariants.push(cleaned); // 254720316175
        phoneVariants.push('0' + cleaned.slice(3)); // 0720316175
    } else if (cleaned.startsWith('0')) {
        phoneVariants.push(cleaned); // 0720316175
        phoneVariants.push('254' + cleaned.slice(1)); // 254720316175
    } else {
        phoneVariants.push(cleaned);
        phoneVariants.push('254' + cleaned);
        phoneVariants.push('0' + cleaned);
    }

    try {
        // Find payments by this phone number
        const { data: payments, error: pErr } = await supabase
            .from('wifi_payments')
            .select('id')
            .in('phone_number', phoneVariants)
            .eq('status', 'completed');

        if (pErr || !payments || payments.length === 0) {
            return NextResponse.json({ vouchers: [], message: 'No payments found for this number' });
        }

        const paymentIds = payments.map(p => p.id);

        // Find unused vouchers linked to these payments
        const { data: vouchers, error: vErr } = await supabase
            .from('wifi_vouchers')
            .select('id, code, password, package_name, duration_hours, status, created_at')
            .in('payment_id', paymentIds)
            .eq('status', 'unused')
            .order('created_at', { ascending: false });

        if (vErr) {
            return NextResponse.json({ vouchers: [], message: 'Search error' });
        }

        return NextResponse.json({
            vouchers: (vouchers || []).map(v => ({
                id: v.id,
                code: v.code,
                password: v.password,
                package_name: v.package_name,
                duration_hours: v.duration_hours,
                created_at: v.created_at,
            }))
        });
    } catch (err) {
        console.error('Voucher search error:', err);
        return NextResponse.json({ vouchers: [], message: 'Server error' }, { status: 500 });
    }
}
