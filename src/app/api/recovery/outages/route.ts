import { NextRequest, NextResponse } from 'next/server';
import { supabase } from '@/lib/supabase';

export const dynamic = 'force-dynamic';

export async function GET() {
    const { data, error } = await supabase
        .from('wifi_outage_events')
        .select('*')
        .order('created_at', { ascending: false })
        .limit(100);

    if (error) {
        return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json({ outages: data || [] });
}

export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const title = String(body?.title || '').trim();
        const reason = String(body?.reason || '').trim();
        const startsAt = body?.starts_at ? new Date(body.starts_at) : null;
        const endsAt = body?.ends_at ? new Date(body.ends_at) : null;
        const createdBy = String(body?.created_by || 'admin').trim();

        if (!title || !startsAt || Number.isNaN(startsAt.getTime())) {
            return NextResponse.json({ error: 'title and valid starts_at are required' }, { status: 400 });
        }
        if (endsAt && Number.isNaN(endsAt.getTime())) {
            return NextResponse.json({ error: 'ends_at must be a valid date' }, { status: 400 });
        }
        if (endsAt && endsAt.getTime() <= startsAt.getTime()) {
            return NextResponse.json({ error: 'ends_at must be later than starts_at' }, { status: 400 });
        }

        const { data, error } = await supabase
            .from('wifi_outage_events')
            .insert({
                title,
                reason: reason || null,
                starts_at: startsAt.toISOString(),
                ends_at: endsAt?.toISOString() || null,
                status: endsAt ? 'resolved' : 'open',
                resolved_at: endsAt?.toISOString() || null,
                created_by: createdBy || 'admin',
            })
            .select('*')
            .single();

        if (error) {
            return NextResponse.json({ error: error.message }, { status: 500 });
        }

        return NextResponse.json({ outage: data }, { status: 201 });
    } catch (error) {
        return NextResponse.json({ error: String(error) }, { status: 500 });
    }
}
