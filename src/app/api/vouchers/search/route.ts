import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Search for unused vouchers by phone number
export async function GET(req: NextRequest) {
    const phone = req.nextUrl.searchParams.get('phone');
    if (!phone || phone.length < 9) {
        return NextResponse.json({ error: 'Invalid phone number' }, { status: 400 });
    }

    // Normalize phone: generate all possible formats
    const cleaned = phone.replace(/\D/g, '');
    const phoneVariants: string[] = [];
    
    if (cleaned.startsWith('254')) {
        phoneVariants.push(cleaned);                    // 254720316175
        phoneVariants.push('0' + cleaned.slice(3));     // 0720316175
    } else if (cleaned.startsWith('0')) {
        phoneVariants.push(cleaned);                    // 0720316175  
        phoneVariants.push('254' + cleaned.slice(1));   // 254720316175
    } else {
        phoneVariants.push(cleaned);
        phoneVariants.push('254' + cleaned);
        phoneVariants.push('0' + cleaned);
    }

    // Also add +254 variant
    phoneVariants.push('+254' + (cleaned.startsWith('0') ? cleaned.slice(1) : cleaned.startsWith('254') ? cleaned.slice(3) : cleaned));

    try {
        // APPROACH 1: Search via wifi_payments -> wifi_vouchers link
        const { data: payments } = await supabase
            .from('wifi_payments')
            .select('id, phone_number')
            .in('phone_number', phoneVariants)
            .eq('status', 'completed');

        let vouchers: any[] = [];

        if (payments && payments.length > 0) {
            const paymentIds = payments.map(p => p.id);
            // Build phone map for display
            const phoneMap: Record<number, string> = {};
            payments.forEach(p => { phoneMap[p.id] = p.phone_number; });

            const { data: linkedVouchers } = await supabase
                .from('wifi_vouchers')
                .select('id, code, password, package_name, duration_hours, status, created_at, payment_id')
                .in('payment_id', paymentIds)
                .eq('status', 'unused')
                .order('created_at', { ascending: false });

            if (linkedVouchers) {
                vouchers = linkedVouchers.map(v => ({
                    ...v,
                    phone_number: phoneMap[v.payment_id as number] || cleaned,
                }));
            }
        }

        // APPROACH 2: Also search vouchers by username pattern (wifi_PHONE)
        // In case vouchers were created with username = wifi_0720316175
        if (vouchers.length === 0) {
            const usernameVariants = phoneVariants.map(p => `wifi_${p}`);
            const { data: usernameVouchers } = await supabase
                .from('wifi_vouchers')
                .select('id, code, password, package_name, duration_hours, status, created_at, payment_id')
                .in('username', usernameVariants)
                .eq('status', 'unused')
                .order('created_at', { ascending: false });

            if (usernameVouchers && usernameVouchers.length > 0) {
                vouchers = usernameVouchers.map(v => ({
                    ...v,
                    phone_number: cleaned,
                }));
            }
        }

        // APPROACH 3: If still nothing, try to find ALL vouchers from payments matching this phone
        // (including active status in case they haven't been used on MikroTik yet)
        if (vouchers.length === 0 && payments && payments.length > 0) {
            const paymentIds = payments.map(p => p.id);
            const phoneMap: Record<number, string> = {};
            payments.forEach(p => { phoneMap[p.id] = p.phone_number; });

            const { data: allVouchers } = await supabase
                .from('wifi_vouchers')
                .select('id, code, password, package_name, duration_hours, status, created_at, payment_id')
                .in('payment_id', paymentIds)
                .in('status', ['unused', 'active'])
                .order('created_at', { ascending: false });

            if (allVouchers) {
                vouchers = allVouchers.map(v => ({
                    ...v,
                    phone_number: phoneMap[v.payment_id as number] || cleaned,
                }));
            }
        }

        return NextResponse.json({
            vouchers: vouchers.map(v => ({
                id: v.id,
                code: v.code,
                password: v.password,
                package_name: v.package_name,
                duration_hours: v.duration_hours,
                status: v.status,
                created_at: v.created_at,
                phone_number: v.phone_number || '',
            })),
            phone_searched: cleaned,
            variants_tried: phoneVariants,
        });
    } catch (err) {
        console.error('Voucher search error:', err);
        return NextResponse.json({ vouchers: [], message: 'Server error' }, { status: 500 });
    }
}
