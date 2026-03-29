'use client';

import { useEffect, useState } from 'react';
import { FiDollarSign, FiSearch, FiRefreshCw } from 'react-icons/fi';
import { getWifiPayments, WifiPayment } from '@/lib/supabase';

export default function TransactionsPage() {
    const [payments, setPayments] = useState<WifiPayment[]>([]);
    const [loading, setLoading] = useState(true);
    const [search, setSearch] = useState('');

    useEffect(() => { loadPayments(); }, []);

    const loadPayments = async () => {
        setLoading(true);
        try {
            const data = await getWifiPayments(100);
            setPayments(data);
        } catch { console.error('Failed to load payments'); }
        finally { setLoading(false); }
    };

    const filtered = payments.filter(p =>
        (p.phone_number || '').toLowerCase().includes(search.toLowerCase()) ||
        (p.package_name || '').toLowerCase().includes(search.toLowerCase()) ||
        (p.payment_reference || '').toLowerCase().includes(search.toLowerCase())
    );

    return (
        <div>
            <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-md shadow-blue-500/20">
                        <FiDollarSign className="text-white" size={20} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Transactions</h1>
                        <p className="text-sm text-gray-500">{payments.length} total payments</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <div className="relative">
                        <FiSearch className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                        <input
                            type="text"
                            placeholder="Search phone, package, ref..."
                            value={search}
                            onChange={(e) => setSearch(e.target.value)}
                            className="pl-10 pr-4 py-2.5 bg-white border border-gray-200 rounded-xl text-sm text-gray-700 placeholder-gray-400 focus:outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 w-64"
                        />
                    </div>
                    <button onClick={loadPayments} className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50 shadow-sm">
                        <FiRefreshCw size={14} /> Refresh
                    </button>
                </div>
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex items-center justify-center py-16">
                        <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" />
                    </div>
                ) : filtered.length === 0 ? (
                    <div className="text-center py-16 text-gray-400">
                        <FiDollarSign size={40} className="mx-auto mb-3 opacity-50" />
                        <p>No transactions found</p>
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
                                {filtered.map((p) => (
                                    <tr key={p.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-6 py-4 text-xs text-gray-500">
                                            {new Date(p.created_at).toLocaleString('en-KE', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                                        </td>
                                        <td className="px-6 py-4 font-mono text-sm text-gray-800">{p.phone_number}</td>
                                        <td className="px-6 py-4 text-sm text-gray-700">{p.package_name}</td>
                                        <td className="px-6 py-4 font-semibold text-emerald-600">KSh {p.amount}</td>
                                        <td className="px-6 py-4">
                                            <span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${
                                                p.status === 'completed' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                                p.status === 'pending' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                                'bg-red-50 text-red-700 border border-red-200'
                                            }`}>
                                                {p.status}
                                            </span>
                                        </td>
                                        <td className="px-6 py-4 text-xs font-mono text-gray-400">{p.payment_reference || p.jenga_reference || '-'}</td>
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
