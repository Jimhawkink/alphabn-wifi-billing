import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    const CONSUMER_KEY = process.env.MPESA_CONSUMER_KEY || '';
    const CONSUMER_SECRET = process.env.MPESA_CONSUMER_SECRET || '';
    const SHORTCODE = process.env.MPESA_SHORTCODE || '';
    const MPESA_ENV = process.env.MPESA_ENV || 'not set';

    const results: Record<string, unknown> = {
        env: MPESA_ENV,
        shortcode: SHORTCODE,
        keyPresent: !!CONSUMER_KEY,
        keyFirst4: CONSUMER_KEY.substring(0, 4) + '...',
        secretPresent: !!CONSUMER_SECRET,
        secretLength: CONSUMER_SECRET.length,
    };

    // Test PRODUCTION OAuth
    try {
        const auth = Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString('base64');
        const res = await fetch('https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials', {
            method: 'GET',
            headers: { 'Authorization': `Basic ${auth}` },
            signal: AbortSignal.timeout(10000),
        });
        const body = await res.text();
        results.production = { status: res.status, body: body.substring(0, 200) };
    } catch (e: unknown) {
        results.production = { error: e instanceof Error ? e.message : 'unknown' };
    }

    // Test SANDBOX OAuth
    try {
        const auth = Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString('base64');
        const res = await fetch('https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials', {
            method: 'GET',
            headers: { 'Authorization': `Basic ${auth}` },
            signal: AbortSignal.timeout(10000),
        });
        const body = await res.text();
        results.sandbox = { status: res.status, body: body.substring(0, 200) };
    } catch (e: unknown) {
        results.sandbox = { error: e instanceof Error ? e.message : 'unknown' };
    }

    return NextResponse.json(results);
}
