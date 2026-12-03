import { useEffect } from 'react';
import { NavLink, useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { useProfile } from '../context/ProfileContext';
import { recordRecentActivity } from '../api/recent';

import Avatar from './Avatar';
import { Icon, Logo } from './UI';


const ADMIN_ITEM = { to: '/admin', label: 'Admin', icon: 'shield' };
const NAV_ITEMS = [
    { to: '/', label: 'Home', icon: 'home' },
    { to: '/profile', label: 'Profile', icon: 'user' },
    { to: '/folders', label: 'Folders', icon: 'folder' },
    { to: '/tasks', label: 'Tasks', icon: 'tasks' },
    { to: '/schedule', label: 'Schedule', icon: 'calendar' },
    { to: '/gpa', label: 'GPA', icon: 'calculator' },
    { to: '/math', label: 'Math AI', icon: 'sparkles' },
    { to: '/review', label: 'Review & Feedback', icon: 'star' },
];

function NavItem({ to, label, icon, compact = false }) {
    return (
        <NavLink
            to={to}
            end={to === '/'}
            className={({ isActive }) =>
                `flex items-center gap-3 rounded-lg text-sm font-medium transition ${
                    compact ? 'shrink-0 px-3 py-2' : 'px-3 py-2.5'
                } ${
                    isActive
                        ? 'bg-violet-500/15 text-violet-200'
                        : 'text-slate-400 hover:bg-white/[0.04] hover:text-white'
                }`
            }
        >
            <Icon name={icon} className="size-[18px]" />
            {label}
        </NavLink>
    );
}

// `action` is an optional element shown at the top of the sidebar (the Drive-style "New" button)
export default function AppLayout({ children, action = null }) {
    const { user, logout } = useAuth();
    const { profile } = useProfile();
    const navigate = useNavigate();
    const items = user?.role === 'admin' ? [...NAV_ITEMS, ADMIN_ITEM] : NAV_ITEMS;
    const { pathname } = useLocation();

    const userId = user?.id ?? user?._id;

    useEffect(() => {
    if (!userId || pathname === '/') return;

    const section = pathname.split('/')[1];
    const folderId = pathname.split('/')[2];

    const trackActivity = async () => {
        try {
            // Track opening a specific folder
            if (section === 'folders' && folderId) {
                await recordRecentActivity({
                    type: 'folder',
                    folderId,
                });
                return;
            }

            // Track supported pages
            const supportedPages = [
                '/profile',
                '/folders',
                '/tasks',
                '/schedule',
                '/gpa',
                '/math',
            ];

            if (supportedPages.includes(pathname)) {
                await recordRecentActivity({
                    type: 'page',
                    path: pathname,
                });
            }
        } catch (error) {
            console.error('Failed to record recent activity:', error);
        }
    };

    trackActivity();
}, [pathname, userId]);
    const handleLogout = () => {
        logout();
        navigate('/login', { replace: true });
    };

    return (
        <main className="min-h-screen bg-[#0c1017] text-slate-200">
            <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#0c1017]/90 backdrop-blur">
                <div className="mx-auto flex h-[72px] w-full max-w-7xl items-center justify-between px-5 sm:px-7">
                    <Logo />

                    <div className="flex min-w-0 items-center gap-4">
                        <div className="flex min-w-0 items-center gap-3">
                            <Avatar src={profile?.avatarUrl} name={user?.name} className="size-9" />
                            <div className="hidden min-w-0 sm:block">
                                <p className="truncate text-sm font-medium text-white">
                                    {user?.name || 'Kasper User'}
                                </p>
                                <p className="truncate text-xs text-slate-500">{user?.email}</p>
                            </div>
                            <span className="rounded-full border border-violet-400/20 bg-violet-500/10 px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] text-violet-300">
                                {user?.role || 'student'}
                            </span>
                        </div>

                        <button
                            type="button"
                            onClick={handleLogout}
                            className="flex h-9 items-center gap-2 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-400 transition hover:border-white/15 hover:bg-white/[0.04] hover:text-white"
                        >
                            <Icon name="logout" className="size-4" />
                            <span className="hidden sm:inline">Log out</span>
                        </button>
                    </div>
                </div>
            </header>

            <div className="mx-auto flex w-full max-w-7xl">
                {/* Sidebar (desktop) */}
                <aside className="sticky top-[72px] hidden h-[calc(100vh-72px)] w-60 shrink-0 border-r border-white/[0.07] p-4 md:block">
                    {action && <div className="mb-4">{action}</div>}
                    <nav aria-label="Main" className="space-y-1">
                        {NAV_ITEMS.map((item) => (
                            <NavItem key={item.to} {...item} />
                        ))}
                    </nav>
                </aside>

                <div className="min-w-0 flex-1">
                    {/* Top tab bar (mobile) */}
                    {action && (
                        <div className="px-5 pt-4 md:hidden">
                            <div className="w-40">{action}</div>
                        </div>
                    )}
                    <nav
                        aria-label="Main"
                        className="flex gap-1 overflow-x-auto border-b border-white/[0.07] px-5 py-2 md:hidden"
                    >
                        {NAV_ITEMS.map((item) => (
                            <NavItem key={item.to} {...item} compact />
                        ))}
                    </nav>

                    <div className="flex min-h-[calc(100vh-72px)] flex-col px-5 py-8 sm:px-7 lg:py-10">
                        {children}
                    </div>
                </div>
            </div>
        </main>
    );
}