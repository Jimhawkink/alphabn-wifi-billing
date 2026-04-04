'use client';

import { useEffect, useState } from 'react';
import { FiPackage, FiPlus, FiEdit2, FiTrash2, FiSave, FiX } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { getAllWifiPackages, addWifiPackage, updateWifiPackage, deleteWifiPackage, WifiPackage } from '@/lib/supabase';

const EMPTY_PACKAGE = {
    name: '', duration_hours: 1, duration_label: '', price: 0,
    speed_limit: '', mikrotik_profile: 'default', is_active: true, sort_order: 1, data_limit: '',
};

export default function PackagesPage() {
    const [packages, setPackages] = useState<WifiPackage[]>([]);
    const [editPkg, setEditPkg] = useState<Partial<WifiPackage> | null>(null);
    const [isNew, setIsNew] = useState(false);
    const [loading, setLoading] = useState(true);

    useEffect(() => { loadPackages(); }, []);

    const loadPackages = async () => {
        try { const data = await getAllWifiPackages(); setPackages(data); }
        catch { console.error('Failed to load packages'); }
        finally { setLoading(false); }
    };

    const handleSave = async () => {
        if (!editPkg?.name || !editPkg?.price) { toast.error('Name and price are required'); return; }
        try {
            if (isNew) { await addWifiPackage(editPkg as Omit<WifiPackage, 'id' | 'created_at'>); toast.success('Package created'); }
            else { await updateWifiPackage(editPkg.id!, editPkg); toast.success('Package updated'); }
            setEditPkg(null); loadPackages();
        } catch (err) { toast.error('Failed to save: ' + (err as Error).message); }
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Delete this package?')) return;
        try { await deleteWifiPackage(id); toast.success('Package deleted'); loadPackages(); }
        catch { toast.error('Failed to delete'); }
    };

    const inputCls = "w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-gray-800 text-sm outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10 transition-all";

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-md shadow-blue-500/20">
                        <FiPackage className="text-white" size={20} />
                    </div>
                    <h1 className="text-2xl font-bold text-gray-900">WiFi Packages</h1>
                </div>
                <button onClick={() => { setEditPkg({ ...EMPTY_PACKAGE }); setIsNew(true); }}
                    className="flex items-center gap-2 px-4 py-2.5 bg-gradient-to-r from-emerald-500 to-teal-600 text-white rounded-xl font-medium text-sm shadow-md shadow-emerald-500/20 hover:shadow-lg transition-all">
                    <FiPlus size={16} /> Add Package
                </button>
            </div>

            {editPkg && (
                <div className="bg-white rounded-2xl border border-gray-200 shadow-sm p-6 mb-6">
                    <h3 className="text-gray-900 font-semibold mb-4">{isNew ? 'New Package' : 'Edit Package'}</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <div><label className="block text-gray-500 text-xs font-medium mb-1">Package Name</label>
                            <input value={editPkg.name || ''} onChange={(e) => setEditPkg({ ...editPkg, name: e.target.value })} className={inputCls} placeholder="e.g. 3 HOURS UNLIMITED" /></div>
                        <div><label className="block text-gray-500 text-xs font-medium mb-1">Duration Label</label>
                            <input value={editPkg.duration_label || ''} onChange={(e) => setEditPkg({ ...editPkg, duration_label: e.target.value })} className={inputCls} placeholder="e.g. 3 HOURS" /></div>
                        <div><label className="block text-gray-500 text-xs font-medium mb-1">Duration (Hours)</label>
                            <input type="number" step="0.01" value={editPkg.duration_hours || 0} onChange={(e) => setEditPkg({ ...editPkg, duration_hours: parseFloat(e.target.value) })} className={inputCls} />
                            <span className="text-xs text-gray-400 mt-1 block">Or enter minutes below</span></div>
                        <div><label className="block text-gray-500 text-xs font-medium mb-1">Duration (Minutes) — auto-converts</label>
                            <input type="number" value={Math.round((editPkg.duration_hours || 0) * 60)} onChange={(e) => setEditPkg({ ...editPkg, duration_hours: parseFloat(e.target.value) / 60 })} className={inputCls} placeholder="e.g. 10" /></div>
                        <div><label className="block text-gray-500 text-xs font-medium mb-1">Price (KSh)</label>
                            <input type="number" value={editPkg.price || 0} onChange={(e) => setEditPkg({ ...editPkg, price: parseInt(e.target.value) })} className={inputCls} /></div>
                        <div><label className="block text-gray-500 text-xs font-medium mb-1">MikroTik Profile</label>
                            <input value={editPkg.mikrotik_profile || ''} onChange={(e) => setEditPkg({ ...editPkg, mikrotik_profile: e.target.value })} className={inputCls} placeholder="default" /></div>
                        <div><label className="block text-gray-500 text-xs font-medium mb-1">Sort Order</label>
                            <input type="number" value={editPkg.sort_order || 1} onChange={(e) => setEditPkg({ ...editPkg, sort_order: parseInt(e.target.value) })} className={inputCls} /></div>
                    </div>
                    <div className="flex items-center gap-3 mt-4">
                        <label className="flex items-center gap-2 text-sm text-gray-600">
                            <input type="checkbox" checked={editPkg.is_active ?? true} onChange={(e) => setEditPkg({ ...editPkg, is_active: e.target.checked })} className="rounded" /> Active
                        </label>
                    </div>
                    <div className="flex gap-3 mt-4">
                        <button onClick={handleSave} className="flex items-center gap-2 px-4 py-2 bg-emerald-600 text-white rounded-xl text-sm font-medium hover:bg-emerald-700 shadow-sm"><FiSave size={14} /> Save</button>
                        <button onClick={() => setEditPkg(null)} className="flex items-center gap-2 px-4 py-2 bg-white text-gray-600 rounded-xl text-sm hover:bg-gray-50 border border-gray-200"><FiX size={14} /> Cancel</button>
                    </div>
                </div>
            )}

            <div className="bg-white rounded-2xl border border-gray-200 shadow-sm overflow-hidden">
                {loading ? (
                    <div className="flex items-center justify-center py-16"><div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-600 rounded-full animate-spin" /></div>
                ) : packages.length === 0 ? (
                    <div className="text-center py-16 text-gray-400"><FiPackage size={40} className="mx-auto mb-3 opacity-50" /><p>No packages created yet</p></div>
                ) : (
                    <table className="w-full">
                        <thead><tr className="bg-gray-50">
                            <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">#</th>
                            <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Name</th>
                            <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Duration</th>
                            <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Price</th>
                            <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Profile</th>
                            <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                            <th className="text-left px-6 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Actions</th>
                        </tr></thead>
                        <tbody className="divide-y divide-gray-100">
                            {packages.map((pkg) => (
                                <tr key={pkg.id} className="hover:bg-gray-50 transition-colors">
                                    <td className="px-6 py-4 text-gray-400">{pkg.sort_order}</td>
                                    <td className="px-6 py-4 font-medium text-gray-900">{pkg.name}</td>
                                    <td className="px-6 py-4 text-gray-600">{pkg.duration_label}</td>
                                    <td className="px-6 py-4 font-semibold text-emerald-600">KSh {pkg.price}</td>
                                    <td className="px-6 py-4 font-mono text-xs text-gray-400">{pkg.mikrotik_profile}</td>
                                    <td className="px-6 py-4"><span className={`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-semibold ${pkg.is_active ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' : 'bg-red-50 text-red-700 border border-red-200'}`}>{pkg.is_active ? 'Active' : 'Inactive'}</span></td>
                                    <td className="px-6 py-4">
                                        <div className="flex gap-2">
                                            <button onClick={() => { setEditPkg({ ...pkg }); setIsNew(false); }} className="p-2 bg-blue-50 text-blue-600 rounded-lg hover:bg-blue-100 border border-blue-100 transition-all"><FiEdit2 size={14} /></button>
                                            <button onClick={() => handleDelete(pkg.id)} className="p-2 bg-red-50 text-red-600 rounded-lg hover:bg-red-100 border border-red-100 transition-all"><FiTrash2 size={14} /></button>
                                        </div>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                )}
            </div>
        </div>
    );
}
