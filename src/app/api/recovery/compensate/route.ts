import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

type VoucherRow = {
    id: number;
    code: string;
    status: 'unused' | 'active' | 'expired' | 'revoked';
    duration_hours: number;
    activated_at: string | null;
    expires_at: string | null;
    payment_id: number | null;
    compensated_hours?: number;
    wifi_payments?: { id: number; phone_number: string; status: string } | null;
};

function calcOverlapHours(startA: Date, endA: Date, startB: Date, endB: Date): number {
    const overlapStart = Math.max(startA.getTime(), startB.getTime());
    const overlapEnd = Math.min(endA.getTime(), endB.getTime());
    if (overlapEnd <= overlapStart) return 0;
    return (overlapEnd - overlapStart) / (1000 * 60 * 60);
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const voucherCode = String(body?.voucher_code || '').trim().toUpperCase();
        const outageId = Number(body?.outage_id || 0);
        const requestedHours = Number(body?.requested_hours || 0);
        const reason = String(body?.reason || 'Outage compensation').trim();
        const adminNote = String(body?.admin_note || '').trim();
        const createdBy = String(body?.created_by || 'admin').trim();

        if (!voucherCode || !outageId || requestedHours <= 0) {
            return NextResponse.json({ error: 'voucher_code, outage_id and requested_hours are required' }, { status: 400 });
        }

        const { data: outage, error: outageErr } = await supabase
            .from('wifi_outage_events')
            .select('*')
            .eq('id', outageId)
            .single();
        if (outageErr || !outage) {
            return NextResponse.json({ error: 'Outage event not found' }, { status: 404 });
        }
        if (!outage.ends_at) {
            return NextResponse.json({ error: 'Outage must be resolved before compensation' }, { status: 400 });
        }

        const { data: voucher, error: voucherErr } = await supabase
            .from('wifi_vouchers')
            .select('id, code, status, duration_hours, activated_at, expires_at, payment_id, compensated_hours, wifi_payments(id, phone_number, status)')
            .eq('code', voucherCode)
            .single();
        if (voucherErr || !voucher) {
            return NextResponse.json({ error: 'Voucher not found' }, { status: 404 });
        }

        const v = voucher as unknown as VoucherRow;
        if (v.status === 'revoked' || v.status === 'unused') {
            return NextResponse.json({ error: `Voucher status ${v.status} is not eligible for compensation` }, { status: 400 });
        }
        if (!v.wifi_payments || v.wifi_payments.status !== 'completed') {
            return NextResponse.json({ error: 'Only completed paid vouchers are eligible' }, { status: 400 });
        }

        const { data: existingByOutage } = await supabase
            .from('wifi_compensation_ledger')
            .select('id')
            .eq('outage_id', outageId)
            .eq('voucher_id', v.id)
            .limit(1);
        if (existingByOutage && existingByOutage.length > 0) {
            return NextResponse.json({ error: 'This voucher already compensated for selected outage' }, { status: 409 });
        }

        const now = new Date();
        const outageStart = new Date(outage.starts_at);
        const outageEnd = new Date(outage.ends_at);
        const voucherActivated = v.activated_at
            ? new Date(v.activated_at)
            : new Date(v.expires_at ? (new Date(v.expires_at).getTime() - v.duration_hours * 3600000) : now.getTime() - v.duration_hours * 3600000);
        const voucherEnd = new Date(v.expires_at || now.toISOString());
        const overlapHours = calcOverlapHours(voucherActivated, voucherEnd, outageStart, outageEnd);

        const perVoucherMax = Math.min(24, Math.max(2, Math.floor(v.duration_hours * 0.5)));
        const alreadyCredited = Number(v.compensated_hours || 0);
        const remainingCap = Math.max(0, perVoucherMax - alreadyCredited);
        const expiredAgoHours = v.expires_at
            ? (now.getTime() - new Date(v.expires_at).getTime()) / (1000 * 60 * 60)
            : Number.POSITIVE_INFINITY;
        const qualifiesManualRecovery = (
            v.status === 'expired'
            && expiredAgoHours >= 0
            && expiredAgoHours <= 7 * 24
        );
        const manualRecoveryMax = Math.min(12, Math.max(1, Math.floor(v.duration_hours * 0.25)));
        const overlapLimitedHours = Math.min(requestedHours, overlapHours, remainingCap);
        const manualLimitedHours = qualifiesManualRecovery
            ? Math.min(requestedHours, manualRecoveryMax, remainingCap)
            : 0;
        const effectiveHours = Math.max(0, overlapLimitedHours, manualLimitedHours);

        if (effectiveHours < 0.25) {
            return NextResponse.json({
                error: 'No eligible recovery hours left. Voucher may be outside outage window and not within manual recovery period.',
                overlap_hours: overlapHours,
                cap_remaining_hours: remainingCap,
                manual_recovery_eligible: qualifiesManualRecovery,
            }, { status: 400 });
        }

        const extensionMs = Math.round(effectiveHours * 3600000);
        const baseExpiry = v.expires_at ? new Date(v.expires_at) : now;
        const newExpiry = new Date(Math.max(baseExpiry.getTime(), now.getTime()) + extensionMs).toISOString();

        const idempotencyKey = `${outageId}:${v.id}:${Math.round(effectiveHours * 100)}`;

        const { error: ledgerErr } = await supabase
            .from('wifi_compensation_ledger')
            .insert({
                outage_id: outageId,
                voucher_id: v.id,
                payment_id: v.payment_id,
                phone_number: v.wifi_payments.phone_number,
                compensation_type: 'extend',
                requested_hours: requestedHours,
                granted_hours: effectiveHours,
                reason,
                admin_note: adminNote || null,
                idempotency_key: idempotencyKey,
                created_by: createdBy || 'admin',
            });
        if (ledgerErr) {
            return NextResponse.json({ error: ledgerErr.message }, { status: 500 });
        }

        const nextStatus = v.status === 'expired' ? 'active' : v.status;
        const { data: updated, error: updateErr } = await supabase
            .from('wifi_vouchers')
            .update({
                expires_at: newExpiry,
                status: nextStatus,
                compensated_hours: alreadyCredited + effectiveHours,
                last_compensated_at: now.toISOString(),
                mikrotik_synced: false,  // Force re-sync so MikroTik recreates the user with new time
            })
            .eq('id', v.id)
            .select('id, code, status, expires_at, compensated_hours')
            .single();
        if (updateErr) {
            return NextResponse.json({ error: updateErr.message }, { status: 500 });
        }

        return NextResponse.json({
            success: true,
            voucher: updated,
            granted_hours: effectiveHours,
            overlap_hours: overlapHours,
            cap_remaining_hours: Math.max(0, remainingCap - effectiveHours),
            used_manual_recovery: overlapLimitedHours < 0.25 && manualLimitedHours > 0,
        });
    } catch (error) {
        return NextResponse.json({ error: String(error) }, { status: 500 });
    }
}
