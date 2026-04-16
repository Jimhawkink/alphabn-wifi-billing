'use client';

import { useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Link from 'next/link';
import {
    FiWifi, FiGrid, FiPackage, FiDollarSign, FiUsers,
    FiTag, FiSettings, FiLogOut, FiMenu, FiActivity, FiBarChart2, FiShield,
    FiChevronLeft, FiChevronRight
} from 'react-icons/fi';

interface AdminUser { id: number; username: string; name: string; }

const navItems = [
    { href: '/admin/dashboard', icon: FiGrid, label: 'Dashboard' },
    { href: '/admin/packages', icon: FiPackage, label: 'Packages' },
    { href: '/admin/transactions', icon: FiDollarSign, label: 'Transactions' },
    { href: '/admin/sessions', icon: FiUsers, label: 'Sessions' },
    { href: '/admin/traffic', icon: FiActivity, label: 'Traffic' },
    { href: '/admin/reports', icon: FiBarChart2, label: 'Reports' },
    { href: '/admin/vouchers', icon: FiTag, label: 'Vouchers' },
    { href: '/admin/recovery', icon: FiShield, label: 'Recovery' },
    { href: '/admin/settings', icon: FiSettings, label: 'Settings' },
];

export default function AdminLayout({ children }: { children: React.ReactNode }) {
    const [admin, setAdmin] = useState<AdminUser | null>(null);
    const [sidebarOpen, setSidebarOpen] = useState(false);
    const [collapsed, setCollapsed] = useState(false);
    const [loading, setLoading] = useState(true);
    const router = useRouter();
    const pathname = usePathname();
    const isLoginPage = pathname === '/admin';

    useEffect(() => {
        const stored = sessionStorage.getItem('wifi_admin');
        if (stored) setAdmin(JSON.parse(stored));
        else if (!isLoginPage) router.push('/admin');
        setLoading(false);
    }, [router, isLoginPage]);

    const handleLogout = () => {
        sessionStorage.removeItem('wifi_admin');
        router.push('/admin');
    };

    if (isLoginPage) return <>{children}</>;

    if (loading) {
        return (
            <div className="min-h-screen bg-gray-50 flex items-center justify-center">
                <div className="w-8 h-8 border-3 border-emerald-200 border-t-emerald-500 rounded-full animate-spin" />
            </div>
        );
    }

    if (!admin) return null;

    const sideW = collapsed ? 'w-[72px]' : 'w-[250px]';
    const mainML = collapsed ? 'md:ml-[72px]' : 'md:ml-[250px]';

    return (
        <div className="min-h-screen bg-gray-50 flex">
            {/* Mobile toggle */}
            <button
                onClick={() => setSidebarOpen(!sidebarOpen)}
                className="md:hidden fixed top-4 left-4 z-50 bg-white border border-gray-200 p-2 rounded-xl shadow-sm text-gray-600 hover:bg-gray-50"
            >
                <FiMenu size={20} />
            </button>

            {/* ═══ SIDEBAR ═══ */}
            <aside className={`
                fixed left-0 top-0 h-full ${sideW} bg-white border-r border-gray-200 z-40
                flex flex-col transition-all duration-300 ease-in-out
                ${sidebarOpen ? 'translate-x-0' : '-translate-x-full'} md:translate-x-0
            `}>
                {/* Brand */}
                <div className={`flex items-center ${collapsed ? 'justify-center px-2' : 'px-5'} py-5 border-b border-gray-100`}>
                    <div className="w-9 h-9 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-xl flex items-center justify-center shadow-sm shadow-emerald-500/20 flex-shrink-0">
                        <FiWifi className="text-white" size={16} />
                    </div>
                    {!collapsed && (
                        <div className="ml-3">
                            <h1 className="text-gray-900 font-bold text-sm tracking-tight leading-none">AlphaBN WiFi</h1>
                            <p className="text-[10px] text-emerald-600 font-medium mt-0.5">Admin Panel</p>
                        </div>
                    )}
                </div>

                {/* Navigation */}
                <nav className={`flex-1 ${collapsed ? 'px-2' : 'px-3'} py-3 space-y-0.5 overflow-y-auto`}>
                    {navItems.map((item) => {
                        const isActive = pathname === item.href || pathname.startsWith(item.href + '/');
                        return (
                            <Link
                                key={item.href}
                                href={item.href}
                                onClick={() => setSidebarOpen(false)}
                                title={collapsed ? item.label : undefined}
                                className={`
                                    flex items-center ${collapsed ? 'justify-center' : ''} gap-3 ${collapsed ? 'px-2' : 'px-3'} py-2.5 rounded-xl text-[13px] font-medium transition-all
                                    ${isActive
                                        ? 'bg-emerald-50 text-emerald-700 shadow-sm'
                                        : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                                    }
                                `}
                            >
                                <item.icon size={18} className={`flex-shrink-0 ${isActive ? 'text-emerald-600' : ''}`} />
                                {!collapsed && <span>{item.label}</span>}
                            </Link>
                        );
                    })}
                </nav>

                {/* User / Logout */}
                <div className="border-t border-gray-100 p-3">
                    {!collapsed && (
                        <div className="flex items-center gap-3 px-2 mb-2">
                            <div className="w-8 h-8 bg-gradient-to-br from-emerald-500 to-teal-600 rounded-full flex items-center justify-center text-white text-xs font-bold flex-shrink-0">
                                {admin.name?.charAt(0) || 'A'}
                            </div>
                            <div className="flex-1 min-w-0">
                                <p className="text-gray-900 text-xs font-semibold truncate">{admin.name}</p>
                                <p className="text-gray-400 text-[10px] truncate">{admin.username}</p>
                            </div>
                        </div>
                    )}
                    <button
                        onClick={handleLogout}
                        title={collapsed ? 'Sign Out' : undefined}
                        className={`flex items-center ${collapsed ? 'justify-center' : ''} gap-2 w-full px-3 py-2 rounded-xl text-xs font-medium text-red-500 hover:bg-red-50 hover:text-red-600 transition-all`}
                    >
                        <FiLogOut size={15} />
                        {!collapsed && <span>Sign Out</span>}
                    </button>
                </div>

                {/* Collapse Toggle — desktop only */}
                <button
                    onClick={() => setCollapsed(!collapsed)}
                    className="hidden md:flex absolute -right-3 top-20 w-6 h-6 bg-white border border-gray-200 rounded-full items-center justify-center shadow-sm text-gray-400 hover:text-gray-700 hover:shadow transition-all z-50"
                >
                    {collapsed ? <FiChevronRight size={12} /> : <FiChevronLeft size={12} />}
                </button>
            </aside>

            {/* ═══ MAIN CONTENT ═══ */}
            <main className={`flex-1 ${mainML} min-h-screen transition-all duration-300 ease-in-out`}>
                <div className="p-5 md:p-7">
                    {children}
                </div>
            </main>

            {/* Mobile overlay */}
            {sidebarOpen && (
                <div className="fixed inset-0 bg-black/20 backdrop-blur-sm z-30 md:hidden" onClick={() => setSidebarOpen(false)} />
            )}
        </div>
    );
}
