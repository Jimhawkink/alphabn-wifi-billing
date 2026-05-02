'use client';

import { useState, useEffect, useRef } from 'react';
import {
    FiWifi, FiPhone, FiSearch, FiX, FiShield, FiCheck,
    FiZap, FiGlobe, FiClock
} from 'react-icons/fi';
import { HiOutlineSignal } from 'react-icons/hi2';
import toast from 'react-hot-toast';

interface WifiPackage {
    id: number;
    name: string;
    duration_hours: number;
    duration_label: string;
    price: number;
    speed_limit?: string;
    mikrotik_profile: string;
    is_active: boolean;
    sort_order: number;
}

const DEFAULT_PACKAGES: WifiPackage[] = [
    { id: 1, name: '3 HOURS UNLIMITED', duration_hours: 3, duration_label: '3 HRS', price: 10, speed_limit: '7 Mbps', mikrotik_profile: 'wifi-3h', is_active: true, sort_order: 1 },
    { id: 2, name: '12 HOURS UNLIMITED', duration_hours: 12, duration_label: '12 HRS', price: 20, speed_limit: '8 Mbps', mikrotik_profile: 'wifi-12h', is_active: true, sort_order: 2 },
    { id: 3, name: '24 HOURS UNLIMITED', duration_hours: 24, duration_label: '24 HRS', price: 30, speed_limit: '9 Mbps', mikrotik_profile: 'wifi-24h', is_active: true, sort_order: 3 },
    { id: 4, name: '2 DAYS UNLIMITED', duration_hours: 48, duration_label: '2 DAYS', price: 50, speed_limit: '12 Mbps', mikrotik_profile: 'wifi-2d', is_active: true, sort_order: 4 },
    { id: 5, name: '1 WEEK UNLIMITED', duration_hours: 168, duration_label: '1 WEEK', price: 150, speed_limit: '12 Mbps', mikrotik_profile: 'wifi-1w', is_active: true, sort_order: 5 },
    { id: 6, name: '1 MONTH UNLIMITED', duration_hours: 720, duration_label: '1 MONTH', price: 600, speed_limit: '15 Mbps', mikrotik_profile: 'wifi-1m', is_active: true, sort_order: 6 },
];

