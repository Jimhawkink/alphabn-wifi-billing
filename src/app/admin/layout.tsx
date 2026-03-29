'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
    FiWifi, FiGrid, FiPackage, FiDollarSign, FiUsers,
    FiTag, FiSettings, FiLogOut, FiMenu, FiX, FiActivity, FiBarChart2
} from 'react-icons/fi';

interface AdminUser {
    id: number;
    username: string;
    name: string;
}

const navItems = [
    { href: '/admin/dashboard', icon: FiGrid, label: 'Dashboard' },
    { href: '/admin/packages', icon: FiPackage, label: 'Packages' },
    { href: '/admin/transactions', icon: FiDollarSign, label: 'Transactions' },
    { href: '/admin/sessions', icon: FiUsers, label: 'Sessions' },
    { href: '/admin/traffic', icon: FiActivity, label: 'Traffic' },
    { href: '/admin/reports', icon: FiBarChart2, label: 'Reports' },
    { href: '/admin/vouchers', icon: FiTag, label: 'Vouchers' },
    { href: '/admin/settings', icon: FiSettings, label: 'Settings' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const [admin, setAdmin] = useState<AdminUser | null>(null);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [loading, setLoading] = useState(true);
    const router = useRouter();
    const pathname = usePathname();

    // Login page = /admin exactly
    const isLoginPage = pathname === '/admin';

    useEffect(() => {
        const stored = sessionStorage.getItem('wifi_admin');
        if (stored) {
            setAdmin(JSON.parse(stored));
        } else if (!isLoginPage) {
            router.push('/admin');
        }
        setLoading(false);
    }, [router, isLoginPage]);

    const handleLogout = () => {
        sessionStorage.removeItem('wifi_admin');
        router.push('/admin');
    };

    // Login page — no sidebar, render children directly
    if (isLoginPage) {
        return <>{children}</>;
    }

    // Loading state
    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-500 rounded-full animate-spin" />
            </div>
        );
    }

    // Not logged in
    if (!admin) return null;

    return (
        <div className="min-h-screen bg-gray-50">
            {/* Mobile toggle */}
            <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="md:hidden fixed top-4 left-4 z-50 bg-white border border-gray-200 p-2 rounded-xl shadow-sm text-gray-600"
            >
                {sidebarOpen ? <FiX size={20} /> : <FiMenu size={20} />}
            </button>

            {/* ═══ SIDEBAR ═══ */}
            <aside className={`
                fixed left-0 top-0 h-full w-[260px] bg-white border-r border-gray-200 z-40
                flex flex-col transition-transform duration-300
                ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0
            `}>
                {/* Brand */}
                <div className="flex items-center gap-3 px-5 py-6 border-b border-gray-100">
                    <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shadow-md shadow-emerald-500/20">
                        <FiWifi className="text-white" size={18} />
                    </div>
                    <div>
                        <h1 className="text-gray-900 font-bold text-sm tracking-tight">AlphaBN WiFi</h1>
                        <p className="text-[11px] text-emerald-600 font-medium">Admin Panel</p>
                    </div>
                </div>

                {/* Navigation */}
                <nav className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
                    {navItems.map((item) => {
                        const isActive = pathname === item.href;
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => setSidebarOpen(false)}
                                className={`
                                    flex items-center gap-3 px-3 py-2.5 rounded-xl text-sm font-medium transition-all
                                    ${isActive
                                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-100 shadow-sm'
                                        : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                                    }
                                `}
                            >
                                <item.icon size={18} className={isActive ? 'text-emerald-600' : ''} />
                                {item.label}
                            </Link>
                        );
                    })}
                </nav>

                {/* User / Logout */}
                <div className="border-t border-gray-100 p-4">
                    <div className="flex items-center gap-3 px-2 mb-3">
                        <div className="w-9 h-9 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full flex items-center justify-center text-white text-sm font-bold shadow-sm">
                            {admin.name?.charAt(0) || 'A'}
                        </div>
                        <div className="flex-1 min-w-0">
                            <p className="text-gray-900 text-sm font-semibold truncate">{admin.name}</p>
                            <p className="text-gray-400 text-xs truncate">{admin.username}</p>
                        </div>
                    </div>
                    <button
                        onClick={handleLogout}
                        className="flex items-center gap-2 w-full px-3 py-2.5 rounded-xl text-sm font-medium text-red-500 hover:bg-red-50 hover:text-red-600 transition-all"
                    >
                        <FiLogOut size={16} />
                        Sign Out
                    </button>
                </div>
            </aside>

            {/* ═══ MAIN CONTENT ═══ */}
            <main className="md:ml-[260px] min-h-screen p-6 md:p-8">
                {children}
            </main>

            {/* Mobile overlay */}
            {sidebarOpen && (
                <div
                    className="fixed inset-0 bg-black/30 backdrop-blur-sm z-30 md:hidden"
                    onClick={() => setSidebarOpen(false)}
                />
            )}
        </div>
    );
}
