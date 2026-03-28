import { NextResponse } from 'next/server';
import { getActiveHotspotUsers, getHotspotUsers } from '@/lib/mikrotik';

export const dynamic = 'force-dynamic';

// Get live traffic data from MikroTik
export async function GET() {
    try {
        let activeUsers: Record<string, unknown>[] = [];
        let allUsers: Record<string, unknown>[] = [];
        let mikrotikReachable = true;

        try {
            [activeUsers, allUsers] = await Promise.all([
                getActiveHotspotUsers(),
                getHotspotUsers(),
            ]);
        } catch (err) {
            mikrotikReachable = false;
            console.warn('MikroTik not reachable:', err);
        }

        // Format active users with traffic info
        const formattedActive = (activeUsers || []).map((u: Record<string, unknown>) => ({
            id: u['.id'] || '',
            user: u['user'] || '',
            address: u['address'] || '',
            macAddress: u['mac-address'] || '',
            uptime: u['uptime'] || '0s',
            bytesIn: parseInt(String(u['bytes-in'] || '0')),
            bytesOut: parseInt(String(u['bytes-out'] || '0')),
            packetsIn: parseInt(String(u['packets-in'] || '0')),
            packetsOut: parseInt(String(u['packets-out'] || '0')),
            idleTime: u['idle-time'] || '0s',
            server: u['server'] || '',
            sessionId: u['.id'] || '',
        }));

        // Total bandwidth
        const totalBytesIn = formattedActive.reduce((sum, u) => sum + u.bytesIn, 0);
        const totalBytesOut = formattedActive.reduce((sum, u) => sum + u.bytesOut, 0);

        return NextResponse.json({
            success: true,
            mikrotikReachable,
            activeUsers: formattedActive,
            totalRegisteredUsers: allUsers?.length || 0,
            totalActiveUsers: formattedActive.length,
            totalBytesIn,
            totalBytesOut,
            checkedAt: new Date().toISOString(),
        });
    } catch (error) {
        console.error('Traffic API error:', error);
        return NextResponse.json(
            { success: false, message: 'Failed to fetch traffic data', error: String(error) },
            { status: 500 }
        );
    }
}
