import { useEffect, useRef } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';
import { useProfile } from '../context/profile-context';
import { recordRecentActivity } from '../api/recent';

import Avatar from './Avatar';
import { Icon, Logo } from './UI';

const PROFILE_ITEM = { to: '/profile', label: 'Profile', icon: 'user' };

const NAV_ITEMS = [
    { to: '/', label: 'Home', icon: 'home' },
    PROFILE_ITEM,
    { to: '/folders', label: 'Folders', icon: 'folder' },
    { to: '/tasks', label: 'Tasks', icon: 'tasks' },
    { to: '/schedule', label: 'Schedule', icon: 'calendar' },
    { to: '/gpa', label: 'GPA', icon: 'calculator' },
    { to: '/math', label: 'Math AI', icon: 'sparkles' },
    { to: '/review', label: 'Review & Feedback', icon: 'star' },
];

const ADMIN_ITEM = { to: '/admin', label: 'Admin', icon: 'settings' };
const TRACKED_PAGES = ['/profile', '/folders', '/tasks', '/schedule', '/gpa', '/math'];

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

export default function AppLayout({ children, action = null }) {
    const { user, logout } = useAuth();
    const { profile } = useProfile();
    const navigate = useNavigate();
    const { pathname } = useLocation();
    const lastTrackedRef = useRef('');

    const userId = user?.id ?? user?._id;
    const navItems = user?.role === 'admin' ? [ADMIN_ITEM, PROFILE_ITEM] : NAV_ITEMS;

    useEffect(() => {
        if (!userId) {
            lastTrackedRef.current = '';
            return;
        }

        const section = pathname.split('/')[1];
        const folderId = pathname.split('/')[2];
        let record;

        if (section === 'folders' && folderId) {
            record = () => recordRecentActivity({ type: 'folder', folderId });
        } else if (TRACKED_PAGES.includes(pathname)) {
            record = () => recordRecentActivity({ type: 'page', path: pathname });
        }

        // The API intentionally accepts only a fixed list of page paths.
        // Reset on untracked pages so returning to a page records a fresh visit.
        if (!record) {
            lastTrackedRef.current = '';
            return;
        }

        const visitKey = `${userId}:${pathname}`;
        if (lastTrackedRef.current === visitKey) return;
        lastTrackedRef.current = visitKey;

        record().catch((error) => {
            console.error('Failed to record recent activity:', error);
        });
    }, [pathname, userId]);

    const handleLogout = () => {
        logout();
        navigate('/login', { replace: true });
    };

    return (
        <main className="min-h-screen w-full max-w-none overflow-x-clip bg-[#0c1017] text-slate-200">
            <header className="sticky top-0 z-20 border-b border-white/[0.07] bg-[#0c1017]/90 backdrop-blur">
                <div className="flex h-[72px] w-full max-w-none items-center justify-between px-5 sm:px-6 lg:px-8">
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

            <div className="flex w-full max-w-none">
                <aside className="sticky top-[72px] hidden h-[calc(100vh-72px)] w-60 shrink-0 border-r border-white/[0.07] p-4 md:block">
                    {action && <div className="mb-4">{action}</div>}
                    <nav aria-label="Main" className="space-y-1">
                        {navItems.map((item) => <NavItem key={item.to} {...item} />)}
                    </nav>
                </aside>

                <div className="min-w-0 w-full flex-1 overflow-x-hidden">
                    {action && (
                        <div className="px-5 pt-4 sm:px-6 md:hidden">
                            <div className="w-40">{action}</div>
                        </div>
                    )}
                    <nav
                        aria-label="Main"
                        className="flex gap-1 overflow-x-auto border-b border-white/[0.07] px-5 py-2 sm:px-6 md:hidden"
                    >
                        {navItems.map((item) => <NavItem key={item.to} {...item} compact />)}
                    </nav>

                    <div className="flex min-h-[calc(100vh-72px)] w-full flex-col px-5 py-8 sm:px-6 lg:px-8 lg:py-10">
                        {children}
                    </div>
                </div>
            </div>
        </main>
    );
}