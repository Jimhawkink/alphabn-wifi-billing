import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Search for unused AND active vouchers by phone number
export async function GET(req: NextRequest) {
    const phone = req.nextUrl.searchParams.get('phone');
    if (!phone || phone.length < 9) {
        return NextResponse.json({ error: 'Invalid phone number' }, { status: 400 });
    }

    // Normalize phone: generate all possible formats
    const cleaned = phone.replace(/\D/g, '');
    const phoneVariants: string[] = [];
    
    if (cleaned.startsWith('254')) {
        phoneVariants.push(cleaned);
        phoneVariants.push('0' + cleaned.slice(3));
        phoneVariants.push('+254' + cleaned.slice(3));
    } else if (cleaned.startsWith('0')) {
        phoneVariants.push(cleaned);
        phoneVariants.push('254' + cleaned.slice(1));
        phoneVariants.push('+254' + cleaned.slice(1));
    } else {
        phoneVariants.push(cleaned);
        phoneVariants.push('254' + cleaned);
        phoneVariants.push('0' + cleaned);
        phoneVariants.push('+254' + cleaned);
    }

    try {
        // Step 1: Find all completed payments for this phone number
        const { data: payments } = await supabase
            .from('wifi_payments')
            .select('id, phone_number')
            .in('phone_number', phoneVariants)
            .eq('status', 'completed');

        let vouchers: any[] = [];

        if (payments && payments.length > 0) {
            const paymentIds = payments.map(p => p.id);
            const phoneMap: Record<number, string> = {};
            payments.forEach(p => { phoneMap[p.id] = p.phone_number; });

            // Step 2: Get unused AND active vouchers linked to these payments
            const { data: linkedVouchers } = await supabase
                .from('wifi_vouchers')
                .select('id, code, password, package_name, duration_hours, status, created_at, payment_id')
                .in('payment_id', paymentIds)
                .in('status', ['unused', 'active'])
                .order('created_at', { ascending: false });

            if (linkedVouchers && linkedVouchers.length > 0) {
                // DEDUPLICATE: Keep only the LATEST voucher per payment_id
                // This handles cases where Safaricom sent duplicate callbacks
                const seenPaymentIds = new Set<number>();
                for (const v of linkedVouchers) {
                    const pid = v.payment_id as number;
                    if (!seenPaymentIds.has(pid)) {
                        seenPaymentIds.add(pid);
                        vouchers.push({
                            ...v,
                            phone_number: phoneMap[pid] || cleaned,
                        });
                    }
                }
            }
        }

        // Fallback: Search by username pattern (wifi_PHONE) — ONLY unused
        if (vouchers.length === 0) {
            const usernameVariants = phoneVariants.map(p => `wifi_${p}`);
            const { data: usernameVouchers } = await supabase
                .from('wifi_vouchers')
                .select('id, code, password, package_name, duration_hours, status, created_at, payment_id')
                .in('username', usernameVariants)
                .in('status', ['unused', 'active'])
                .order('created_at', { ascending: false });

            if (usernameVouchers && usernameVouchers.length > 0) {
                // Deduplicate by payment_id here too
                const seenPaymentIds = new Set<number>();
                for (const v of usernameVouchers) {
                    const pid = v.payment_id as number;
                    if (pid && seenPaymentIds.has(pid)) continue;
                    if (pid) seenPaymentIds.add(pid);
                    vouchers.push({
                        ...v,
                        phone_number: cleaned,
                    });
                }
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
            count: vouchers.length,
        });
    } catch (err) {
        console.error('Voucher search error:', err);
        return NextResponse.json({ vouchers: [], message: 'Server error' }, { status: 500 });
    }
}
