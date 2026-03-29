import { NextRequest, NextResponse } from 'next/server';
import { createWifiPayment } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

// Live M-Pesa credentials (direct Safaricom Daraja API)
// .trim() strips any \r\n that PowerShell may have added to env vars
const CONSUMER_KEY = (process.env.MPESA_CONSUMER_KEY || '').trim();
const CONSUMER_SECRET = (process.env.MPESA_CONSUMER_SECRET || '').trim();
const SHORTCODE = (process.env.MPESA_SHORTCODE || '').trim();
const TILL_NUMBER = (process.env.MPESA_TILL_NUMBER || '').trim();
const PASSKEY = (process.env.MPESA_PASSKEY || '').trim();
const CALLBACK_URL = (process.env.MPESA_CALLBACK_URL || '').trim();
const MPESA_ENV = (process.env.MPESA_ENV || '').trim();
const IS_PRODUCTION = MPESA_ENV === 'production';

const BASE_URL = IS_PRODUCTION
    ? 'https://api.safaricom.co.ke'
    : 'https://sandbox.safaricom.co.ke';

// Format phone to 254 format
function formatPhone(phone: string): string {
    const cleaned = phone.replace(/\D/g, '');
    if (cleaned.startsWith('254')) return cleaned;
    if (cleaned.startsWith('0')) return '254' + cleaned.substring(1);
    if (cleaned.startsWith('+254')) return cleaned.substring(1);
    return '254' + cleaned;
}

// Get OAuth token from Safaricom
async function getAccessToken(): Promise<string> {
    const auth = Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString('base64');

    const res = await fetch(`${BASE_URL}/oauth/v1/generate?grant_type=client_credentials`, {
        method: 'GET',
        headers: { 'Authorization': `Basic ${auth}` },
        signal: AbortSignal.timeout(10000),
    });

    if (!res.ok) {
        const errText = await res.text();
        throw new Error(`OAuth failed (${res.status}): ${errText}`);
    }

    const data = await res.json();
    return data.access_token;
}

// Generate STK Push password and timestamp
function generatePassword(): { password: string; timestamp: string } {
    const now = new Date();
    const timestamp = now.getFullYear().toString() +
        String(now.getMonth() + 1).padStart(2, '0') +
        String(now.getDate()).padStart(2, '0') +
        String(now.getHours()).padStart(2, '0') +
        String(now.getMinutes()).padStart(2, '0') +
        String(now.getSeconds()).padStart(2, '0');
    const password = Buffer.from(`${SHORTCODE}${PASSKEY}${timestamp}`).toString('base64');
    return { password, timestamp };
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { phone, amount, packageId, packageName, macAddress, ipAddress } = body;

        if (!phone || !amount || !packageId) {
            return NextResponse.json({ success: false, message: 'Missing required fields' }, { status: 400 });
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

        // 2. Get OAuth token
        console.log(`[WiFi M-Pesa] Getting access token (${IS_PRODUCTION ? 'LIVE' : 'SANDBOX'})...`);
        const accessToken = await getAccessToken();
        console.log('[WiFi M-Pesa] Access token obtained ✓');

        // 3. Send STK Push
        const { password, timestamp } = generatePassword();

        const stkPayload = {
            BusinessShortCode: SHORTCODE,
            Password: password,
            Timestamp: timestamp,
            TransactionType: 'CustomerBuyGoodsOnline',
            Amount: Math.ceil(amount),
            PartyA: formattedPhone,
            PartyB: TILL_NUMBER,
            PhoneNumber: formattedPhone,
            CallBackURL: CALLBACK_URL,
            AccountReference: `WIFI${payment.id}`,
            TransactionDesc: `WiFi: ${packageName}`,
        };

        console.log(`[WiFi M-Pesa] STK Push: ${formattedPhone}, KSh ${amount}, Ref: WIFI${payment.id}`);
        console.log(`[WiFi M-Pesa] Payload:`, JSON.stringify(stkPayload));

        const stkRes = await fetch(`${BASE_URL}/mpesa/stkpush/v1/processrequest`, {
            method: 'POST',
            headers: {
                'Authorization': `Bearer ${accessToken}`,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify(stkPayload),
            signal: AbortSignal.timeout(15000),
        });

        const stkData = await stkRes.json();
        console.log('[WiFi M-Pesa] STK Response:', JSON.stringify(stkData));

        if (stkData.ResponseCode === '0' || stkData.CheckoutRequestID) {
            // Update payment record with checkout IDs
            try {
                const { supabase } = await import('@/lib/supabase');
                await supabase
                    .from('wifi_payments')
                    .update({
                        jenga_reference: stkData.MerchantRequestID,
                        jenga_checkout_request_id: stkData.CheckoutRequestID,
                    })
                    .eq('id', payment.id);
            } catch (e) {
                console.error('Failed to update reference:', e);
            }

            return NextResponse.json({
                success: true,
                paymentId: payment.id,
                checkoutRequestId: stkData.CheckoutRequestID,
                message: 'Payment request sent to your phone. Enter your M-Pesa PIN.',
            });
        } else {
            console.error('[WiFi M-Pesa] STK Push error:', stkData);
            return NextResponse.json({
                success: false,
                message: stkData.errorMessage || stkData.CustomerMessage || stkData.ResponseDescription || `STK failed: ${JSON.stringify(stkData).substring(0, 150)}`,
                paymentId: payment.id,
                rawResponse: stkData,
            }, { status: 400 });
        }
    } catch (error: unknown) {
        const msg = error instanceof Error ? error.message : 'Unknown error';
        console.error('[WiFi M-Pesa] Error:', msg);
        return NextResponse.json({
            success: false,
            message: `Payment error: ${msg}`,
        }, { status: 503 });
    }
}
