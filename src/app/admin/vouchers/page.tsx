'use client';

import { useEffect, useState } from 'react';
import { FiTag, FiPlus, FiCopy, FiRefreshCw } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { getWifiVouchers, generateBulkVouchers, getAllWifiPackages, WifiVoucher, WifiPackage } from '@/lib/supabase';

export default function VouchersPage() {
    const [vouchers, setVouchers] = useState<WifiVoucher[]>([]);
    const [packages, setPackages] = useState<WifiPackage[]>([]);
    const [loading, setLoading] = useState(true);
    const [showGenerate, setShowGenerate] = useState(false);
    const [genPkgId, setGenPkgId] = useState(0);
    const [genCount, setGenCount] = useState(10);
    const [filter, setFilter] = useState('all');
    const [generating, setGenerating] = useState(false);

    useEffect(() => { loadData(); }, []);

    const loadData = async () => {
        setLoading(true);
        try {
            const [v, p] = await Promise.all([getWifiVouchers().catch(() => []), getAllWifiPackages().catch(() => [])]);
            setVouchers(v); setPackages(p);
            if (p.length > 0 && !genPkgId) setGenPkgId(p[0].id);
        } catch { console.error('Failed'); } finally { setLoading(false); }
    };

    const handleGenerate = async () => {
        const pkg = packages.find(p => p.id === genPkgId);
        if (!pkg) { toast.error('Select a package'); return; }
        setGenerating(true);
        try {
            const nv = await generateBulkVouchers(pkg.id, pkg.name, pkg.duration_hours, genCount, 'admin');
            toast.success(`${nv.length} vouchers generated`); setShowGenerate(false); loadData();
        } catch (err) { toast.error('Failed: ' + (err as Error).message); } finally { setGenerating(false); }
    };

    const copyVoucher = (code: string, password: string) => {
        navigator.clipboard.writeText(`Code: ${code} | Password: ${password}`);
        toast.success('Copied to clipboard');
    };

    const filtered = filter === 'all' ? vouchers : vouchers.filter(v => v.status === filter);
    const inputCls = "w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-800 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10";

    return (
        <div>
            <div className="flex items-center justify-between mb-6 flex-wrap gap-4">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-gradient-to-br from-amber-500 to-orange-600 rounded-xl flex items-center justify-center shadow-md shadow-amber-500/20">
                        <FiTag className="text-white" size={20} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Vouchers</h1>
                        <p className="text-sm text-gray-500">{vouchers.filter(v => v.status === 'unused').length} unused / {vouchers.length} total</p>
                    </div>
                </div>
                <div className="flex gap-2">
                    <button onClick={() => setShowGenerate(!showGenerate)} className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl font-medium text-sm shadow-md shadow-emerald-500/20">
                        <FiPlus size={16} /> Generate
                    </button>
                    <button onClick={loadData} className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50 shadow-sm">
                        <FiRefreshCw size={14} />
                    </button>
                </div>
            </div>

            {showGenerate && (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 mb-6">
                    <h3 className="text-gray-900 font-semibold mb-4">Generate Bulk Vouchers</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div><label className="block text-gray-500 text-xs font-medium mb-1">Package</label>
                            <select value={genPkgId} onChange={(e) => setGenPkgId(parseInt(e.target.value))} className={inputCls}>
                                {packages.map(p => <option key={p.id} value={p.id}>{p.name} - KSh {p.price}</option>)}
                            </select></div>
                        <div><label className="block text-gray-500 text-xs font-medium mb-1">Quantity</label>
                            <input type="number" value={genCount} min={1} max={100} onChange={(e) => setGenCount(parseInt(e.target.value))} className={inputCls} /></div>
                        <div className="flex items-end">
                            <button onClick={handleGenerate} disabled={generating} className="flex items-center gap-2 px-6 py-2.5 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700 disabled:opacity-50 shadow-sm">
                                {generating ? 'Generating...' : 'Generate'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            <div className="flex gap-2 mb-4">
                {['all', 'unused', 'active', 'expired'].map(f => (
                    <button key={f} onClick={() => setFilter(f)}
                        className={`px-4 py-1.5 rounded-xl text-sm font-medium transition-all border ${filter === f ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-white text-gray-500 border-gray-200 hover:bg-gray-50'}`}>
                        {f.charAt(0).toUpperCase() + f.slice(1)}
                    </button>
                ))}
            </div>

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex items-center justify-center py-16"><div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" /></div>
                ) : filtered.length === 0 ? (
                    <div className="text-center py-16 text-gray-400"><FiTag size={40} className="mx-auto mb-3 opacity-50" /><p>No vouchers found</p></div>
                ) : (
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead><tr className="bg-gray-50">
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Code</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Password</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Package</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Phone</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Created</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                            </tr></thead>
                            <tbody className="divide-y divide-gray-100">
                                {filtered.map((v) => (
                                    <tr key={v.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="px-5 py-4 font-mono font-bold text-emerald-600 tracking-wider text-sm">{v.code}</td>
                                        <td className="px-5 py-4 font-mono text-sm text-gray-700">{v.password}</td>
                                        <td className="px-5 py-4 text-sm text-gray-600">{v.package_name}</td>
                                        <td className="px-5 py-4 text-sm font-mono text-gray-600">{v.phone_number || <span className="text-gray-300 italic text-xs">—</span>}</td>
                                        <td className="px-5 py-4"><span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${v.status === 'unused' ? 'bg-blue-50 text-blue-700 border border-blue-200' : v.status === 'active' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>{v.status}</span></td>
                                        <td className="px-5 py-4 text-xs text-gray-400">{new Date(v.created_at).toLocaleDateString('en-KE')}</td>
                                        <td className="px-5 py-4">
                                            <button onClick={() => copyVoucher(v.code, v.password)} className="flex items-center gap-1 px-3 py-1.5 bg-blue-50 text-blue-600 rounded-lg text-xs hover:bg-blue-100 border border-blue-100 transition-all">
                                                <FiCopy size={12} /> Copy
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
