'use client';

import { useEffect, useState } from 'react';
import { FiShield, FiClock, FiPlusCircle, FiRefreshCw } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { getWifiVouchers, WifiVoucher } from '@/lib/supabase';

type Outage = {
    id: number;
    title: string;
    reason?: string;
    starts_at: string;
    ends_at?: string | null;
    status: 'open' | 'resolved' | 'cancelled';
    created_at: string;
};

type LedgerEntry = {
    id: number;
    voucher_id: number;
    outage_id: number;
    granted_hours: number;
    reason: string;
    created_by: string;
    created_at: string;
    wifi_outage_events?: { title: string } | null;
    wifi_vouchers?: { code: string } | null;
};

export default function RecoveryPage() {
    const [outages, setOutages] = useState<Outage[]>([]);
    const [ledger, setLedger] = useState<LedgerEntry[]>([]);
    const [expiredVouchers, setExpiredVouchers] = useState<WifiVoucher[]>([]);
    const [loading, setLoading] = useState(true);
    const [savingOutage, setSavingOutage] = useState(false);
    const [compensating, setCompensating] = useState(false);

    const [title, setTitle] = useState('');
    const [reason, setReason] = useState('');
    const [startsAt, setStartsAt] = useState('');
    const [endsAt, setEndsAt] = useState('');

    const [voucherCode, setVoucherCode] = useState('');
    const [outageId, setOutageId] = useState<number>(0);
    const [requestedHours, setRequestedHours] = useState(1);
    const [compReason, setCompReason] = useState('Power outage recovery');
    const [adminNote, setAdminNote] = useState('');

    const inputCls = 'w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-sm text-gray-800 outline-none focus:border-emerald-500 focus:ring-4 focus:ring-emerald-500/10';

    const loadData = async () => {
        setLoading(true);
        try {
            const [outageRes, ledgerRes, expired] = await Promise.all([
                fetch('/api/recovery/outages', { cache: 'no-store' }),
                fetch('/api/recovery/ledger', { cache: 'no-store' }),
                getWifiVouchers('expired').catch(() => []),
            ]);
            const outageJson = await outageRes.json();
            const ledgerJson = await ledgerRes.json();
            setOutages(outageJson.outages || []);
            setLedger(ledgerJson.entries || []);
            setExpiredVouchers(expired);
            if (!outageId && outageJson.outages?.length) {
                setOutageId(outageJson.outages[0].id);
            }
            if (!voucherCode && expired.length) {
                setVoucherCode(expired[0].code);
            }
        } catch (e) {
            toast.error(`Failed loading recovery data: ${String(e)}`);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        loadData();
    }, []);

    const handleCreateOutage = async () => {
        if (!title || !startsAt) {
            toast.error('Title and outage start time are required');
            return;
        }
        setSavingOutage(true);
        try {
            const adminRaw = sessionStorage.getItem('wifi_admin');
            const admin = adminRaw ? JSON.parse(adminRaw) : null;
            const resp = await fetch('/api/recovery/outages', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    title,
                    reason,
                    starts_at: new Date(startsAt).toISOString(),
                    ends_at: endsAt ? new Date(endsAt).toISOString() : null,
                    created_by: admin?.username || 'admin',
                }),
            });
            const json = await resp.json();
            if (!resp.ok) throw new Error(json.error || 'Failed to create outage');

            toast.success('Outage event created');
            setTitle('');
            setReason('');
            setStartsAt('');
            setEndsAt('');
            await loadData();
        } catch (e) {
            toast.error(String(e));
        } finally {
            setSavingOutage(false);
        }
    };

    const handleCompensate = async () => {
        if (!voucherCode || !outageId || requestedHours <= 0) {
            toast.error('Voucher code, outage and hours are required');
            return;
        }
        setCompensating(true);
        try {
            const adminRaw = sessionStorage.getItem('wifi_admin');
            const admin = adminRaw ? JSON.parse(adminRaw) : null;
            const resp = await fetch('/api/recovery/compensate', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    voucher_code: voucherCode,
                    outage_id: outageId,
                    requested_hours: requestedHours,
                    reason: compReason,
                    admin_note: adminNote,
                    created_by: admin?.username || 'admin',
                }),
            });
            const json = await resp.json();
            if (!resp.ok) throw new Error(json.error || 'Compensation failed');

            toast.success(`Granted ${Number(json.granted_hours).toFixed(2)} hours`);
            setVoucherCode('');
            setRequestedHours(1);
            setAdminNote('');
            await loadData();
        } catch (e) {
            toast.error(String(e));
        } finally {
            setCompensating(false);
        }
    };

    return (
        <div>
            <div className="flex items-center justify-between mb-6">
                <div className="flex items-center gap-3">
                    <div className="w-11 h-11 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-md shadow-blue-500/20">
                        <FiShield className="text-white" size={20} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-bold text-gray-900">Outage Recovery</h1>
                        <p className="text-sm text-gray-500">Controlled compensation with anti-abuse limits + full audit</p>
                    </div>
                </div>
                <button onClick={loadData} className="flex items-center gap-2 px-4 py-2.5 bg-white border border-gray-200 text-gray-600 rounded-xl text-sm hover:bg-gray-50 shadow-sm">
                    <FiRefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh
                </button>
            </div>

            <div className="grid grid-cols-1 xl:grid-cols-2 gap-6 mb-6">
                <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
                    <h2 className="text-base font-semibold text-gray-900 mb-4 flex items-center gap-2">
                        <FiPlusCircle size={16} className="text-blue-600" /> Register Outage Event
                    </h2>
                    <div className="space-y-3">
                        <input placeholder="Outage title (e.g. Plot transformer blackout)" value={title} onChange={(e) => setTitle(e.target.value)} className={inputCls} />
                        <textarea placeholder="Reason / notes" value={reason} onChange={(e) => setReason(e.target.value)} className={inputCls} rows={3} />
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                            <input type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} className={inputCls} />
                            <input type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} className={inputCls} />
                        </div>
                        <button onClick={handleCreateOutage} disabled={savingOutage} className="px-4 py-2.5 rounded-xl bg-blue-600 text-white text-sm font-medium hover:bg-blue-700 disabled:opacity-50">
                            {savingOutage ? 'Saving...' : 'Save Outage'}
                        </button>
                    </div>
                </div>

                <div className="bg-white border border-gray-200 rounded-2xl p-5 shadow-sm">
                    <h2 className="text-base font-semibold text-gray-900 mb-4 flex items-center gap-2">
                        <FiClock size={16} className="text-emerald-600" /> Compensate Voucher
                    </h2>
                    <div className="space-y-3">
                        <select value={voucherCode} onChange={(e) => setVoucherCode(e.target.value)} className={inputCls}>
                            <option value="">Select expired voucher</option>
                            {expiredVouchers.map((v) => (
                                <option key={v.id} value={v.code}>
                                    {v.code} - {v.package_name} {v.phone_number ? `(${v.phone_number})` : ''}
                                </option>
                            ))}
                        </select>
                        <select value={outageId} onChange={(e) => setOutageId(Number(e.target.value))} className={inputCls}>
                            <option value={0}>Select outage</option>
                            {outages
                                .filter((o) => o.status === 'resolved' || !!o.ends_at)
                                .map((o) => (
                                    <option key={o.id} value={o.id}>
                                        #{o.id} {o.title}
                                    </option>
                                ))}
                        </select>
                        <input type="number" min={0.25} step={0.25} value={requestedHours} onChange={(e) => setRequestedHours(Number(e.target.value) || 0)} className={inputCls} />
                        <p className="text-xs text-gray-500">
                            Recovery applies outage overlap first. If no overlap exists, a capped manual recovery can still apply for recently expired paid vouchers.
                        </p>
                        <input placeholder="Compensation reason" value={compReason} onChange={(e) => setCompReason(e.target.value)} className={inputCls} />
                        <textarea placeholder="Admin note (optional)" value={adminNote} onChange={(e) => setAdminNote(e.target.value)} className={inputCls} rows={2} />
                        <button onClick={handleCompensate} disabled={compensating} className="px-4 py-2.5 rounded-xl bg-emerald-600 text-white text-sm font-medium hover:bg-emerald-700 disabled:opacity-50">
                            {compensating ? 'Applying...' : 'Apply Compensation'}
                        </button>
                    </div>
                </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden mb-6">
                <div className="px-5 py-4 border-b border-gray-100">
                    <h3 className="font-semibold text-gray-900">Outage Events</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="bg-gray-50">
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">ID</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Title</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Window</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Status</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {outages.map((o) => (
                                <tr key={o.id}>
                                    <td className="px-5 py-3 text-sm text-gray-700">#{o.id}</td>
                                    <td className="px-5 py-3 text-sm text-gray-700">{o.title}</td>
                                    <td className="px-5 py-3 text-xs text-gray-500">
                                        {new Date(o.starts_at).toLocaleString('en-KE')} - {o.ends_at ? new Date(o.ends_at).toLocaleString('en-KE') : 'ongoing'}
                                    </td>
                                    <td className="px-5 py-3 text-xs">
                                        <span className={`inline-flex px-2.5 py-1 rounded-full font-semibold ${
                                            o.status === 'resolved' ? 'bg-emerald-50 text-emerald-700 border border-emerald-200' :
                                            o.status === 'open' ? 'bg-amber-50 text-amber-700 border border-amber-200' :
                                            'bg-gray-100 text-gray-600 border border-gray-200'
                                        }`}>
                                            {o.status}
                                        </span>
                                    </td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            <div className="bg-white border border-gray-200 rounded-2xl shadow-sm overflow-hidden">
                <div className="px-5 py-4 border-b border-gray-100">
                    <h3 className="font-semibold text-gray-900">Compensation Audit Ledger</h3>
                </div>
                <div className="overflow-x-auto">
                    <table className="w-full">
                        <thead>
                            <tr className="bg-gray-50">
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Time</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Voucher</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Outage</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">Granted Hours</th>
                                <th className="text-left px-5 py-3 text-xs font-semibold text-gray-500 uppercase tracking-wider">By</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {ledger.map((e) => (
                                <tr key={e.id}>
                                    <td className="px-5 py-3 text-xs text-gray-500">{new Date(e.created_at).toLocaleString('en-KE')}</td>
                                    <td className="px-5 py-3 font-mono text-sm text-gray-700">{e.wifi_vouchers?.code || e.voucher_id}</td>
                                    <td className="px-5 py-3 text-sm text-gray-700">{e.wifi_outage_events?.title || e.outage_id}</td>
                                    <td className="px-5 py-3 text-sm font-semibold text-emerald-600">{Number(e.granted_hours).toFixed(2)}h</td>
                                    <td className="px-5 py-3 text-xs text-gray-500">{e.created_by}</td>
                                </tr>
                            ))}
                            {!ledger.length && (
                                <tr>
                                    <td colSpan={5} className="px-5 py-10 text-center text-sm text-gray-400">No compensation logs yet.</td>
                                </tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
}
