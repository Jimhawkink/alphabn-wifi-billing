'use client';

import { useEffect, useState, useCallback } from 'react';
import { FiActivity, FiRefreshCw, FiWifi, FiXCircle, FiDownload, FiUpload, FiUsers, FiClock, FiAlertCircle, FiZap } from 'react-icons/fi';
import toast from 'react-hot-toast';

interface ActiveUser { id: string; user: string; address: string; macAddress: string; uptime: string; bytesIn: number; bytesOut: number; packetsIn: number; packetsOut: number; idleTime: string; server: string; sessionId: string; }
interface TrafficData { success: boolean; mikrotikReachable: boolean; activeUsers: ActiveUser[]; totalRegisteredUsers: number; totalActiveUsers: number; totalBytesIn: number; totalBytesOut: number; checkedAt: string; }

export default function TrafficPage() {
    const [traffic, setTraffic] = useState<TrafficData | null>(null);
    const [loading, setLoading] = useState(true);
    const [disconnecting, setDisconnecting] = useState<string | null>(null);
    const [changingProfile, setChangingProfile] = useState<string | null>(null);
    const [autoRefresh, setAutoRefresh] = useState(true);

    const loadTraffic = useCallback(async () => {
        try { const res = await fetch('/api/mikrotik/traffic'); const data = await res.json(); setTraffic(data); }
        catch { console.error('Failed'); } finally { setLoading(false); }
    }, []);

    useEffect(() => { loadTraffic(); }, [loadTraffic]);
    useEffect(() => { if (!autoRefresh) return; const i = setInterval(loadTraffic, 10000); return () => clearInterval(i); }, [autoRefresh, loadTraffic]);

    const formatBytes = (bytes: number) => {
        if (bytes === 0) return '0 B';
        const k = 1024, s = ['B', 'KB', 'MB', 'GB', 'TB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + s[i];
    };

    const handleDisconnect = async (user: ActiveUser) => {
        if (!confirm(`Disconnect "${user.user}"?`)) return;
        setDisconnecting(user.sessionId);
        try {
            const res = await fetch('/api/mikrotik/remove-user', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user.user }) });
            const data = await res.json();
            if (data.success !== false) { toast.success(`Disconnected ${user.user}`); loadTraffic(); }
            else toast.error(data.message || 'Failed');
        } catch { toast.error('Connection error'); } finally { setDisconnecting(null); }
    };

    const handleChangeProfile = async (user: ActiveUser, profile: string) => {
        setChangingProfile(user.sessionId);
        try {
            const res = await fetch('/api/mikrotik/set-profile', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ username: user.user, profile }) });
            const data = await res.json();
            if (data.success) toast.success(`Speed changed for ${user.user}`);
            else toast.error(data.message || 'Failed');
        } catch { toast.error('Connection error'); } finally { setChangingProfile(null); }
    };

    const handleExpireSessions = async () => {
        try {
            const res = await fetch('/api/cron/expire-sessions'); const data = await res.json();
            if (data.expiredSessions > 0) toast.success(`Expired ${data.expiredSessions} sessions`);
            else toast.success('No expired sessions'); loadTraffic();
        } catch { toast.error('Failed'); }
    };

    if (loading) {
        return <div className="flex items-center justify-center h-64"><div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" /></div>;
    }

    const statCards = [
        { label: 'Active Users', value: traffic?.totalActiveUsers || 0, icon: FiUsers, color: 'text-emerald-600', bgColor: 'bg-emerald-50', borderColor: 'border-emerald-100' },
        { label: 'Registered Users', value: traffic?.totalRegisteredUsers || 0, icon: FiWifi, color: 'text-blue-600', bgColor: 'bg-blue-50', borderColor: 'border-blue-100' },
        { label: 'Total Download', value: formatBytes(traffic?.totalBytesIn || 0), icon: FiDownload, color: 'text-cyan-600', bgColor: 'bg-cyan-50', borderColor: 'border-cyan-100' },
        { label: 'Total Upload', value: formatBytes(traffic?.totalBytesOut || 0), icon: FiUpload, color: 'text-violet-600', bgColor: 'bg-violet-50', borderColor: 'border-violet-100' },
    ];

    return (
        <div>
            <div className="flex items-center justify-between mb-6 flex-wrap gap-3">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-gradient-to-br from-orange-500 to-red-600 rounded-xl flex items-center justify-center shadow-md shadow-orange-500/20">
                        <FiActivity className="text-white" size={20} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Traffic Management</h1>
                        <p className="text-sm text-gray-500">{traffic?.mikrotikReachable ? `Live • ${traffic.totalActiveUsers} active users` : '⚠️ MikroTik not reachable'}</p>
                    </div>
                </div>
                <div className="flex items-center gap-2 flex-wrap">
                    <label className="flex items-center gap-2 px-3 py-2 bg-white border border-gray-200 rounded-xl text-sm text-gray-600 cursor-pointer shadow-sm">
                        <input type="checkbox" checked={autoRefresh} onChange={(e) => setAutoRefresh(e.target.checked)} className="rounded" /> Auto (10s)
                    </label>
                    <button onClick={handleExpireSessions} className="flex items-center gap-1.5 px-4 py-2 bg-red-50 text-red-600 rounded-xl text-sm hover:bg-red-100 border border-red-100 font-medium"><FiAlertCircle size={14} /> Expire Now</button>
                    <button onClick={loadTraffic} className="flex items-center gap-1.5 px-4 py-2 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50 shadow-sm"><FiRefreshCw size={14} /> Refresh</button>
                </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6">
                {statCards.map((card) => (
                    <div key={card.label} className={`bg-white rounded-2xl border ${card.borderColor} p-5 hover:shadow-md transition-all`}>
                        <div className="flex items-center gap-3 mb-3">
                            <div className={`w-10 h-10 ${card.bgColor} rounded-xl flex items-center justify-center`}><card.icon className={card.color} size={20} /></div>
                        </div>
                        <p className="text-2xl font-bold text-gray-900">{card.value}</p>
                        <p className="text-gray-500 text-xs mt-1">{card.label}</p>
                    </div>
                ))}
            </div>

            {traffic && !traffic.mikrotikReachable && (
                <div className="mb-6 p-4 bg-amber-50 border border-amber-200 rounded-xl flex items-center gap-3">
                    <FiAlertCircle className="text-amber-600 flex-shrink-0" size={20} />
                    <div>
                        <p className="text-amber-800 text-sm font-semibold">MikroTik Router Not Reachable</p>
                        <p className="text-amber-600 text-xs">Check router IP, port, and credentials in Settings.</p>
                    </div>
                </div>
            )}

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100 flex items-center justify-between">
                    <h2 className="text-lg font-semibold text-gray-900 flex items-center gap-2"><FiZap className="text-orange-500" size={18} /> Active Hotspot Users</h2>
                    {traffic?.checkedAt && <span className="text-xs text-gray-400 flex items-center gap-1"><FiClock size={11} /> {new Date(traffic.checkedAt).toLocaleTimeString('en-KE')}</span>}
                </div>

                {!traffic?.activeUsers?.length ? (
                    <div className="text-center py-16 text-gray-400"><FiWifi size={40} className="mx-auto mb-3 opacity-50" /><p>No active hotspot users</p></div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead><tr className="bg-gray-50">
                                <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">User</th>
                                <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">IP</th>
                                <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">MAC</th>
                                <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Uptime</th>
                                <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">↓ Down</th>
                                <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">↑ Up</th>
                                <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Speed</th>
                                <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr></thead>
                            <tbody className="divide-y divide-gray-100">
                                {traffic.activeUsers.map((user) => (
                                    <tr key={user.sessionId} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-6 py-4 font-mono text-sm font-medium text-gray-900">{user.user}</td>
                                        <td className="px-6 py-4 font-mono text-sm text-gray-600">{user.address}</td>
                                        <td className="px-6 py-4 font-mono text-xs text-gray-400">{user.macAddress || '-'}</td>
                                        <td className="px-6 py-4"><span className="inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">{user.uptime}</span></td>
                                        <td className="px-6 py-4 text-cyan-600 font-semibold text-sm">{formatBytes(user.bytesIn)}</td>
                                        <td className="px-6 py-4 text-violet-600 font-semibold text-sm">{formatBytes(user.bytesOut)}</td>
                                        <td className="px-6 py-4">
                                            <select onChange={(e) => { if (e.target.value) handleChangeProfile(user, e.target.value); }}
                                                disabled={changingProfile === user.sessionId}
                                                className="bg-gray-50 border border-gray-200 rounded-lg px-2 py-1.5 text-xs text-gray-700 outline-none focus:border-emerald-500" defaultValue="">
                                                <option value="" disabled>Change...</option>
                                                <option value="wifi-3h">3H</option><option value="wifi-12h">12H</option><option value="wifi-24h">24H</option>
                                                <option value="wifi-2d">2D</option><option value="wifi-1w">1W</option><option value="wifi-1m">1M</option><option value="default">Default</option>
                                            </select>
                                        </td>
                                        <td className="px-6 py-4">
                                            <button onClick={() => handleDisconnect(user)} disabled={disconnecting === user.sessionId}
                                                className="flex items-center gap-1 px-3 py-1.5 bg-red-50 text-red-600 rounded-lg text-xs hover:bg-red-100 border border-red-100 disabled:opacity-50 font-medium">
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

            {traffic?.activeUsers && traffic.activeUsers.length > 0 && (
                <div className="mt-6 bg-white rounded-2xl border border-gray-200 shadow-sm p-6">
                    <h3 className="text-gray-900 font-semibold mb-4 flex items-center gap-2"><FiActivity className="text-orange-500" size={16} /> Bandwidth per User</h3>
                    <div className="space-y-3">
                        {traffic.activeUsers.sort((a, b) => (b.bytesIn + b.bytesOut) - (a.bytesIn + a.bytesOut)).map((user) => {
                            const totalBytes = user.bytesIn + user.bytesOut;
                            const maxBytes = Math.max(...traffic.activeUsers.map(u => u.bytesIn + u.bytesOut));
                            const pct = maxBytes > 0 ? (totalBytes / maxBytes) * 100 : 0;
                            return (
                                <div key={user.sessionId} className="flex items-center gap-4">
                                    <div className="w-32 text-sm font-mono text-gray-700 truncate flex-shrink-0">{user.user}</div>
                                    <div className="flex-1 h-6 bg-gray-100 rounded-lg overflow-hidden relative">
                                        <div className="h-full bg-gradient-to-r from-emerald-400 to-teal-500 rounded-lg transition-all duration-500" style={{ width: `${Math.max(pct, 2)}%` }} />
                                        <span className="absolute inset-0 flex items-center justify-center text-[10px] font-bold text-gray-700">{formatBytes(totalBytes)}</span>
                                    </div>
                                    <div className="flex gap-3 text-xs flex-shrink-0">
                                        <span className="text-cyan-600">↓{formatBytes(user.bytesIn)}</span>
                                        <span className="text-violet-600">↑{formatBytes(user.bytesOut)}</span>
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
