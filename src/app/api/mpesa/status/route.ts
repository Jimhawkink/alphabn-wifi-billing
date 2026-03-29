import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
    const { searchParams } = new URL(request.url);
    const paymentId = searchParams.get('paymentId');
    const reference = searchParams.get('reference');

    try {
        if (paymentId) {
            // Poll by payment ID
            const { data: payment } = await supabase
                .from('wifi_payments')
                .select('*')
                .eq('id', parseInt(paymentId))
                .single();

            if (!payment) {
                return NextResponse.json({ found: false, status: 'not_found' });
            }

            // If completed, also get the voucher
            if (payment.status === 'completed') {
                const { data: voucher } = await supabase
                    .from('wifi_vouchers')
                    .select('code, password, package_name, duration_hours')
                    .eq('payment_id', payment.id)
                    .single();

                return NextResponse.json({
                    found: true,
                    status: 'completed',
                    voucher: voucher || null,
                });
            }

            return NextResponse.json({
                found: true,
                status: payment.status,
            });

        } else if (reference) {
            // Search by phone or reference
            const { data: payments } = await supabase
                .from('wifi_payments')
                .select('*')
                .or(`phone_number.ilike.%${reference}%,payment_reference.ilike.%${reference}%,jenga_checkout_request_id.ilike.%${reference}%`)
                .order('created_at', { ascending: false })
                .limit(1);

            if (!payments || payments.length === 0) {
                return NextResponse.json({ found: false, status: 'not_found' });
            }

            const payment = payments[0];

            if (payment.status === 'completed') {
                const { data: voucher } = await supabase
                    .from('wifi_vouchers')
                    .select('code, password, package_name, duration_hours')
                    .eq('payment_id', payment.id)
                    .single();

                return NextResponse.json({
                    found: true,
                    status: 'completed',
                    voucher: voucher || null,
                });
            }

            return NextResponse.json({
                found: true,
                status: payment.status,
            });
        }

        return NextResponse.json({ found: false, status: 'no_query' });
    } catch (error) {
        console.error('Status check error:', error);
        return NextResponse.json({ found: false, status: 'error' }, { status: 500 });
    }
}
