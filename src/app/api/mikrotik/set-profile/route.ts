import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

// Change a hotspot user's speed profile
export async function POST(request: NextRequest) {
    try {
        const body = await request.json();
        const { username, profile } = body;

        if (!username || !profile) {
            return NextResponse.json(
                { success: false, message: 'Username and profile are required' },
                { status: 400 }
            );
        }

        const { getHotspotUsers } = await import('@/lib/mikrotik');

        // Find user by username
        const users = await getHotspotUsers();
        const user = users?.find((u: Record<string, string>) => u.name === username);

        if (!user) {
            return NextResponse.json(
                { success: false, message: `User '${username}' not found on MikroTik` },
                { status: 404 }
            );
        }

        // Update user profile via MikroTik REST API
        const config = {
            host: process.env.MIKROTIK_HOST || '192.168.88.1',
            port: parseInt(process.env.MIKROTIK_PORT || '443'),
            username: process.env.MIKROTIK_USERNAME || 'admin',
            password: process.env.MIKROTIK_PASSWORD || '',
            useSsl: process.env.MIKROTIK_USE_SSL !== 'false',
        };

        const protocol = config.useSsl ? 'https' : 'http';
        const baseUrl = `${protocol}://${config.host}:${config.port}`;
        const auth = 'Basic ' + Buffer.from(`${config.username}:${config.password}`).toString('base64');

        // Build fetch options
        const fetchOptions: Record<string, unknown> = {
            method: 'PATCH',
            headers: {
                'Authorization': auth,
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ profile }),
        };

        if (config.useSsl) {
            try {
                const https = require('https');
                fetchOptions.agent = new https.Agent({ rejectUnauthorized: false });
            } catch { /* edge runtime */ }
        }

        const response = await fetch(
            `${baseUrl}/rest/ip/hotspot/user/${user['.id']}`,
            fetchOptions as RequestInit
        );

        if (!response.ok) {
            const text = await response.text();
            return NextResponse.json(
                { success: false, message: `MikroTik error: ${text}` },
                { status: 500 }
            );
        }

        return NextResponse.json({
            success: true,
            message: `Profile changed to '${profile}' for user '${username}'`,
        });
    } catch (error) {
        console.error('Set profile error:', error);
        return NextResponse.json(
            { success: false, message: 'Failed to change profile', error: String(error) },
            { status: 500 }
        );
    }
}
