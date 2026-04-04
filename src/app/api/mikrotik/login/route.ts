import { NextRequest, NextResponse } from 'next/server';
import { findVoucherByCode, activateVoucher, createWifiSession } from '@/lib/supabase';

// Login to WiFi via voucher code or username/password
// NOTE: We do NOT try to create MikroTik users here (Vercel can't reach local router)
// Instead, the MikroTik sync scheduler creates users automatically every 30s
// This endpoint validates the voucher, activates it, and returns MikroTik login URL
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { code, username, password, mac, ip } = body;

        // Voucher-based login
        if (code) {
            const voucher = await findVoucherByCode(code);

            if (!voucher) {
                return NextResponse.json(
                    { success: false, message: 'Invalid voucher code. Please check and try again.' },
                    { status: 400 }
                );
            }

            if (voucher.status === 'expired') {
                return NextResponse.json(
                    { success: false, message: 'This voucher has expired.' },
                    { status: 400 }
                );
            }

            if (voucher.status === 'revoked') {
                return NextResponse.json(
                    { success: false, message: 'This voucher has been revoked.' },
                    { status: 400 }
                );
            }

            // If voucher is active, check if it has expired by time
            if (voucher.status === 'active' && voucher.expires_at) {
                const expiresAt = new Date(voucher.expires_at).getTime();
                if (Date.now() > expiresAt) {
                    try {
                        const { supabase } = await import('@/lib/supabase');
                        await supabase.from('wifi_vouchers').update({ status: 'expired' }).eq('id', voucher.id);
                        await supabase.from('wifi_sessions').update({ status: 'expired', ended_at: new Date().toISOString() })
                            .eq('voucher_id', voucher.id).eq('status', 'active');
                    } catch { /* best effort */ }

                    return NextResponse.json(
                        { success: false, message: 'Your internet package has expired. Please buy a new package.' },
                        { status: 403 }
                    );
                }
            }

            // If voucher is unused, activate it now
            if (voucher.status === 'unused') {
                await activateVoucher(voucher.id, voucher.duration_hours);
            }

            // Create session record
            try {
                await createWifiSession({
                    voucher_id: voucher.id,
                    voucher_code: voucher.code,
                    username: voucher.username,
                    mac_address: mac,
                    ip_address: ip,
                    package_name: voucher.package_name,
                    duration_hours: voucher.duration_hours,
                });
            } catch (sessionError) {
                console.error('Session creation error:', sessionError);
            }

            // Return credentials + MikroTik login URL
            // The user's browser IS on the local network, so it CAN reach 192.168.88.1
            const mikrotikIp = process.env.MIKROTIK_HOST || '192.168.88.1';
            const loginUrl = `http://${mikrotikIp}/login?username=${encodeURIComponent(voucher.username)}&password=${encodeURIComponent(voucher.password)}&dst=http://www.google.com`;

            return NextResponse.json({
                success: true,
                message: 'Login successful! Connecting...',
                username: voucher.username,
                password: voucher.password,
                mikrotikLoginUrl: loginUrl,
            });
        }

        // Username/password login
        if (username && password) {
            const mikrotikIp = process.env.MIKROTIK_HOST || '192.168.88.1';
            const loginUrl = `http://${mikrotikIp}/login?username=${encodeURIComponent(username)}&password=${encodeURIComponent(password)}&dst=http://www.google.com`;

            return NextResponse.json({
                success: true,
                message: 'Login successful! Connecting...',
                username,
                password,
                mikrotikLoginUrl: loginUrl,
            });
        }

        return NextResponse.json(
            { success: false, message: 'Please provide a voucher code or username/password' },
            { status: 400 }
        );
    } catch (error) {
        console.error('Login error:', error);
        return NextResponse.json(
            { success: false, message: 'Login failed. Please try again.' },
            { status: 500 }
        );
    }
}
