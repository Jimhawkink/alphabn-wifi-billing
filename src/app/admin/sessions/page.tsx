'use client';

import { useEffect, useState, useCallback } from 'react';
import { FiUsers, FiXCircle, FiRefreshCw, FiWifi, FiClock, FiZap, FiPhone, FiActivity } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { getActiveVoucherSessions, revokeVoucherSession, ActiveVoucherSession } from '@/lib/supabase';

export default function SessionsPage() {
    const [sessions, setSessions] = useState<ActiveVoucherSession[]>([]);
    const [loading, setLoading] = useState(true);

    const loadSessions = useCallback(async () => {
        setLoading(true);
        try {
            const data = await getActiveVoucherSessions();
            setSessions(data);
        } catch (err) {
            console.error('Failed to load sessions', err);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => { loadSessions(); }, [loadSessions]);

    // Auto-refresh every 30 seconds
    useEffect(() => {
        const interval = setInterval(() => {
            getActiveVoucherSessions().then(setSessions).catch(console.error);
        }, 30000);
        return () => clearInterval(interval);
    }, []);

    const handleDisconnect = async (session: ActiveVoucherSession) => {
        if (!confirm(`Disconnect and revoke voucher ${session.code}?`)) return;
        try {
            await revokeVoucherSession(session.id);
            toast.success('Voucher revoked — user will be disconnected on next MikroTik sync');
            loadSessions();
        } catch {
            toast.error('Failed to revoke voucher');
        }
    };

    const getTimeRemaining = (expiresAt: string) => {
        const diff = new Date(expiresAt).getTime() - Date.now();
        if (diff <= 0) return { label: 'Expired', percent: 0, expired: true };
        const totalMs = diff;
        const days = Math.floor(totalMs / (1000 * 60 * 60 * 24));
        const hours = Math.floor((totalMs % (1000 * 60 * 60 * 24)) / (1000 * 60 * 60));
        const mins = Math.floor((totalMs % (1000 * 60 * 60)) / (1000 * 60));

        let label = '';
        if (days > 0) label = `${days}d ${hours}h`;
        else if (hours > 0) label = `${hours}h ${mins}m`;
        else label = `${mins}m`;

        return { label, percent: 100, expired: false };
    };

    const getUptime = (activatedAt: string) => {
        const diff = Date.now() - new Date(activatedAt).getTime();
        const hours = Math.floor(diff / (1000 * 60 * 60));
        const mins = Math.floor((diff % (1000 * 60 * 60)) / (1000 * 60));
        if (hours > 24) return `${Math.floor(hours / 24)}d ${hours % 24}h`;
        if (hours > 0) return `${hours}h ${mins}m`;
        return `${mins}m`;
    };

    const activeSessions = sessions.filter(s => {
        const diff = new Date(s.expires_at).getTime() - Date.now();
        return diff > 0;
    });
    const expiredSessions = sessions.filter(s => {
        const diff = new Date(s.expires_at).getTime() - Date.now();
        return diff <= 0;
    });

    return (
        <div>
            {/* Header */}
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-gradient-to-br from-purple-500 to-violet-600 rounded-xl flex items-center justify-center shadow-md shadow-purple-500/20">
                        <FiUsers className="text-white" size={20} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Active Sessions</h1>
                        <p className="text-sm text-gray-500">{activeSessions.length} active · {expiredSessions.length} expired</p>
                    </div>
                </div>
                <button
                    onClick={loadSessions}
                    className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50 shadow-sm transition-all"
                >
                    <FiRefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 bg-emerald-50 rounded-xl flex items-center justify-center">
                            <FiWifi className="text-emerald-600" size={18} />
                        </div>
                        <p className="text-sm font-medium text-gray-500">Active Now</p>
                    </div>
                    <p className="text-3xl font-bold text-gray-900">{activeSessions.length}</p>
                    <p className="text-xs text-gray-400 mt-1">Connected users</p>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 bg-red-50 rounded-xl flex items-center justify-center">
                            <FiClock className="text-red-500" size={18} />
                        </div>
                        <p className="text-sm font-medium text-gray-500">Expired</p>
                    </div>
                    <p className="text-3xl font-bold text-gray-900">{expiredSessions.length}</p>
                    <p className="text-xs text-gray-400 mt-1">Sessions ended</p>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 bg-blue-50 rounded-xl flex items-center justify-center">
                            <FiPhone className="text-blue-600" size={18} />
                        </div>
                        <p className="text-sm font-medium text-gray-500">Unique Phones</p>
                    </div>
                    <p className="text-3xl font-bold text-gray-900">
                        {new Set(sessions.filter(s => s.phone_number).map(s => s.phone_number)).size}
                    </p>
                    <p className="text-xs text-gray-400 mt-1">Distinct numbers</p>
                </div>

                <div className="bg-white rounded-2xl border border-gray-200 p-5 shadow-sm">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 bg-amber-50 rounded-xl flex items-center justify-center">
                            <FiZap className="text-amber-600" size={18} />
                        </div>
                        <p className="text-sm font-medium text-gray-500">Total Sessions</p>
                    </div>
                    <p className="text-3xl font-bold text-gray-900">{sessions.length}</p>
                    <p className="text-xs text-gray-400 mt-1">Active + Expired</p>
                </div>
            </div>

            {/* Sessions Table */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center gap-2">
                    <FiActivity size={16} className="text-purple-600" />
                    <h2 className="text-sm font-semibold text-gray-700">Session Details</h2>
                    <span className="ml-auto text-xs text-gray-400">Auto-refreshes every 30s</span>
                </div>

                {loading ? (
                    <div className="flex items-center justify-center py-16">
                        <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
                    </div>
                ) : sessions.length === 0 ? (
                    <div className="text-center py-16 text-gray-400">
                        <FiWifi size={40} className="mx-auto mb-3 opacity-50" />
                        <p className="font-medium">No active sessions</p>
                        <p className="text-sm mt-1">Sessions will appear when users connect</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-gray-50/80">
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Voucher</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Phone</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Package</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Speed</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Uptime</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Time Left</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Started</th>
                                    <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {sessions.map((s) => {
                                    const remaining = getTimeRemaining(s.expires_at);
                                    return (
                                        <tr key={s.id} className="hover:bg-gray-50/50 transition-colors">
                                            {/* Status */}
                                            <td className="px-5 py-4">
                                                <div className="flex items-center gap-2">
                                                    <div className={`w-2.5 h-2.5 rounded-full ${remaining.expired ? 'bg-red-400' : 'bg-emerald-400 animate-pulse'}`} />
                                                    <span className={`text-xs font-semibold ${remaining.expired ? 'text-red-600' : 'text-emerald-600'}`}>
                                                        {remaining.expired ? 'Expired' : 'Online'}
                                                    </span>
                                                </div>
                                            </td>

                                            {/* Voucher Code */}
                                            <td className="px-5 py-4">
                                                <span className="font-mono text-sm font-bold text-gray-800">{s.code}</span>
                                            </td>

                                            {/* Phone */}
                                            <td className="px-5 py-4">
                                                <span className="text-sm text-gray-700">
                                                    {s.phone_number || <span className="text-gray-300 italic">N/A</span>}
                                                </span>
                                            </td>

                                            {/* Package */}
                                            <td className="px-5 py-4">
                                                <span className="inline-flex items-center px-2.5 py-1 rounded-lg text-xs font-semibold bg-purple-50 text-purple-700 border border-purple-100">
                                                    {s.package_name}
                                                </span>
                                            </td>

                                            {/* Speed */}
                                            <td className="px-5 py-4">
                                                <span className="inline-flex items-center gap-1 text-xs font-medium text-blue-600">
                                                    <FiZap size={11} />
                                                    {s.speed_limit || 'Unlimited'}
                                                </span>
                                            </td>

                                            {/* Uptime */}
                                            <td className="px-5 py-4">
                                                <span className="text-sm font-medium text-gray-600">
                                                    {getUptime(s.activated_at)}
                                                </span>
                                            </td>

                                            {/* Time Remaining */}
                                            <td className="px-5 py-4">
                                                <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                                                    remaining.expired
                                                        ? 'bg-red-50 text-red-700 border border-red-200'
                                                        : 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                                                }`}>
                                                    <FiClock size={10} className="mr-1" />
                                                    {remaining.label}
                                                </span>
                                            </td>

                                            {/* Started */}
                                            <td className="px-5 py-4 text-xs text-gray-500">
                                                {new Date(s.activated_at).toLocaleString('en-KE', {
                                                    day: '2-digit', month: 'short',
                                                    hour: '2-digit', minute: '2-digit',
                                                })}
                                            </td>

                                            {/* Actions */}
                                            <td className="px-5 py-4">
                                                {!remaining.expired && (
                                                    <button
                                                        onClick={() => handleDisconnect(s)}
                                                        className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs font-medium hover:bg-red-100 border border-red-100 transition-all"
                                                    >
                                                        <FiXCircle size={12} /> Revoke
                                                    </button>
                                                )}
                                            </td>
                                        </tr>
                                    );
                                })}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>
        </div>
    );
}
