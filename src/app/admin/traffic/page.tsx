'use client';

import { useEffect, useState, useCallback } from 'react';
import {
    FiActivity, FiRefreshCw, FiWifi, FiXCircle, FiDownload,
    FiUpload, FiUsers, FiClock, FiAlertCircle, FiZap
} from 'react-icons/fi';
import toast from 'react-hot-toast';

interface ActiveUser {
    id: string;
    user: string;
    address: string;
    macAddress: string;
    uptime: string;
    bytesIn: number;
    bytesOut: number;
    packetsIn: number;
    packetsOut: number;
    idleTime: string;
    server: string;
    sessionId: string;
}

interface TrafficData {
    success: boolean;
    mikrotikReachable: boolean;
    activeUsers: ActiveUser[];
    totalRegisteredUsers: number;
    totalActiveUsers: number;
    totalBytesIn: number;
    totalBytesOut: number;
    checkedAt: string;
}

export default function TrafficPage() {
    const [traffic, setTraffic] = useState<TrafficData | null>(null);
    const [loading, setLoading] = useState(true);
    const [disconnecting, setDisconnecting] = useState<string | null>(null);
    const [changingProfile, setChangingProfile] = useState<string | null>(null);
    const [autoRefresh, setAutoRefresh] = useState(true);

    const loadTraffic = useCallback(async () => {
        try {
            const res = await fetch('/api/mikrotik/traffic');
            const data = await res.json();
            setTraffic(data);
        } catch {
            console.error('Failed to load traffic');
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        loadTraffic();
    }, [loadTraffic]);

    useEffect(() => {
        if (!autoRefresh) return;
        const interval = setInterval(loadTraffic, 10000); // 10 seconds
        return () => clearInterval(interval);
    }, [autoRefresh, loadTraffic]);

    const formatBytes = (bytes: number): string => {
        if (bytes === 0) return '0 B';
        const k = 1024;
        const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
    };

    const handleDisconnect = async (user: ActiveUser) => {
        if (!confirm(`Disconnect user "${user.user}" (${user.address})?`)) return;
        setDisconnecting(user.sessionId);
        try {
            const res = await fetch('/api/mikrotik/remove-user', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: user.user }),
            });
            const data = await res.json();
            if (data.success !== false) {
                toast.success(`Disconnected ${user.user}`);
                loadTraffic();
            } else {
                toast.error(data.message || 'Failed to disconnect');
            }
        } catch {
            toast.error('Connection error');
        } finally {
            setDisconnecting(null);
        }
    };

    const handleChangeProfile = async (user: ActiveUser, profile: string) => {
        setChangingProfile(user.sessionId);
        try {
            const res = await fetch('/api/mikrotik/set-profile', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username: user.user, profile }),
            });
            const data = await res.json();
            if (data.success) {
                toast.success(`Speed changed for ${user.user}`);
            } else {
                toast.error(data.message || 'Failed to change speed');
            }
        } catch {
            toast.error('Connection error');
        } finally {
            setChangingProfile(null);
        }
    };

    const handleExpireSessions = async () => {
        try {
            const res = await fetch('/api/cron/expire-sessions');
            const data = await res.json();
            if (data.expiredSessions > 0) {
                toast.success(`Expired ${data.expiredSessions} sessions, disconnected ${data.disconnectedUsers} users`);
            } else {
                toast.success('No expired sessions found');
            }
            loadTraffic();
        } catch {
            toast.error('Failed to run expiry check');
        }
    };

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="spinner !w-10 !h-10"></div>
            </div>
        );
    }

    return (
        <div>
            {/* Header */}
            <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 bg-gradient-to-br from-orange-500/20 to-red-500/20 rounded-xl flex items-center justify-center">
                        <FiActivity className="text-orange-400" size={20} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-white">Traffic Management</h1>
                        <p className="text-sm text-slate-400">
                            {traffic?.mikrotikReachable
                                ? `Live from MikroTik • ${traffic.totalActiveUsers} active users`
                                : '⚠️ MikroTik not reachable'
                            }
                        </p>
                    </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    {/* Auto refresh toggle */}
                    <label className="flex items-center gap-2 px-3 py-2 bg-dark-surface border border-dark-border rounded-xl text-sm text-slate-300 cursor-pointer">
                        <input
                            type="checkbox"
                            checked={autoRefresh}
                            onChange={(e) => setAutoRefresh(e.target.checked)}
                            className="rounded"
                        />
                        Auto (10s)
                    </label>
                    {/* Manual expire */}
                    <button
                        onClick={handleExpireSessions}
                        className="flex items-center gap-1.5 px-4 py-2 bg-red-500/10 text-red-400 rounded-xl text-sm hover:bg-red-500/20 transition-all"
                    >
                        <FiAlertCircle size={14} /> Expire Now
                    </button>
                    {/* Refresh */}
                    <button
                        onClick={loadTraffic}
                        className="flex items-center gap-1.5 px-4 py-2 bg-dark-surface border border-dark-border text-slate-300 rounded-xl text-sm hover:bg-dark-hover transition-all"
                    >
                        <FiRefreshCw size={14} /> Refresh
                    </button>
                </div>
            </div>

            {/* Stats Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                <div className="stat-card">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 bg-emerald-400/10 rounded-xl flex items-center justify-center">
                            <FiUsers className="text-emerald-400" size={20} />
                        </div>
                    </div>
                    <p className="text-2xl font-bold text-white">{traffic?.totalActiveUsers || 0}</p>
                    <p className="text-slate-400 text-xs mt-1">Active Users</p>
                </div>

                <div className="stat-card">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 bg-blue-400/10 rounded-xl flex items-center justify-center">
                            <FiWifi className="text-blue-400" size={20} />
                        </div>
                    </div>
                    <p className="text-2xl font-bold text-white">{traffic?.totalRegisteredUsers || 0}</p>
                    <p className="text-slate-400 text-xs mt-1">Registered Users</p>
                </div>

                <div className="stat-card">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 bg-cyan-400/10 rounded-xl flex items-center justify-center">
                            <FiDownload className="text-cyan-400" size={20} />
                        </div>
                    </div>
                    <p className="text-2xl font-bold text-white">{formatBytes(traffic?.totalBytesIn || 0)}</p>
                    <p className="text-slate-400 text-xs mt-1">Total Download</p>
                </div>

                <div className="stat-card">
                    <div className="flex items-center gap-3 mb-3">
                        <div className="w-10 h-10 bg-purple-400/10 rounded-xl flex items-center justify-center">
                            <FiUpload className="text-purple-400" size={20} />
                        </div>
                    </div>
                    <p className="text-2xl font-bold text-white">{formatBytes(traffic?.totalBytesOut || 0)}</p>
                    <p className="text-slate-400 text-xs mt-1">Total Upload</p>
                </div>
            </div>

            {/* Connection Status Banner */}
            {traffic && !traffic.mikrotikReachable && (
                <div className="mb-6 p-4 bg-yellow-500/10 border border-yellow-500/20 rounded-xl flex items-center gap-3">
                    <FiAlertCircle className="text-yellow-400 flex-shrink-0" size={20} />
                    <div>
                        <p className="text-yellow-300 text-sm font-semibold">MikroTik Router Not Reachable</p>
                        <p className="text-yellow-400/70 text-xs">Check router IP, port, and credentials in Settings. Ensure the REST API is enabled.</p>
                    </div>
                </div>
            )}

            {/* Active Users Table */}
            <div className="glass-card overflow-hidden">
                <div className="p-4 border-b border-dark-border flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-white flex items-center gap-2">
                        <FiZap className="text-orange-400" size={18} />
                        Active Hotspot Users
                    </h2>
                    {traffic?.checkedAt && (
                        <span className="text-xs text-slate-500 flex items-center gap-1">
                            <FiClock size={11} />
                            {new Date(traffic.checkedAt).toLocaleTimeString('en-KE')}
                        </span>
                    )}
                </div>

                {!traffic?.activeUsers?.length ? (
                    <div className="text-center py-16 text-slate-500">
                        <FiWifi size={40} className="mx-auto mb-3 opacity-50" />
                        <p>No active hotspot users</p>
                        <p className="text-xs mt-1">Users will appear here when connected via MikroTik hotspot</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="data-table">
                            <thead>
                                <tr>
                                    <th>User</th>
                                    <th>IP Address</th>
                                    <th>MAC</th>
                                    <th>Uptime</th>
                                    <th>
                                        <span className="flex items-center gap-1"><FiDownload size={11} /> Download</span>
                                    </th>
                                    <th>
                                        <span className="flex items-center gap-1"><FiUpload size={11} /> Upload</span>
                                    </th>
                                    <th>Speed Profile</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                {traffic.activeUsers.map((user) => (
                                    <tr key={user.sessionId}>
                                        <td className="font-mono text-sm font-medium text-white">{user.user}</td>
                                        <td className="font-mono text-sm text-slate-300">{user.address}</td>
                                        <td className="font-mono text-xs text-slate-400">{user.macAddress || '-'}</td>
                                        <td>
                                            <span className="badge badge-success">{user.uptime}</span>
                                        </td>
                                        <td className="text-cyan-400 font-semibold text-sm">{formatBytes(user.bytesIn)}</td>
                                        <td className="text-purple-400 font-semibold text-sm">{formatBytes(user.bytesOut)}</td>
                                        <td>
                                            <select
                                                onChange={(e) => {
                                                    if (e.target.value) handleChangeProfile(user, e.target.value);
                                                }}
                                                disabled={changingProfile === user.sessionId}
                                                className="bg-dark-surface border border-dark-border rounded-lg px-2 py-1 text-xs text-slate-300 outline-none focus:border-emerald-500"
                                                defaultValue=""
                                            >
                                                <option value="" disabled>Change speed...</option>
                                                <option value="wifi-3h">3H (5M/5M)</option>
                                                <option value="wifi-12h">12H (5M/5M)</option>
                                                <option value="wifi-24h">24H (5M/5M)</option>
                                                <option value="wifi-2d">2D (5M/5M)</option>
                                                <option value="wifi-1w">1W (10M/10M)</option>
                                                <option value="wifi-1m">1M (10M/10M)</option>
                                                <option value="default">Default</option>
                                            </select>
                                        </td>
                                        <td>
                                            <button
                                                onClick={() => handleDisconnect(user)}
                                                disabled={disconnecting === user.sessionId}
                                                className="flex items-center gap-1 px-3 py-1.5 bg-red-500/10 text-red-400 rounded-lg text-xs hover:bg-red-500/20 disabled:opacity-50 transition-all"
                                            >
                                                {disconnecting === user.sessionId ? (
                                                    <div className="spinner !w-3 !h-3 !border-red-400 !border-t-transparent" />
                                                ) : (
                                                    <FiXCircle size={12} />
                                                )}
                                                Disconnect
                                            </button>
                                        </td>
                                    </tr>
                                ))}
                            </tbody>
                        </table>
                    </div>
                )}
            </div>

            {/* Bandwidth Summary */}
            {traffic?.activeUsers && traffic.activeUsers.length > 0 && (
                <div className="mt-6 glass-card p-6">
                    <h3 className="text-white font-semibold mb-4 flex items-center gap-2">
                        <FiActivity className="text-orange-400" size={16} />
                        Bandwidth per User
                    </h3>
                    <div className="space-y-3">
                        {traffic.activeUsers
                            .sort((a, b) => (b.bytesIn + b.bytesOut) - (a.bytesIn + a.bytesOut))
                            .map((user) => {
                                const totalBytes = user.bytesIn + user.bytesOut;
                                const maxBytes = Math.max(...traffic.activeUsers.map(u => u.bytesIn + u.bytesOut));
                                const percentage = maxBytes > 0 ? (totalBytes / maxBytes) * 100 : 0;

                                return (
                                    <div key={user.sessionId} className="flex items-center gap-4">
                                        <div className="w-32 text-sm font-mono text-slate-300 truncate flex-shrink-0">
                                            {user.user}
                                        </div>
                                        <div className="flex-1 h-6 bg-dark-surface rounded-lg overflow-hidden relative">
                                            <div
                                                className="h-full bg-gradient-to-r from-emerald-500/60 to-cyan-500/60 rounded-lg transition-all duration-500"
                                                style={{ width: `${Math.max(percentage, 2)}%` }}
                                            />
                                            <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-white">
                                                {formatBytes(totalBytes)}
                                            </span>
                                        </div>
                                        <div className="flex gap-3 text-xs flex-shrink-0">
                                            <span className="text-cyan-400">↓{formatBytes(user.bytesIn)}</span>
                                            <span className="text-purple-400">↑{formatBytes(user.bytesOut)}</span>
                                        </div>
                                    </div>
                                );
                            })}
                    </div>
                </div>
            )}
        </div>
    );
}
