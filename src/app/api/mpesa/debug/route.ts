import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET() {
    const CONSUMER_KEY = (process.env.MPESA_CONSUMER_KEY || '').trim();
    const CONSUMER_SECRET = (process.env.MPESA_CONSUMER_SECRET || '').trim();
    const SHORTCODE = (process.env.MPESA_SHORTCODE || '').trim();
    const MPESA_ENV = (process.env.MPESA_ENV || '').trim();

    const results: Record<string, unknown> = {
        env: MPESA_ENV,
        shortcode: SHORTCODE,
        keyPresent: !!CONSUMER_KEY,
        keyLength: CONSUMER_KEY.length,
        keyFirst6: CONSUMER_KEY.substring(0, 6) + '...',
        secretPresent: !!CONSUMER_SECRET,
        secretLength: CONSUMER_SECRET.length,
    };

    const auth = Buffer.from(`${CONSUMER_KEY}:${CONSUMER_SECRET}`).toString('base64');

    // Test PRODUCTION OAuth
    try {
        const res = await fetch('https://api.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials', {
            method: 'GET',
            headers: { 'Authorization': `Basic ${auth}` },
            signal: AbortSignal.timeout(15000),
        });
        const body = await res.text();
        results.production = { status: res.status, body: body.substring(0, 300) };
    } catch (e: unknown) {
        results.production = { error: e instanceof Error ? e.message : String(e) };
    }

    // Test SANDBOX OAuth
    try {
        const res = await fetch('https://sandbox.safaricom.co.ke/oauth/v1/generate?grant_type=client_credentials', {
            method: 'GET',
            headers: { 'Authorization': `Basic ${auth}` },
            signal: AbortSignal.timeout(15000),
        });
        const body = await res.text();
        results.sandbox = { status: res.status, body: body.substring(0, 300) };
    } catch (e: unknown) {
        results.sandbox = { error: e instanceof Error ? e.message : String(e) };
    }

    return NextResponse.json(results);
}