export default function CaptivePortal() {
    const [packages, setPackages] = useState<WifiPackage[]>(DEFAULT_PACKAGES);
    const [selectedPackage, setSelectedPackage] = useState<WifiPackage | null>(null);
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [showSuccessModal, setShowSuccessModal] = useState(false);
    const [phoneNumber, setPhoneNumber] = useState('');
    const [searchRef, setSearchRef] = useState('');
    const [activeTab, setActiveTab] = useState<'voucher' | 'alreadypaid'>('voucher');
    const [phoneSearch, setPhoneSearch] = useState('');
    const [foundVouchers, setFoundVouchers] = useState<{id: number; code: string; password: string; package_name: string; duration_hours: number; created_at: string; phone_number?: string; status?: string}[]>([]);
    const [isSearchingPhone, setIsSearchingPhone] = useState(false);
    const [voucherCode, setVoucherCode] = useState('');
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [isProcessing, setIsProcessing] = useState(false);
    const [isSearching, setIsSearching] = useState(false);
    const [voucherResult, setVoucherResult] = useState<{ code: string; password: string } | null>(null);
    const [macAddress, setMacAddress] = useState('');
    const [ipAddress, setIpAddress] = useState('');
    const [searchResult, setSearchResult] = useState<string | null>(null);
    const [connectCountdown, setConnectCountdown] = useState(0);
    const countdownRef = useRef<NodeJS.Timeout | null>(null);
    // Session tracking
    const [sessionRemaining, setSessionRemaining] = useState('');
    const [showExpiryBanner, setShowExpiryBanner] = useState(false);
    const [showExpiredModal, setShowExpiredModal] = useState(false);
    const sessionTimerRef = useRef<NodeJS.Timeout | null>(null);

    const businessName = process.env.NEXT_PUBLIC_BUSINESS_NAME || 'AlphaBN';
    const businessPhone = process.env.NEXT_PUBLIC_BUSINESS_PHONE || '0720316175';

    useEffect(() => {
        const params = new URLSearchParams(window.location.search);
        setMacAddress(params.get('mac') || params.get('mac-address') || '');
        setIpAddress(params.get('ip') || params.get('chap-id') || '');
        loadPackages();
    }, []);

    const loadPackages = async () => {
        try {
            const res = await fetch('/api/packages');
            if (res.ok) {
                const data = await res.json();
                if (data.length > 0) setPackages(data);
            }
        } catch { /* Use defaults */ }
    };

    const handleBuy = (pkg: WifiPackage) => {
        setSelectedPackage(pkg);
        setShowPaymentModal(true);
        setPhoneNumber('');
    };

    const handlePayment = async () => {
        if (!phoneNumber || phoneNumber.length < 10) {
            toast.error('Please enter a valid phone number');
            return;
        }
        setIsProcessing(true);
        try {
            const res = await fetch('/api/mpesa/pay', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                    phone: phoneNumber.startsWith('0') ? `254${phoneNumber.slice(1)}` : phoneNumber,
                    amount: selectedPackage!.price,
                    packageId: selectedPackage!.id,
                    packageName: selectedPackage!.name,
                    macAddress, ipAddress,
                }),
            });
            const data = await res.json();
            if (res.ok && data.success) {
                setShowPaymentModal(false);
                toast.success('Payment request sent! Check your phone.');
                if (data.paymentId) pollPaymentStatus(data.paymentId);
            } else {
                toast.error(data.message || 'Payment failed. Try again.');
            }
        } catch {
            toast.error('Connection error. Try again.');
        } finally {
            setIsProcessing(false);
        }
    };

    // ============================================================
    // STEP 1: Save session to localStorage BEFORE navigating away
    // STEP 2: Submit form to MikroTik (navigates page away)
    // STEP 3: On page reload (expiry redirect), detect & show expired
    // ============================================================

    // Submit login to MikroTik — saves session to localStorage, then redirects.
    // NOTE: Do NOT call /api/mikrotik/login here — that activates the voucher and
    // creates a session record. It must only be called ONCE (in handleVoucherLogin
    // or pollPaymentStatus). Calling it again here would reset the expiry timer.
    const connectToWiFi = (user: string, pass: string, durationHours?: number, expiryIso?: string) => {
        // Save session to localStorage BEFORE redirect navigates away.
        // Use the provided expiryIso if available (set at activation time),
        // otherwise fall back to calculating from durationHours now.
        if (expiryIso) {
            const expiry = new Date(expiryIso);
            const totalSeconds = durationHours ? durationHours * 3600 : (expiry.getTime() - Date.now()) / 1000;
            localStorage.setItem('wifi_session_expiry', expiry.toISOString());
            localStorage.setItem('wifi_session_duration', String(Math.max(0, totalSeconds)));
            console.log(`[WiFi] Session saved (from expiry): expires at ${expiry.toISOString()}`);
        } else if (durationHours && durationHours > 0) {
            const totalSeconds = durationHours * 3600;
            const expiryTime = new Date(Date.now() + totalSeconds * 1000);
            localStorage.setItem('wifi_session_expiry', expiryTime.toISOString());
            localStorage.setItem('wifi_session_duration', String(totalSeconds));
            console.log(`[WiFi] Session saved: expires at ${expiryTime.toISOString()} (${durationHours}h)`);
        }

        // Redirect to MikroTik hotspot login URL
        toast.success('Connecting to WiFi...');
        const mikrotikHost = process.env.NEXT_PUBLIC_MIKROTIK_HOST || '192.168.88.1';
        setTimeout(() => {
            const loginUrl = `http://${mikrotikHost}/login?username=${encodeURIComponent(user)}&password=${encodeURIComponent(pass)}&dst=${encodeURIComponent('http://www.google.com')}`;
            console.log('[WiFi] Redirecting to MikroTik login:', loginUrl);
            window.location.href = loginUrl;
        }, 300);
    };

    // Poll payment status — on completion, activate voucher ONCE, then wait for
    // MikroTik sync to create the hotspot user before redirecting.
    const pollPaymentStatus = async (paymentId: number) => {
        let attempts = 0;
        const check = async () => {
            attempts++;
            try {
                const res = await fetch(`/api/mpesa/status?paymentId=${paymentId}`);
                const data = await res.json();
                if (data.status === 'completed') {
                    const code = data.voucher?.code || '';
                    const pass = data.voucher?.password || '';
                    const durationHours = data.voucher?.duration_hours || 0;
                    setVoucherResult({ code, password: pass });
                    setShowSuccessModal(true);
                    toast.success('Payment confirmed! Syncing with router...');

                    // Activate the voucher ONCE here — this sets expires_at in Supabase
                    // and marks mikrotik_synced=false so the router picks it up.
                    let expiryIso: string | undefined;
                    try {
                        const loginRes = await fetch('/api/mikrotik/login', {
                            method: 'POST',
                            headers: { 'Content-Type': 'application/json' },
                            body: JSON.stringify({ code, mac: macAddress, ip: ipAddress }),
                        });
                        const loginData = await loginRes.json();
                        // Use the server-calculated expiry so the timer is accurate
                        if (loginData.expires_at) expiryIso = loginData.expires_at;
                        console.log('[PollPayment] Voucher activated, expires_at:', expiryIso);
                    } catch (e) {
                        console.warn('[PollPayment] Voucher activation failed:', e);
                    }

                    // Wait 20s for MikroTik sync to create the hotspot user
                    // (MikroTik router fetches /api/mikrotik/sync every ~15s)
                    setConnectCountdown(20);
                    const countdown = setInterval(() => {
                        setConnectCountdown(prev => {
                            if (prev <= 1) {
                                clearInterval(countdown);
                                connectToWiFi(code, pass, durationHours, expiryIso);
                                return 0;
                            }
                            return prev - 1;
                        });
                    }, 1000);
                    countdownRef.current = countdown;
                    return;
                } else if (data.status === 'failed' || data.status === 'cancelled') {
                    toast.error('Payment failed or cancelled.');
                    return;
                }
            } catch { /* continue polling */ }
            if (attempts < 60) setTimeout(check, 3000);
            else toast.error('Verification timed out. Use Already Paid tab.');
        };
        setTimeout(check, 3000);
    };

    // On page load: Check if session is EXPIRED (user was redirected back by MikroTik)
    useEffect(() => {
        const savedExpiry = localStorage.getItem('wifi_session_expiry');
        const savedDuration = localStorage.getItem('wifi_session_duration');
        if (savedExpiry) {
            const expiry = new Date(savedExpiry);
            const remaining = expiry.getTime() - Date.now();
            if (remaining <= 0) {
                // SESSION EXPIRED — show expired modal immediately
                console.log('[WiFi] Session expired — showing notification');
                setShowExpiredModal(true);
                localStorage.removeItem('wifi_session_expiry');
                localStorage.removeItem('wifi_session_duration');
            } else {
                // Session still active — show remaining time banner
                setShowExpiryBanner(true);
                const totalSeconds = parseFloat(savedDuration || '0');
                const totalMs = totalSeconds * 1000;
                
                // Start live countdown timer
                const timer = setInterval(() => {
                    const now = Date.now();
                    const rem = expiry.getTime() - now;
                    const usedPercent = totalMs > 0 ? ((totalMs - rem) / totalMs) * 100 : 0;

                    if (rem <= 0) {
                        clearInterval(timer);
                        setSessionRemaining('EXPIRED');
                        setShowExpiredModal(true);
                        setShowExpiryBanner(false);
                        toast.error('⏰ Your WiFi package has expired!', { duration: 8000 });
                        localStorage.removeItem('wifi_session_expiry');
                        localStorage.removeItem('wifi_session_duration');
                        return;
                    }

                    // 95% usage warning
                    if (usedPercent >= 95) {
                        toast('⚠️ WiFi package almost finished! Less than 5% remaining.', { icon: '⏰', duration: 10000 });
                    }

                    // Format remaining time
                    const totalRemainSec = Math.floor(rem / 1000);
                    const h = Math.floor(totalRemainSec / 3600);
                    const m = Math.floor((totalRemainSec % 3600) / 60);
                    const s = totalRemainSec % 60;
                    if (h > 0) setSessionRemaining(`${h}h ${m}m ${s}s`);
                    else if (m > 0) setSessionRemaining(`${m}m ${s}s`);
                    else setSessionRemaining(`${s}s`);
                }, 1000);

                sessionTimerRef.current = timer;
            }
        }
        return () => {
            if (countdownRef.current) clearInterval(countdownRef.current);
            if (sessionTimerRef.current) clearInterval(sessionTimerRef.current);
        };
    }, []);

    const handleSearch = async () => {
        if (!searchRef.trim()) { toast.error('Enter a reference or phone number'); return; }
        setIsSearching(true);
        setSearchResult(null);
        try {
            const res = await fetch(`/api/mpesa/status?reference=${encodeURIComponent(searchRef)}`);
            const data = await res.json();
            if (data.found) {
                if (data.status === 'completed' && data.voucher) {
                    setSearchResult(`✅ Voucher: ${data.voucher.code} | Password: ${data.voucher.password}`);
                } else if (data.status === 'pending') {
                    setSearchResult('⏳ Still processing...');
                } else {
                    setSearchResult(`❌ Status: ${data.status}`);
                }
            } else {
                setSearchResult('❌ No transaction found.');
            }
        } catch { toast.error('Search failed.'); }
        finally { setIsSearching(false); }
    };

    const handleVoucherLogin = async () => {
        if (!voucherCode.trim()) { toast.error('Enter voucher code'); return; }
        setIsProcessing(true);
        try {
            const res = await fetch('/api/mikrotik/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ code: voucherCode.toUpperCase(), mac: macAddress, ip: ipAddress }),
            });
            const data = await res.json();
            if (res.ok && data.success) {
                const durationHours = data.duration_hours || 0;
                // Use server-provided expires_at so the timer matches the actual voucher expiry.
                // Do NOT save to localStorage yet — wait until we're about to redirect,
                // so the countdown starts from the moment the user actually connects.
                const expiryIso: string | undefined = data.expires_at;

                toast.success('Syncing with router, please wait...');
                // Wait 35s for MikroTik sync to recreate the hotspot user
                // (router polls /api/mikrotik/sync every ~30s)
                setConnectCountdown(35);
                const countdown = setInterval(() => {
                    setConnectCountdown(prev => {
                        if (prev <= 1) {
                            clearInterval(countdown);
                            // connectToWiFi saves localStorage right before redirect
                            connectToWiFi(data.username, data.password, durationHours, expiryIso);
                            return 0;
                        }
                        return prev - 1;
                    });
                }, 1000);
                countdownRef.current = countdown;
            } else { toast.error(data.message || 'Invalid voucher'); }
        } catch { toast.error('Connection error.'); }
        finally { setIsProcessing(false); }
    };

    const handleUsernameLogin = async () => {
        if (!username.trim() || !password.trim()) { toast.error('Enter both fields'); return; }
        setIsProcessing(true);
        try {
            const res = await fetch('/api/mikrotik/login', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({ username, password, mac: macAddress, ip: ipAddress }),
            });
            const data = await res.json();
            if (res.ok && data.success) {
                toast.success('Connecting to WiFi...');
                connectToWiFi(data.username, data.password);
            } else { toast.error(data.message || 'Invalid credentials'); }
        } catch { toast.error('Connection error.'); }
        finally { setIsProcessing(false); }
    };

    return (
        <div className="portal-wrapper">
            {/* Background */}
            <div className="portal-bg-image" />
            <div className="portal-overlay" />
            <div className="portal-scanline" />

            {/* Animated data streams */}
            <div className="portal-particles">
                {[...Array(12)].map((_, i) => (
                    <div key={i} className={i < 8 ? 'data-stream' : 'data-stream-v data-stream'} />
                ))}
            </div>

            {/* Content */}
            <div className="portal-content">

                {/* ========== SESSION TIMER BANNER ========== */}
                {showExpiryBanner && sessionRemaining && (
                    <div className="w-full max-w-lg mb-4 px-4 py-3 rounded-2xl flex items-center justify-between" style={{
                        background: sessionRemaining.includes('m') && !sessionRemaining.includes('h')
                            ? 'linear-gradient(135deg, rgba(245,158,11,0.15), rgba(239,68,68,0.1))'
                            : 'linear-gradient(135deg, rgba(16,185,129,0.12), rgba(6,182,212,0.08))',
                        border: sessionRemaining.includes('m') && !sessionRemaining.includes('h')
                            ? '1px solid rgba(245,158,11,0.3)'
                            : '1px solid rgba(16,185,129,0.2)',
                    }}>
                        <div className="flex items-center gap-2">
                            <FiClock className={sessionRemaining.includes('m') && !sessionRemaining.includes('h') ? 'text-amber-400' : 'text-emerald-400'} size={16} />
                            <span className="text-white text-xs font-bold">Session Active</span>
                        </div>
                        <div className="text-right">
                            <span className={`font-mono font-extrabold text-sm ${sessionRemaining.includes('m') && !sessionRemaining.includes('h') ? 'text-amber-400' : 'text-emerald-400'}`}>
                                {sessionRemaining}
                            </span>
                            <span className="text-slate-500 text-[10px] ml-1.5">remaining</span>
                        </div>
                    </div>
                )}

                {/* ========== STUNNING HERO HEADER ========== */}
                <div className="w-full max-w-lg mb-5 relative">
                    {/* Decorative gradient blobs */}
                    <div className="absolute -top-10 -left-10 w-40 h-40 bg-emerald-500/10 rounded-full blur-3xl pointer-events-none" />
                    <div className="absolute -top-5 -right-10 w-32 h-32 bg-cyan-500/10 rounded-full blur-3xl pointer-events-none" />
                    
                    <div className="glass px-7 py-8 text-center relative overflow-hidden">
                        {/* Animated shimmer stripe */}
                        <div className="absolute inset-0 pointer-events-none" style={{
                            background: 'linear-gradient(105deg, transparent 0%, transparent 40%, rgba(16,185,129,0.03) 42%, rgba(6,182,212,0.06) 50%, rgba(16,185,129,0.03) 58%, transparent 60%, transparent 100%)',
                            animation: 'shimmerSlide 4s ease-in-out infinite',
                        }} />
                        
                        {/* WiFi icon with triple animated pulse rings */}
                        <div className="relative w-24 h-24 mx-auto mb-5">
                            <div className="absolute inset-0 rounded-full bg-gradient-to-br from-emerald-500/20 to-cyan-500/20 animate-ping" style={{ animationDuration: '3s' }} />
                            <div className="absolute inset-[-8px] rounded-full bg-gradient-to-br from-emerald-500/10 to-cyan-500/10 animate-ping" style={{ animationDuration: '3s', animationDelay: '0.5s' }} />
                            <div className="absolute inset-[-16px] rounded-full bg-gradient-to-br from-emerald-500/5 to-cyan-500/5 animate-ping" style={{ animationDuration: '3s', animationDelay: '1s' }} />
                            <div className="relative w-24 h-24 rounded-full bg-gradient-to-br from-emerald-400 via-cyan-500 to-blue-500 flex items-center justify-center shadow-2xl" style={{ boxShadow: '0 0 50px rgba(16,185,129,0.4), 0 0 100px rgba(6,182,212,0.2)' }}>
                                <FiWifi className="text-white" size={36} />
                            </div>
                        </div>

                        <h1 className="text-4xl font-extrabold mb-2 relative" style={{
                            fontFamily: "'Space Grotesk', sans-serif",
                            background: 'linear-gradient(135deg, #10b981 0%, #06b6d4 40%, #3b82f6 70%, #8b5cf6 100%)',
                            WebkitBackgroundClip: 'text',
                            WebkitTextFillColor: 'transparent',
                            filter: 'drop-shadow(0 0 25px rgba(6, 182, 212, 0.4))',
                        }}>
                            {businessName} WiFi
                        </h1>
                        
                        {/* Animated tagline with glowing dots */}
                        <div className="flex items-center justify-center gap-3 mb-4">
                            <span className="text-emerald-400 text-xs font-bold tracking-widest uppercase">Ultra-Fast</span>
                            <span className="w-1.5 h-1.5 rounded-full bg-cyan-400 animate-pulse" />
                            <span className="text-cyan-400 text-xs font-bold tracking-widest uppercase">Unlimited</span>
                            <span className="w-1.5 h-1.5 rounded-full bg-blue-400 animate-pulse" style={{ animationDelay: '0.5s' }} />
                            <span className="text-blue-400 text-xs font-bold tracking-widest uppercase">Secure</span>
                        </div>

                        {/* Speed stats bar */}
                        <div className="flex items-center justify-center gap-4 mb-4">
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-emerald-500/10 border border-emerald-500/20">
                                <FiZap className="text-emerald-400" size={12} />
                                <span className="text-emerald-400 text-[11px] font-bold">Up to 15 Mbps</span>
                            </div>
                            <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/20">
                                <FiShield className="text-cyan-400" size={12} />
                                <span className="text-cyan-400 text-[11px] font-bold">WPA3 Secure</span>
                            </div>
                        </div>

                        {/* Phone contact */}
                        <div className="inline-flex items-center gap-2 px-4 py-2 rounded-full bg-white/[0.04] border border-white/[0.06]">
                            <FiPhone className="text-emerald-400" size={13} />
                            <span className="text-slate-400 text-sm">Call/Text: <strong className="text-white">{businessPhone}</strong></span>
                        </div>

                        {macAddress && (
                            <p className="text-slate-700 text-[9px] mt-3 font-mono tracking-wider">{macAddress}</p>
                        )}
                    </div>
                </div>

                {/* ========== PAYMENT PROVIDERS ========== */}
                <div className="w-full max-w-lg mb-5">
                    <div className="flex items-center justify-center gap-2 flex-wrap">
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold text-white bg-gradient-to-r from-green-700 to-green-600 shadow-lg shadow-green-900/20 hover:scale-105 transition-transform"><FiZap size={11} /> EQUITY</span>
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold text-white bg-gradient-to-r from-teal-600 to-green-500 shadow-lg shadow-green-900/20 hover:scale-105 transition-transform"><FiGlobe size={11} /> JENGA</span>
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold text-white bg-gradient-to-r from-red-600 to-red-500 shadow-lg shadow-red-900/20 hover:scale-105 transition-transform"><HiOutlineSignal size={11} /> M-PESA</span>
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold text-white bg-gradient-to-r from-red-500 to-rose-500 shadow-lg shadow-red-900/20 hover:scale-105 transition-transform">AIRTEL</span>
                        <span className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-[11px] font-bold text-white bg-gradient-to-r from-blue-700 to-blue-600 shadow-lg shadow-blue-900/20 hover:scale-105 transition-transform">EQUITEL</span>
                    </div>
                </div>

                {/* ========== PACKAGE CARDS ========== */}
                <div className="w-full max-w-lg mb-5">
                    <p className="text-slate-400 text-xs font-bold tracking-[3px] uppercase text-center mb-4">
                        ⚡ SELECT YOUR PLAN
                    </p>
                    <div className="space-y-3">
                        {packages.map((pkg, idx) => {
                            const colors = [
                                { bg: 'from-emerald-500/15 to-teal-600/10', border: 'hover:border-emerald-500/40', icon: 'from-emerald-500 to-teal-500', text: 'text-emerald-400', badge: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/20' },
                                { bg: 'from-cyan-500/15 to-blue-600/10', border: 'hover:border-cyan-500/40', icon: 'from-cyan-500 to-blue-500', text: 'text-cyan-400', badge: 'bg-cyan-500/15 text-cyan-400 border-cyan-500/20' },
                                { bg: 'from-blue-500/15 to-indigo-600/10', border: 'hover:border-blue-500/40', icon: 'from-blue-500 to-indigo-500', text: 'text-blue-400', badge: 'bg-blue-500/15 text-blue-400 border-blue-500/20' },
                                { bg: 'from-violet-500/15 to-purple-600/10', border: 'hover:border-violet-500/40', icon: 'from-violet-500 to-purple-500', text: 'text-violet-400', badge: 'bg-violet-500/15 text-violet-400 border-violet-500/20' },
                                { bg: 'from-amber-500/15 to-orange-600/10', border: 'hover:border-amber-500/40', icon: 'from-amber-500 to-orange-500', text: 'text-amber-400', badge: 'bg-amber-500/15 text-amber-400 border-amber-500/20' },
                                { bg: 'from-rose-500/15 to-pink-600/10', border: 'hover:border-rose-500/40', icon: 'from-rose-500 to-pink-500', text: 'text-rose-400', badge: 'bg-rose-500/15 text-rose-400 border-rose-500/20' },
                            ];
                            const c = colors[idx % colors.length];
                            return (
                                <div key={pkg.id} className={`relative rounded-2xl p-4 flex items-center justify-between cursor-pointer transition-all duration-300 overflow-hidden border border-white/[0.06] bg-gradient-to-r ${c.bg} ${c.border} hover:translate-y-[-2px] hover:shadow-xl group`}
                                    onClick={() => handleBuy(pkg)}>
                                    {/* Shimmer effect */}
                                    <div className="absolute inset-0 opacity-0 group-hover:opacity-100 transition-opacity duration-500" style={{background: 'linear-gradient(105deg, transparent 40%, rgba(255,255,255,0.03) 45%, rgba(255,255,255,0.05) 50%, rgba(255,255,255,0.03) 55%, transparent 60%)'}} />
                                    
                                    <div className="flex items-center gap-3 flex-1 relative z-10">
                                        <div className={`w-12 h-12 rounded-xl bg-gradient-to-br ${c.icon} flex items-center justify-center shadow-lg`}
                                            style={{boxShadow: '0 4px 15px rgba(0,0,0,0.3)'}}>
                                            <FiWifi className="text-white" size={20} />
                                        </div>
                                        <div>
                                            <p className="text-white font-bold text-[15px] tracking-wide">{pkg.duration_label}</p>
                                            <div className="flex items-center gap-2 mt-0.5">
                                                <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold border ${c.badge}`}>
                                                    <FiZap size={9} /> {pkg.speed_limit || 'Fast'}
                                                </span>
                                                <span className="text-slate-500 text-[10px] font-medium">UNLIMITED</span>
                                            </div>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-3 relative z-10">
                                        <div className="text-right">
                                            <p className={`font-bold text-xl ${c.text}`} style={{fontFamily: "'Space Grotesk', sans-serif", textShadow: '0 0 20px rgba(0,0,0,0.3)'}}>
                                                KSh {pkg.price}
                                            </p>
                                        </div>
                                        <button className={`bg-gradient-to-r ${c.icon} text-white border-none rounded-xl px-5 py-2.5 font-bold text-xs cursor-pointer transition-all uppercase tracking-wider shadow-lg hover:shadow-xl hover:scale-105`}>
                                            BUY
                                        </button>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>

                {/* ========== LOGIN SECTION ========== */}
                <div className="glass w-full max-w-lg overflow-hidden mb-6">
                    {/* Tabs */}
                    <div className="flex">
                        <button
                            className={`tab-btn ${activeTab === 'voucher' ? 'tab-active-voucher' : 'tab-inactive'}`}
                            onClick={() => setActiveTab('voucher')}
                        >
                            🎫 VOUCHER
                        </button>
                        <button
                            className={`tab-btn ${activeTab === 'alreadypaid' ? 'tab-active-user' : 'tab-inactive'}`}
                            onClick={() => setActiveTab('alreadypaid')}
                        >
                            📱 ALREADY PAID
                        </button>
                    </div>

                    <div className="p-6">
                        {activeTab === 'voucher' ? (
                            <>
                                <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Enter Voucher Code</label>
                                <input
                                    type="text"
                                    value={voucherCode}
                                    onChange={(e) => setVoucherCode(e.target.value.toUpperCase())}
                                    placeholder="XXXXXXX"
                                    className="portal-input font-mono tracking-[4px] text-lg text-center mb-4"
                                />
                                <button
                                    onClick={handleVoucherLogin}
                                    disabled={isProcessing}
                                    className="portal-btn portal-btn-green flex items-center justify-center gap-2"
                                >
                                    {isProcessing ? (
                                        <><div className="spinner !w-5 !h-5 !border-white !border-t-transparent" /> Connecting...</>
                                    ) : (
                                        <><FiShield /> Connect to Network</>
                                    )}
                                </button>
                            </>
                        ) : (
                            <>
                                <label className="block text-slate-400 text-xs font-semibold uppercase tracking-wider mb-2">Enter your M-Pesa phone number</label>
                                <div className="flex gap-2 mb-4">
                                    <input
                                        type="tel"
                                        value={phoneSearch}
                                        onChange={(e) => setPhoneSearch(e.target.value)}
                                        placeholder="0720XXXXXX"
                                        className="portal-input flex-1 text-center text-lg tracking-wider"
                                    />
                                    <button
                                        onClick={async () => {
                                            if (!phoneSearch || phoneSearch.length < 9) { toast.error('Enter valid phone'); return; }
                                            setIsSearchingPhone(true);
                                            setFoundVouchers([]);
                                            try {
                                                const res = await fetch(`/api/vouchers/search?phone=${encodeURIComponent(phoneSearch)}`);
                                                const data = await res.json();
                                                if (data.vouchers && data.vouchers.length > 0) {
                                                    setFoundVouchers(data.vouchers);
                                                    toast.success(`Found ${data.vouchers.length} unused voucher(s)`);
                                                } else {
                                                    toast.error('No unused vouchers found');
                                                }
                                            } catch { toast.error('Search failed'); }
                                            finally { setIsSearchingPhone(false); }
                                        }}
                                        disabled={isSearchingPhone}
                                        className="px-5 bg-gradient-to-r from-cyan-600 to-blue-600 text-white rounded-xl font-bold text-sm hover:shadow-lg transition-all disabled:opacity-50 flex items-center gap-1.5 whitespace-nowrap"
                                    >
                                        {isSearchingPhone ? <div className="spinner !w-4 !h-4 !border-2" /> : <FiSearch size={14} />}
                                        Find
                                    </button>
                                </div>

                                {foundVouchers.length > 0 && (
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <p className="text-[10px] text-slate-500 uppercase tracking-[2px] font-bold">Found {foundVouchers.length} voucher(s):</p>
                                            <button onClick={() => { setFoundVouchers([]); setPhoneSearch(''); }} className="text-[10px] text-red-400 hover:text-red-300 font-bold uppercase tracking-wider flex items-center gap-1 transition-colors">
                                                <FiX size={10} /> Clear
                                            </button>
                                        </div>
                                        {foundVouchers.map((v) => (
                                            <button
                                                key={v.id}
                                                onClick={async () => {
                                                    toast.success('Activating voucher...');
                                                    // Activate the voucher first (same as handleVoucherLogin)
                                                    let expiryIso: string | undefined;
                                                    try {
                                                        const res = await fetch('/api/mikrotik/login', {
                                                            method: 'POST',
                                                            headers: { 'Content-Type': 'application/json' },
                                                            body: JSON.stringify({ code: v.code, mac: macAddress, ip: ipAddress }),
                                                        });
                                                        const data = await res.json();
                                                        if (!res.ok || !data.success) {
                                                            toast.error(data.message || 'Activation failed');
                                                            return;
                                                        }
                                                        if (data.expires_at) expiryIso = data.expires_at;
                                                    } catch {
                                                        toast.error('Connection error. Try again.');
                                                        return;
                                                    }
                                                    // Wait for MikroTik sync then connect
                                                    toast.success('Syncing with router, please wait...');
                                                    setConnectCountdown(35);
                                                    const countdown = setInterval(() => {
                                                        setConnectCountdown(prev => {
                                                            if (prev <= 1) {
                                                                clearInterval(countdown);
                                                                connectToWiFi(v.code, v.password, v.duration_hours, expiryIso);
                                                                return 0;
                                                            }
                                                            return prev - 1;
                                                        });
                                                    }, 1000);
                                                    countdownRef.current = countdown;
                                                }}
                                                className="w-full p-3.5 bg-gradient-to-r from-emerald-500/10 to-cyan-500/10 border border-emerald-500/20 rounded-xl text-left hover:from-emerald-500/20 hover:to-cyan-500/20 transition-all group active:scale-[0.98]"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div>
                                                        <div className="flex items-center gap-2">
                                                            <p className="text-emerald-400 font-mono font-bold tracking-wider text-sm">{v.code}</p>
                                                            <span className={`text-[9px] px-1.5 py-0.5 rounded-full font-bold uppercase ${v.status === 'unused' ? 'bg-emerald-500/20 text-emerald-400' : 'bg-amber-500/20 text-amber-400'}`}>{v.status}</span>
                                                        </div>
                                                        <p className="text-slate-500 text-[10px] mt-1">{v.package_name} • {v.phone_number || ''} • {new Date(v.created_at).toLocaleString()}</p>
                                                    </div>
                                                    <div className="text-right flex flex-col items-end gap-1">
                                                        <span className="text-xs text-cyan-400 font-bold group-hover:text-white transition-colors">⚡ CONNECT</span>
                                                    </div>
                                                </div>
                                            </button>
                                        ))}
                                    </div>
                                )}

                                {foundVouchers.length === 0 && !isSearchingPhone && phoneSearch.length >= 9 && (
                                    <p className="text-slate-500 text-xs text-center">No unused vouchers. Buy a package above!</p>
                                )}
                            </>
                        )}
                    </div>

                    <div className="border-t border-white/5 px-6 py-3 text-center">
                        <p className="text-slate-600 text-[10px] font-bold tracking-[2px] uppercase">Terms and Conditions Apply</p>
                    </div>
                </div>

                {/* ========== FOOTER ========== */}
                <div className="text-center text-slate-500 text-xs space-y-1.5 mb-4">
                    <p>For enquiries — Call / SMS / WhatsApp</p>
                    <p className="text-cyan-400 font-semibold">{businessPhone}</p>
                    <p className="text-emerald-400/60 font-bold text-[10px] tracking-[3px] uppercase mt-3">
                        {businessName} © {new Date().getFullYear()}
                    </p>
                </div>
            </div>

            {/* ========== PREMIUM PAYMENT MODAL ========== */}
            {showPaymentModal && selectedPackage && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.8)', backdropFilter: 'blur(16px)' }} onClick={() => !isProcessing && setShowPaymentModal(false)}>
                    <div className="relative w-full max-w-md rounded-3xl overflow-hidden" onClick={(e) => e.stopPropagation()} style={{ background: 'linear-gradient(160deg, #0d1117 0%, #080c14 100%)', border: '1px solid rgba(16,185,129,0.15)', boxShadow: '0 30px 80px rgba(0,0,0,0.7), 0 0 80px rgba(16,185,129,0.1)' }}>
                        
                        {/* Bright emerald-gold top bar */}
                        <div className="h-1.5 w-full" style={{ background: 'linear-gradient(90deg, #10b981, #34d399, #fbbf24, #f59e0b, #10b981)', backgroundSize: '200% 100%', animation: 'rainbowSlide 4s linear infinite' }} />
                        
                        {/* Floating emerald + gold glow orbs */}
                        <div className="absolute top-8 left-4 w-36 h-36 rounded-full blur-3xl pointer-events-none" style={{ background: 'rgba(16,185,129,0.12)' }} />
                        <div className="absolute top-16 right-2 w-32 h-32 rounded-full blur-3xl pointer-events-none" style={{ background: 'rgba(251,191,36,0.08)' }} />
                        <div className="absolute bottom-8 left-1/3 w-28 h-28 rounded-full blur-3xl pointer-events-none" style={{ background: 'rgba(16,185,129,0.08)' }} />
                        
                        {/* Close button */}
                        <button onClick={() => !isProcessing && setShowPaymentModal(false)} className="absolute top-5 right-5 w-9 h-9 rounded-full flex items-center justify-center text-slate-400 hover:text-white transition-all z-20 hover:rotate-90 duration-300" style={{ background: 'rgba(255,255,255,0.06)', border: '1px solid rgba(255,255,255,0.08)' }}>
                            <FiX size={16} />
                        </button>

                        <div className="p-8 relative z-10">
                            {/* Animated WiFi icon - emerald/gold glow */}
                            <div className="text-center mb-7">
                                <div className="relative w-24 h-24 mx-auto mb-5">
                                    <div className="absolute inset-[-12px] rounded-3xl animate-pulse" style={{ background: 'linear-gradient(135deg, rgba(16,185,129,0.2), rgba(251,191,36,0.15))', animationDuration: '2s' }} />
                                    <div className="absolute inset-[-6px] rounded-2xl animate-pulse" style={{ background: 'linear-gradient(135deg, rgba(52,211,153,0.12), rgba(245,158,11,0.08))', animationDuration: '2.5s', animationDelay: '0.5s' }} />
                                    <div className="relative w-24 h-24 rounded-2xl flex items-center justify-center" style={{ background: 'linear-gradient(135deg, #10b981 0%, #059669 50%, #047857 100%)', boxShadow: '0 10px 40px rgba(16,185,129,0.5), 0 0 50px rgba(16,185,129,0.2)' }}>
                                        <FiWifi className="text-white" size={38} />
                                    </div>
                                </div>
                                <h3 className="text-2xl font-extrabold mb-1" style={{ fontFamily: "'Space Grotesk', sans-serif", background: 'linear-gradient(135deg, #34d399, #fbbf24)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent' }}>
                                    Complete Purchase
                                </h3>
                                <p className="text-slate-400 text-xs tracking-wider">Secure payment via M-Pesa</p>
                            </div>

                            {/* Package summary - emerald/gold card */}
                            <div className="relative rounded-2xl p-5 mb-6 overflow-hidden" style={{ background: 'linear-gradient(135deg, rgba(16,185,129,0.1), rgba(251,191,36,0.06))', border: '1px solid rgba(16,185,129,0.2)', boxShadow: 'inset 0 0 30px rgba(16,185,129,0.04)' }}>
                                <div className="absolute top-0 right-0 w-20 h-20 rounded-full blur-2xl" style={{ background: 'rgba(251,191,36,0.08)' }} />
                                <div className="flex items-center justify-between relative z-10">
                                    <div>
                                        <p className="font-extrabold text-base tracking-wide" style={{ color: '#34d399' }}>
                                            {selectedPackage.duration_label}
                                        </p>
                                        <div className="flex items-center gap-2 mt-1.5">
                                            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10px] font-bold" style={{ background: 'rgba(251,191,36,0.12)', color: '#fbbf24', border: '1px solid rgba(251,191,36,0.2)' }}>
                                                <FiZap size={8} /> {selectedPackage.speed_limit || 'Fast'}
                                            </span>
                                            <span className="text-[10px] font-bold" style={{ color: '#34d399' }}>UNLIMITED</span>
                                        </div>
                                    </div>
                                    <div className="text-right">
                                        <p className="text-4xl font-black" style={{ fontFamily: "'Space Grotesk', sans-serif", background: 'linear-gradient(135deg, #fbbf24, #f59e0b)', WebkitBackgroundClip: 'text', WebkitTextFillColor: 'transparent', filter: 'drop-shadow(0 0 15px rgba(251,191,36,0.3))' }}>
                                            KSh {selectedPackage.price}
                                        </p>
                                    </div>
                                </div>
                            </div>

                            {/* Phone input */}
                            <div className="mb-6">
                                <label className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider mb-2.5" style={{ color: '#fbbf24' }}>
                                    <FiPhone size={11} /> M-Pesa Phone Number
                                </label>
                                <div className="relative">
                                    <div className="absolute left-4 top-1/2 -translate-y-1/2 font-mono font-bold text-sm" style={{ color: '#34d399' }}>+254</div>
                                    <input
                                        type="tel"
                                        value={phoneNumber}
                                        onChange={(e) => setPhoneNumber(e.target.value.replace(/\D/g, ''))}
                                        placeholder="7XXXXXXXX"
                                        maxLength={12}
                                        className="w-full rounded-xl pl-16 pr-4 py-4 text-white text-lg font-mono tracking-wider outline-none transition-all placeholder:text-slate-700"
                                        style={{ background: 'rgba(255,255,255,0.04)', border: '1.5px solid rgba(16,185,129,0.2)' }}
                                        onFocus={(e) => { e.target.style.borderColor = 'rgba(16,185,129,0.5)'; e.target.style.boxShadow = '0 0 20px rgba(16,185,129,0.1)'; }}
                                        onBlur={(e) => { e.target.style.borderColor = 'rgba(16,185,129,0.2)'; e.target.style.boxShadow = 'none'; }}
                                        autoFocus
                                    />
                                </div>
                            </div>

                            {/* Bold PAY button - emerald to gold */}
                            <button
                                onClick={handlePayment}
                                disabled={isProcessing}
                                className="w-full rounded-xl font-extrabold text-lg text-white flex items-center justify-center gap-3 transition-all disabled:opacity-50 active:scale-[0.97] hover:scale-[1.01]"
                                style={{ 
                                    padding: '18px',
                                    background: isProcessing ? 'rgba(100,100,100,0.3)' : 'linear-gradient(135deg, #10b981 0%, #059669 50%, #047857 100%)',
                                    boxShadow: isProcessing ? 'none' : '0 10px 35px rgba(16,185,129,0.35), 0 0 50px rgba(16,185,129,0.1)',
                                    letterSpacing: '0.5px',
                                }}
                            >
                                {isProcessing ? (
                                    <><div className="w-6 h-6 border-2 border-white/30 border-t-white rounded-full animate-spin" /> Processing...</>
                                ) : (
                                    <><FiCheck size={20} /> PAY KSh {selectedPackage.price}</>
                                )}
                            </button>

                            {/* Trust badges */}
                            <div className="flex items-center justify-center gap-5 mt-5">
                                <div className="flex items-center gap-1.5 text-[10px] font-bold" style={{ color: '#34d399' }}>
                                    <FiShield size={10} /> Encrypted
                                </div>
                                <div className="w-1 h-1 rounded-full" style={{ background: '#fbbf24' }} />
                                <div className="flex items-center gap-1.5 text-[10px] font-bold" style={{ color: '#fbbf24' }}>
                                    <FiZap size={10} /> Instant
                                </div>
                                <div className="w-1 h-1 rounded-full" style={{ background: '#34d399' }} />
                                <div className="flex items-center gap-1.5 text-[10px] font-bold" style={{ color: '#34d399' }}>
                                    <FiWifi size={10} /> Auto-Connect
                                </div>
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ========== SUCCESS MODAL ========== */}
            {showSuccessModal && voucherResult && (
                <div className="modal-overlay">
                    <div className="modal-card glass p-7 text-center">
                        <div className="w-18 h-18 mx-auto mb-5 relative">
                            <div className="absolute inset-0 rounded-full bg-emerald-500/20 animate-ping" style={{ animationDuration: '1.5s' }} />
                            <div className="relative w-18 h-18 rounded-full bg-gradient-to-br from-emerald-500 to-green-500 flex items-center justify-center mx-auto" style={{ width: 72, height: 72, boxShadow: '0 0 40px rgba(16,185,129,0.4)' }}>
                                <FiCheck className="text-white text-3xl" />
                            </div>
                        </div>

                        <h3 className="text-2xl font-bold text-white mb-1">Payment Successful!</h3>
                        {connectCountdown > 0 ? (
                            <p className="text-cyan-400 text-sm mb-6 font-semibold">
                                ⏳ Syncing with router... connecting in <span className="text-2xl font-bold text-white">{connectCountdown}</span>s
                            </p>
                        ) : (
                            <p className="text-emerald-400 text-sm mb-6">✅ Your WiFi credentials are ready</p>
                        )}

                        <div className="bg-white/5 rounded-2xl p-5 mb-5 border border-white/5 space-y-4">
                            <div>
                                <p className="text-[10px] text-slate-500 uppercase tracking-[2px] font-bold">Voucher Code</p>
                                <p className="text-3xl font-mono font-bold text-emerald-400 tracking-[6px] mt-1" style={{ textShadow: '0 0 20px rgba(16,185,129,0.3)' }}>
                                    {voucherResult.code}
                                </p>
                            </div>
                            <div className="border-t border-white/5 pt-4">
                                <p className="text-[10px] text-slate-500 uppercase tracking-[2px] font-bold">Password</p>
                                <p className="text-xl font-mono font-bold text-slate-200 mt-1">{voucherResult.password}</p>
                            </div>
                        </div>

                        <div className="flex flex-col gap-3">
                            {connectCountdown > 0 ? (
                                <div className="w-full py-4 rounded-xl font-semibold text-center" style={{ background: 'rgba(16,185,129,0.1)', border: '1px solid rgba(16,185,129,0.2)' }}>
                                    <div className="flex items-center justify-center gap-2 text-emerald-400 text-sm font-bold mb-2">
                                        <div className="w-4 h-4 border-2 border-emerald-400/30 border-t-emerald-400 rounded-full animate-spin" />
                                        Auto-connecting in {connectCountdown}s...
                                    </div>
                                    <div className="mx-6 h-1.5 rounded-full overflow-hidden" style={{ background: 'rgba(255,255,255,0.1)' }}>
                                        <div className="h-full rounded-full bg-gradient-to-r from-emerald-500 to-cyan-400 transition-all" style={{ width: `${((20 - connectCountdown) / 20) * 100}%` }} />
                                    </div>
                                </div>
                            ) : (
                                <button
                                    onClick={() => {
                                        setShowSuccessModal(false);
                                    }}
                                    className="portal-btn portal-btn-green w-full !py-3.5"
                                >
                                    ✅ Connected!
                                </button>
                            )}
                            <button
                                onClick={() => {
                                    if (countdownRef.current) clearInterval(countdownRef.current);
                                    setShowSuccessModal(false);
                                }}
                                className="w-full py-3 bg-white/5 text-slate-400 rounded-xl font-medium text-sm border border-white/10 hover:bg-white/10 transition-all"
                            >
                                Close
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* ========== EXPIRED MODAL ========== */}
            {showExpiredModal && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4" style={{ background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(16px)' }}>
                    <div className="relative w-full max-w-md rounded-3xl overflow-hidden" style={{ background: 'linear-gradient(160deg, #0d1117 0%, #080c14 100%)', border: '1px solid rgba(239,68,68,0.2)', boxShadow: '0 30px 80px rgba(0,0,0,0.7), 0 0 60px rgba(239,68,68,0.1)' }}>
                        <div className="h-1.5 w-full bg-gradient-to-r from-red-500 via-orange-500 to-red-500" />
                        <div className="p-8 text-center">
                            <div className="relative w-20 h-20 mx-auto mb-5">
                                <div className="absolute inset-0 rounded-full bg-red-500/20 animate-ping" style={{ animationDuration: '1.5s' }} />
                                <div className="relative w-20 h-20 rounded-full bg-gradient-to-br from-red-500 to-orange-500 flex items-center justify-center" style={{ boxShadow: '0 0 40px rgba(239,68,68,0.4)' }}>
                                    <FiClock className="text-white" size={36} />
                                </div>
                            </div>
                            <h3 className="text-2xl font-extrabold text-white mb-2">Package Expired</h3>
                            <p className="text-slate-400 text-sm mb-6">Your WiFi session has ended. Purchase a new package to continue browsing.</p>
                            <div className="flex gap-3">
                                <button
                                    onClick={() => { setShowExpiredModal(false); window.scrollTo({ top: 0, behavior: 'smooth' }); }}
                                    className="flex-1 py-3.5 rounded-xl font-bold text-white" style={{ background: 'linear-gradient(135deg, #10b981, #059669)', boxShadow: '0 8px 25px rgba(16,185,129,0.3)' }}
                                >
                                    ⚡ Buy New Package
                                </button>
                                <button
                                    onClick={() => setShowExpiredModal(false)}
                                    className="flex-1 py-3.5 bg-white/5 text-slate-300 rounded-xl font-semibold border border-white/10 hover:bg-white/10 transition-all"
                                >
                                    Close
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
}
