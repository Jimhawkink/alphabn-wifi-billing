'use client';

import { useEffect, useState } from 'react';
import { FiDollarSign, FiUsers, FiTag, FiTrendingUp, FiWifi, FiActivity, FiRefreshCw } from 'react-icons/fi';
import { getWifiDashboardStats, getWifiPayments, WifiPayment } from '@/lib/supabase';

export default function DashboardPage() {
    const [stats, setStats] = useState({
        todayRevenue: 0, weekRevenue: 0, todayTransactions: 0, activeSessions: 0, unusedVouchers: 0,
    });
    const [recentPayments, setRecentPayments] = useState<WifiPayment[]>([]);
    const [loading, setLoading] = useState(true);

    useEffect(() => { loadData(); }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [dashStats, payments] = await Promise.all([
                getWifiDashboardStats().catch(() => ({
                    todayRevenue: 0, weekRevenue: 0, todayTransactions: 0, activeSessions: 0, unusedVouchers: 0
                })),
                getWifiPayments(10).catch(() => []),
            ]);
            setStats(dashStats);
            setRecentPayments(payments);
        } catch (error) {
            console.error('Dashboard data error:', error);
        } finally {
            setLoading(false);
        }
    };

    const statCards = [
        { label: "Today's Revenue", value: `KSh ${stats.todayRevenue.toLocaleString()}`, icon: FiDollarSign, color: 'text-emerald-600', bgColor: 'bg-emerald-50', borderColor: 'border-emerald-100' },
        { label: "Week's Revenue", value: `KSh ${stats.weekRevenue.toLocaleString()}`, icon: FiTrendingUp, color: 'text-blue-600', bgColor: 'bg-blue-50', borderColor: 'border-blue-100' },
        { label: "Today's Sales", value: stats.todayTransactions.toString(), icon: FiActivity, color: 'text-violet-600', bgColor: 'bg-violet-50', borderColor: 'border-violet-100' },
        { label: 'Active Sessions', value: stats.activeSessions.toString(), icon: FiUsers, color: 'text-amber-600', bgColor: 'bg-amber-50', borderColor: 'border-amber-100' },
        { label: 'Unused Vouchers', value: stats.unusedVouchers.toString(), icon: FiTag, color: 'text-rose-600', bgColor: 'bg-rose-50', borderColor: 'border-rose-100' },
    ];

    if (loading) {
        return (
            <div className="flex items-center justify-center h-64">
                <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
            </div>
        );
    }

    return (
        <div>
            {/* Header */}
            <div className="flex items-center justify-between mb-8">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shadow-md shadow-emerald-500/20">
                        <FiWifi className="text-white" size={20} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Dashboard</h1>
                        <p className="text-gray-500 text-sm">WiFi billing overview</p>
                    </div>
                </div>
                <button onClick={loadData} className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm font-medium hover:bg-gray-50 shadow-sm transition-all">
                    <FiRefreshCw size={14} /> Refresh
                </button>
            </div>

            {/* Stats Grid */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4 mb-8">
                {statCards.map((card) => (
                    <div key={card.label} className={`bg-white rounded-2xl border ${card.borderColor} p-5 hover:shadow-md transition-all`}>
                        <div className="flex items-center gap-3 mb-3">
                            <div className={`w-10 h-10 ${card.bgColor} rounded-xl flex items-center justify-center`}>
                                <card.icon className={card.color} size={20} />
                            </div>
                        </div>
                        <p className="text-2xl font-bold text-gray-900">{card.value}</p>
                        <p className="text-gray-500 text-xs mt-1">{card.label}</p>
                    </div>
                ))}
            </div>

            {/* Recent Transactions */}
            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                <div className="px-6 py-4 border-b border-gray-100">
                    <h2 className="text-lg font-semibold text-gray-900">Recent Transactions</h2>
                </div>

                {recentPayments.length === 0 ? (
                    <div className="text-center py-16 text-gray-400">
                        <FiDollarSign size={40} className="mx-auto mb-3 opacity-50" />
                        <p className="font-medium">No transactions yet</p>
                        <p className="text-xs mt-1">Payments will appear here when customers buy packages</p>
                    </div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead>
                                <tr className="bg-gray-50">
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Time</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Phone</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Package</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Amount</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                                    <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Reference</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {recentPayments.map((payment) => (
                                    <tr key={payment.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-6 py-4 text-xs text-gray-500">
                                            {new Date(payment.created_at).toLocaleString('en-KE', {
                                                day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit'
                                            })}
                                        </td>
                                        <td className="px-6 py-4 font-mono text-sm text-gray-800">{payment.phone_number}</td>
                                        <td className="px-6 py-4 text-sm text-gray-700">{payment.package_name}</td>
                                        <td className="px-6 py-4 font-semibold text-emerald-600">KSh {payment.amount}</td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                                                payment.status === 'completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                payment.status === 'pending' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                                'bg-red-50 text-red-700 border border-red-200'
                                            }`}>
                                                {payment.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-xs font-mono text-gray-400">
                                            {payment.payment_reference || payment.jenga_reference || '-'}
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
