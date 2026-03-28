import { NextRequest, NextResponse } from 'next/server';
import { createWifiPayment } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// M-Pesa STK Push via Hotel Supabase Edge Functions (LIVE PRODUCTION)
// The hotel's edge function already has the live M-Pesa credentials configured
const MPESA_EDGE_URL = process.env.MPESA_EDGE_FUNCTION_URL || 'https://pxcdaivlvltmdifxietb.supabase.co/functions/v1';

// Format phone to 254 format
function formatPhone(phone: string): string {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('254')) return cleaned;
    if (cleaned.startsWith('0')) return '254' + cleaned.substring(1);
    if (cleaned.startsWith('+254')) return cleaned.substring(1);
    return '254' + cleaned;
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { phone, amount, packageId, packageName, macAddress, ipAddress } = body;

        if (!phone || !amount || !packageId) {
            return NextResponse.json(
                { success: false, message: 'Missing required fields' },
                { status: 400 }
            );
        }

        const formattedPhone = formatPhone(phone);

        // 1. Create payment record in Supabase
        let payment;
        try {
            payment = await createWifiPayment({
                phone_number: formattedPhone,
                amount,
                package_id: packageId,
                package_name: packageName || 'WiFi Package',
                payment_method: 'mpesa',
                mac_address: macAddress,
                ip_address: ipAddress,
            });
        } catch (dbError) {
            console.error('DB error:', dbError);
            payment = { id: Date.now() };
        }

        // 2. Send STK Push via Hotel Supabase Edge Function (LIVE)
        try {
            console.log(`[WiFi M-Pesa] Sending STK Push via Edge Function: ${formattedPhone}, KSh ${amount}`);

            const stkResponse = await fetch(`${MPESA_EDGE_URL}/stkpush`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone: formattedPhone,
                    amount: Math.ceil(amount),
                    accountReference: `WIFI${payment.id}`,
                    transactionDesc: `WiFi: ${packageName}`,
                }),
                signal: AbortSignal.timeout(15000),
            });

            const stkData = await stkResponse.json();
            console.log('[WiFi M-Pesa] Edge Function response:', stkData);

            if (stkData.success && (stkData.checkout_request_id || stkData.CheckoutRequestID)) {
                const checkoutId = stkData.checkout_request_id || stkData.CheckoutRequestID;
                const merchantId = stkData.merchant_request_id || stkData.MerchantRequestID;

                // Update payment record with checkout IDs
                try {
                    const { supabase } = await import('@/lib/supabase');
                    await supabase
                        .from('wifi_payments')
                        .update({
                            jenga_reference: merchantId,
                            jenga_checkout_request_id: checkoutId,
                        })
                        .eq('id', payment.id);
                } catch (e) {
                    console.error('Failed to update reference:', e);
                }

                return NextResponse.json({
                    success: true,
                    paymentId: payment.id,
                    checkoutRequestId: checkoutId,
                    message: 'Payment request sent to your phone. Enter your M-Pesa PIN.',
                });
            } else {
                console.error('STK Push error:', stkData);
                return NextResponse.json({
                    success: false,
                    message: stkData.message || stkData.error || 'Payment request failed. Please try again.',
                    paymentId: payment.id,
                }, { status: 400 });
            }
        } catch (mpesaError: unknown) {
            const msg = mpesaError instanceof Error ? mpesaError.message : 'Unknown error';
            console.error('[WiFi M-Pesa] Edge Function error:', msg);
            return NextResponse.json({
                success: false,
                message: `Payment error: ${msg}`,
                paymentId: payment.id,
            }, { status: 503 });
        }
    } catch (error) {
        console.error('Route error:', error);
        return NextResponse.json(
            { success: false, message: 'Server error. Please try again.' },
            { status: 500 }
        );
    }
}
