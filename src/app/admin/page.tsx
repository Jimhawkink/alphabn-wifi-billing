'use client';

import { useState, useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { FiWifi, FiLock, FiUser, FiEye, FiEyeOff } from 'react-icons/fi';
import toast from 'react-hot-toast';
import { adminLogin } from '@/lib/supabase';

export default function AdminLogin() {
    const [username, setUsername] = useState('');
    const [password, setPassword] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [showPassword, setShowPassword] = useState(false);
    const [error, setError] = useState('');
    const [currentTime, setCurrentTime] = useState('');
    const [currentDate, setCurrentDate] = useState('');
    const router = useRouter();

    useEffect(() => {
        const updateDateTime = () => {
            const now = new Date();
            setCurrentTime(now.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true }));
            setCurrentDate(now.toLocaleDateString('en-US', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' }));
        };
        updateDateTime();
        const interval = setInterval(updateDateTime, 1000);

        // Check if already logged in
        const stored = sessionStorage.getItem('wifi_admin');
        if (stored) router.push('/admin/dashboard');

        return () => clearInterval(interval);
    }, [router]);

    const handleLogin = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!username || !password) {
            setError('Please enter username and password');
            return;
        }

        setIsLoading(true);
        setError('');

        try {
            const admin = await adminLogin(username, password);
            if (admin) {
                sessionStorage.setItem('wifi_admin', JSON.stringify({
                    id: admin.id, username: admin.username, name: admin.name,
                }));
                toast.success(`Welcome, ${admin.name || admin.username}!`);
                router.push('/admin/dashboard');
            } else {
                setError('Invalid username or password');
            }
        } catch {
            // Default admin for initial setup
            if (username === 'admin' && password === 'admin123') {
                sessionStorage.setItem('wifi_admin', JSON.stringify({
                    id: 1, username: 'admin', name: 'Administrator',
                }));
                toast.success('Welcome, Administrator!');
                router.push('/admin/dashboard');
            } else {
                setError('Invalid username or password');
            }
        } finally {
            setIsLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex relative overflow-hidden">
            {/* Left Panel - Dark Branding */}
            <div className="hidden lg:flex lg:w-[45%] bg-gradient-to-br from-slate-900 via-emerald-950 to-slate-900 text-white flex-col justify-between p-10 relative overflow-hidden">
                {/* Decorative elements */}
                <div className="absolute inset-0 pointer-events-none">
                    <div className="absolute top-0 right-0 w-72 h-72 bg-emerald-500/10 rounded-full blur-3xl"></div>
                    <div className="absolute bottom-0 left-0 w-96 h-96 bg-teal-500/10 rounded-full blur-3xl"></div>
                    <div className="absolute top-1/3 left-1/4 w-48 h-48 bg-green-400/5 rounded-full blur-2xl animate-pulse"></div>
                    <div className="absolute inset-0 opacity-[0.03]" style={{ backgroundImage: 'radial-gradient(circle, white 1px, transparent 1px)', backgroundSize: '30px 30px' }}></div>
                </div>

                {/* Top - Logo */}
                <div className="relative z-10">
                    <div className="flex items-center gap-4 mb-8">
                        <div className="w-14 h-14 bg-gradient-to-br from-emerald-400 to-green-600 rounded-2xl flex items-center justify-center shadow-lg shadow-emerald-500/30">
                            <FiWifi className="text-white text-2xl" />
                        </div>
                        <div>
                            <h2 className="text-xl font-bold tracking-tight">AlphaBN WiFi</h2>
                            <p className="text-emerald-400/70 text-xs font-medium tracking-wider uppercase">Billing Admin Panel</p>
                        </div>
                    </div>
                </div>

                {/* Middle - Features */}
                <div className="relative z-10 space-y-6">
                    <h1 className="text-3xl font-bold leading-tight">
                        Smart WiFi<br />
                        <span className="bg-gradient-to-r from-emerald-400 to-teal-300 bg-clip-text text-transparent">Billing System</span>
                    </h1>
                    <p className="text-slate-400 text-sm leading-relaxed max-w-sm">
                        Complete WiFi billing, M-Pesa integration, voucher management,
                        and intelligent traffic analytics — all in one platform.
                    </p>
                    <div className="space-y-4 pt-4">
                        {[
                            'M-Pesa automated payment processing',
                            'MikroTik traffic management & control',
                            'Real-time billing intelligence reports',
                            'Voucher generation & session tracking',
                        ].map((text, i) => (
                            <div key={i} className="flex items-center gap-3 text-sm text-slate-300">
                                <svg className="w-5 h-5 text-emerald-400 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                                    <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm3.707-9.293a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                                </svg>
                                <span>{text}</span>
                            </div>
                        ))}
                    </div>
                </div>

                {/* Bottom */}
                <div className="relative z-10 space-y-4">
                    <div className="flex items-center gap-3 text-sm text-slate-500">
                        <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                            <path fillRule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zm1-12a1 1 0 10-2 0v4a1 1 0 00.293.707l2.828 2.829a1 1 0 101.415-1.415L11 9.586V6z" clipRule="evenodd" />
                        </svg>
                        <span>{currentTime}</span>
                        <span className="w-1 h-1 rounded-full bg-slate-600"></span>
                        <span>{currentDate}</span>
                    </div>
                    <div className="border-t border-slate-800 pt-4">
                        <p className="text-slate-500 text-xs">Powered by <span className="text-emerald-400 font-semibold">Alpha Solutions</span></p>
                        <p className="text-slate-600 text-[10px] mt-1">Developed by Jimhawkins Korir • 0720316175</p>
                    </div>
                </div>
            </div>

            {/* Right Panel - Login Form */}
            <div className="flex-1 flex items-center justify-center bg-gradient-to-br from-gray-50 to-emerald-50/30 p-6 relative">
                <div className="absolute inset-0 pointer-events-none overflow-hidden">
                    <div className="absolute -top-20 -right-20 w-64 h-64 bg-emerald-100/40 rounded-full blur-3xl"></div>
                    <div className="absolute -bottom-20 -left-20 w-52 h-52 bg-teal-100/30 rounded-full blur-3xl"></div>
                </div>

                <div className="relative z-10 w-full max-w-md">
                    {/* Mobile header */}
                    <div className="lg:hidden text-center mb-8">
                        <div className="inline-flex items-center justify-center w-16 h-16 bg-gradient-to-br from-emerald-400 to-green-600 rounded-2xl shadow-lg shadow-emerald-500/30 mb-4">
                            <FiWifi className="text-white text-2xl" />
                        </div>
                        <h1 className="text-2xl font-bold text-gray-800">AlphaBN WiFi</h1>
                        <p className="text-gray-500 text-sm mt-1">Admin Panel</p>
                    </div>

                    {/* Login Card */}
                    <div className="bg-white rounded-2xl shadow-xl shadow-gray-200/50 border border-gray-100 p-8">
                        <div className="mb-8">
                            <h2 className="text-2xl font-bold text-gray-900">Welcome back</h2>
                            <p className="text-gray-500 text-sm mt-1">Sign in to your admin account</p>
                        </div>

                        <form onSubmit={handleLogin} className="space-y-5">
                            {/* Username */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-gray-700">Username</label>
                                <div className="relative">
                                    <input
                                        type="text"
                                        value={username}
                                        onChange={(e) => setUsername(e.target.value)}
                                        placeholder="Enter your username"
                                        className="w-full px-4 py-3.5 pl-12 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 placeholder-gray-400 focus:outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all text-sm"
                                    />
                                    <FiUser className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                </div>
                            </div>

                            {/* Password */}
                            <div className="space-y-1.5">
                                <label className="text-sm font-semibold text-gray-700">Password</label>
                                <div className="relative">
                                    <input
                                        type={showPassword ? 'text' : 'password'}
                                        value={password}
                                        onChange={(e) => setPassword(e.target.value)}
                                        placeholder="Enter your password"
                                        className="w-full px-4 py-3.5 pl-12 pr-12 bg-gray-50 border border-gray-200 rounded-xl text-gray-800 placeholder-gray-400 focus:outline-none focus:border-emerald-500 focus:bg-white focus:ring-4 focus:ring-emerald-500/10 transition-all text-sm"
                                    />
                                    <FiLock className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                    <button
                                        type="button"
                                        onClick={() => setShowPassword(!showPassword)}
                                        className="absolute right-4 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 transition-colors"
                                    >
                                        {showPassword ? <FiEyeOff size={18} /> : <FiEye size={18} />}
                                    </button>
                                </div>
                            </div>

                            {/* Error */}
                            {error && (
                                <div className="flex items-center gap-3 p-3.5 rounded-xl bg-red-50 border border-red-100 text-red-600 text-sm">
                                    <svg className="w-5 h-5 flex-shrink-0" fill="currentColor" viewBox="0 0 20 20">
                                        <path fillRule="evenodd" d="M18 10a8 8 0 11-16 0 8 8 0 0116 0zm-7 4a1 1 0 11-2 0 1 1 0 012 0zm-1-9a1 1 0 00-1 1v4a1 1 0 102 0V6a1 1 0 00-1-1z" clipRule="evenodd" />
                                    </svg>
                                    <span className="font-medium">{error}</span>
                                </div>
                            )}

                            {/* Login Button */}
                            <button
                                type="submit"
                                disabled={isLoading}
                                className="w-full py-4 bg-gradient-to-r from-emerald-500 via-green-600 to-teal-600 hover:from-emerald-600 hover:via-green-700 hover:to-teal-700 text-white text-base font-bold rounded-xl shadow-lg shadow-emerald-500/25 hover:shadow-xl hover:shadow-emerald-500/30 hover:scale-[1.01] active:scale-[0.99] transition-all duration-200 disabled:opacity-60 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                            >
                                {isLoading ? (
                                    <>
                                        <div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div>
                                        <span>Signing in...</span>
                                    </>
                                ) : (
                                    <>
                                        <svg className="w-5 h-5" fill="currentColor" viewBox="0 0 20 20">
                                            <path fillRule="evenodd" d="M3 3a1 1 0 011 1v12a1 1 0 11-2 0V4a1 1 0 011-1zm7.707 3.293a1 1 0 010 1.414L9.414 9H17a1 1 0 110 2H9.414l1.293 1.293a1 1 0 01-1.414 1.414l-3-3a1 1 0 010-1.414l3-3a1 1 0 011.414 0z" clipRule="evenodd" />
                                        </svg>
                                        <span>Sign In to Admin</span>
                                    </>
                                )}
                            </button>
                        </form>

                        <div className="mt-6 flex items-center justify-center gap-2 text-xs text-gray-400">
                            <svg className="w-4 h-4" fill="currentColor" viewBox="0 0 20 20">
                                <path fillRule="evenodd" d="M2.166 4.999A11.954 11.954 0 0010 1.944 11.954 11.954 0 0017.834 5c.11.65.166 1.32.166 2.001 0 5.225-3.34 9.67-8 11.317C5.34 16.67 2 12.225 2 7c0-.682.057-1.35.166-2.001zm11.541 3.708a1 1 0 00-1.414-1.414L9 10.586 7.707 9.293a1 1 0 00-1.414 1.414l2 2a1 1 0 001.414 0l4-4z" clipRule="evenodd" />
                            </svg>
                            <span>Secure WiFi Management System</span>
                        </div>
                    </div>

                    <div className="mt-6 text-center lg:hidden">
                        <p className="text-gray-500 text-xs">Powered by <span className="font-semibold text-emerald-600">Alpha Solutions</span></p>
                        <p className="text-gray-400 text-[10px] mt-1">Developed by Jimhawkins Korir • 0720316175</p>
                    </div>
                    <p className="text-center text-gray-300 text-xs mt-4">© 2026 AlphaBN WiFi • v2.0</p>
                </div>
            </div>
        </div>
    );
}
