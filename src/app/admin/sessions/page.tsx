'use client';

import { useEffect, useState } from 'react';
import { FiUsers, FiXCircle, FiRefreshCw, FiWifi } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { getActiveSessions, endWifiSession, WifiSession } from '@/lib/supabase';

export default function SessionsPage() {
    const [sessions, setSessions] = useState<WifiSession[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => { loadSessions(); }, []);

    const loadSessions = async () => {
        setLoading(true);
        try {
            const data = await getActiveSessions();
            setSessions(data);
        } catch { console.error('Failed to load sessions'); }
        finally { setLoading(false); }
    };

    const handleDisconnect = async (session: WifiSession) => {
        if (!confirm(`Disconnect ${session.username}?`)) return;
        try {
            await endWifiSession(session.id);
            try {
                await fetch('/api/mikrotik/remove-user', {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json' },
                    body: JSON.stringify({ username: session.username }),
                });
            } catch { /* MikroTik might not be reachable */ }
            toast.success('User disconnected');
            loadSessions();
        } catch { toast.error('Failed to disconnect'); }
    };

    const getTimeRemaining = (expiresAt: string) => {
        const diff = new Date(expiresAt).getTime() - Date.now();
        if (diff <= 0) return 'Expired';
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        if (hours > 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
        return `${hours}h ${mins}m`;
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-gradient-to-br from-purple-500 to-violet-600 rounded-xl flex items-center justify-center shadow-md shadow-purple-500/20">
                        <FiUsers className="text-white" size={20} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Active Sessions</h1>
                        <p className="text-sm text-gray-500">{sessions.length} active connections</p>
                    </div>
                </div>
                <button onClick={loadSessions} className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50 shadow-sm">
                    <FiRefreshCw size={14} /> Refresh
                </button>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex items-center justify-center py-16">
                        <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
                    </div>
                ) : sessions.length === 0 ? (
                    <div className="text-center py-16 text-gray-400">
                        <FiWifi size={40} className="mx-auto mb-3 opacity-50" />
                        <p className="font-medium">No active sessions</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-gray-50">
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">User</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Package</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Started</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Time Left</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">MAC</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {sessions.map((s) => (
                                    <tr key={s.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-6 py-4 font-mono text-sm font-medium text-gray-800">{s.username}</td>
                                        <td className="px-6 py-4 text-sm text-gray-700">{s.package_name}</td>
                                        <td className="px-6 py-4 text-xs text-gray-500">{new Date(s.started_at).toLocaleString('en-KE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}</td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                                                getTimeRemaining(s.expires_at) === 'Expired'
                                                    ? 'bg-red-50 text-red-700 border border-red-200'
                                                    : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                            }`}>
                                                {getTimeRemaining(s.expires_at)}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 font-mono text-xs text-gray-400">{s.mac_address || '-'}</td>
                                        <td className="px-6 py-4">
                                            <button onClick={() => handleDisconnect(s)} className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs font-medium hover:bg-red-100 border border-red-100 transition-all">
                                                <FiXCircle size={12} /> Disconnect
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
