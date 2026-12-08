import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import { Icon } from '../components/UI';
import { useAuth } from '../context/auth-context';
import { getRecentActivities } from '../api/recent';

const TOOLS = [
    {
        title: 'My Folders',
        description: 'Organize your lectures, notes and study materials.',
        icon: 'folder',
        path: '/folders',
        color: 'violet',
    },
    {
        title: 'Tasks',
        description: 'Keep track of assignments and upcoming deadlines.',
        icon: 'tasks',
        path: '/tasks',
        color: 'blue',
    },
    {
        title: 'Study Schedule',
        description: 'Keep your study schedule and important notes organized.',
        icon: 'calendar',
        path: '/schedule',
        color: 'emerald',
    },
    {
        title: 'GPA Calculator',
        description: 'Calculate your semester and cumulative GPA.',
        icon: 'calculator',
        path: '/gpa',
        color: 'amber',
    },
    {
        title: 'Math AI',
        description: 'Get step-by-step help with mathematical problems.',
        icon: 'sparkles',
        path: '/math',
        color: 'pink',
    },
];

const COLORS = {
    violet: 'border-violet-500/20 bg-violet-500/10 text-violet-300',
    blue: 'border-blue-500/20 bg-blue-500/10 text-blue-300',
    emerald: 'border-emerald-500/20 bg-emerald-500/10 text-emerald-300',
    amber: 'border-amber-500/20 bg-amber-500/10 text-amber-300',
    pink: 'border-pink-500/20 bg-pink-500/10 text-pink-300',
};

function timeAgo(date) {
    const seconds = Math.floor((Date.now() - new Date(date).getTime()) / 1000);

    if (!Number.isFinite(seconds) || seconds < 0) return 'Recently';
    if (seconds < 60) return 'Just now';
    if (seconds < 3600) return `${Math.floor(seconds / 60)} minutes ago`;
    if (seconds < 86400) return `${Math.floor(seconds / 3600)} hours ago`;
    if (seconds < 604800) return `${Math.floor(seconds / 86400)} days ago`;

    return new Date(date).toLocaleDateString();
}

export default function Home() {
    const { user } = useAuth();
    const workspaceRef = useRef(null);

    const userId = user?.id ?? user?._id;

    const [recent, setRecent] = useState([]);
    const [recentLoadedFor, setRecentLoadedFor] = useState(null);
    const recentLoading = Boolean(userId && recentLoadedFor !== userId);
    const visibleRecent = userId && recentLoadedFor === userId ? recent : [];

    useEffect(() => {
        if (!userId) return undefined;

        let isMounted = true;
        const loadRecentActivities = async () => {
            try {
                const activities = await getRecentActivities();
                if (isMounted) setRecent(activities);
            } catch (error) {
                console.error('Failed to load recent activities:', error);
                if (isMounted) setRecent([]);
            } finally {
                if (isMounted) setRecentLoadedFor(userId);
            }
        };

        loadRecentActivities();
        return () => {
            isMounted = false;
        };
    }, [userId]);

    const firstName = user?.name?.trim().split(/\s+/)[0] || 'there';

    function handleGetStarted() {
        workspaceRef.current?.scrollIntoView({
            behavior: 'smooth',
            block: 'start',
        });
    }

    return (
        <AppLayout>
            <div className="w-full space-y-10">

                {/* Welcome Hero */}
                <section className="relative overflow-hidden rounded-3xl border border-violet-400/15 bg-[radial-gradient(circle_at_top_right,rgba(139,92,246,0.18),transparent_40%),linear-gradient(135deg,#171d2a,#10151e)] p-7 sm:p-10">

                    <div className="absolute -right-16 -top-20 size-64 rounded-full bg-violet-500/10 blur-3xl" />

                    <div className="relative max-w-2xl">
                        <p className="mb-3 text-xs font-semibold uppercase tracking-[0.18em] text-violet-400">
                            Your academic workspace
                        </p>

                        <h1 className="text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                            Welcome back, {firstName}!
                            <span className="ml-2">👋</span>
                        </h1>

                        <p className="mt-4 max-w-xl text-sm leading-7 text-slate-400 sm:text-base">
                            Everything you need for your academic journey,
                            all in one place. Organize your studies, manage
                            your tasks and make learning easier with Kasper.
                        </p>

                        {user?.college && (
                            <p className="mt-4 text-xs font-medium text-violet-300">
                                {user.college}
                                {user.department ? ` · ${user.department}` : ''}
                            </p>
                        )}

                        <button
                            type="button"
                            onClick={handleGetStarted}
                            className="mt-7 inline-flex h-11 items-center gap-3 rounded-xl bg-violet-500 px-5 text-sm font-semibold text-white shadow-lg shadow-violet-950/30 transition hover:bg-violet-400"
                        >
                            Get Started
                            <Icon name="arrow" className="size-4" />
                        </button>
                    </div>
                </section>

                {/* Workspace Tools */}
                <section ref={workspaceRef} id="workspace" className="scroll-mt-8">
                    <div className="mb-5">
                        <p className="text-xs font-medium uppercase tracking-[0.14em] text-violet-400">
                            Your workspace
                        </p>
                        <h2 className="mt-2 text-xl font-semibold text-white">
                            Explore Kasper
                        </h2>
                        <p className="mt-1 text-sm text-slate-500">
                            Everything you need to organize your academic life.
                        </p>
                    </div>

                    <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
                        {TOOLS.map((tool) => (
                            <Link
                                key={tool.path}
                                to={tool.path}
                                className="group rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-5 transition duration-200 hover:-translate-y-1 hover:border-violet-400/30 hover:bg-[#151c28]"
                            >
                                <div className="flex items-start justify-between">
                                    <div className={`flex size-11 items-center justify-center rounded-xl border ${COLORS[tool.color]}`}>
                                        <Icon name={tool.icon} className="size-5" />
                                    </div>

                                    <Icon
                                        name="arrow"
                                        className="size-4 -rotate-45 text-slate-600 transition group-hover:text-violet-300"
                                    />
                                </div>

                                <h3 className="mt-5 text-base font-semibold text-white">
                                    {tool.title}
                                </h3>

                                <p className="mt-2 text-sm leading-6 text-slate-500">
                                    {tool.description}
                                </p>
                            </Link>
                        ))}
                    </div>
                </section>

                {/* Recently Opened */}
                <section>
                    <div className="mb-5 flex items-center justify-between">
                        <div>
                            <p className="text-xs font-medium uppercase tracking-[0.14em] text-violet-400">
                                Pick up where you left off
                            </p>
                            <h2 className="mt-2 text-xl font-semibold text-white">
                                Recently Opened
                            </h2>
                        </div>
                    </div>
                    
                    
                    {recentLoading ? (
                        <p className="text-sm text-slate-400">
                            Loading recent activity...
                        </p>
                    ) :
                    visibleRecent.length > 0 ? (
                        <div className="overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11161f]/90">
                            {visibleRecent.map((item, index) => (
                                <Link
                                    key={item.path}
                                    to={item.path}
                                    className={`flex items-center gap-4 px-4 py-4 transition hover:bg-white/[0.04] sm:px-5 ${
                                        index !== visibleRecent.length - 1
                                            ? 'border-b border-white/[0.06]'
                                            : ''
                                    }`}
                                >
                                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl border border-white/[0.07] bg-[#1a2230] text-violet-300">
                                        <Icon name={item.icon || 'file'} className="size-5" />
                                    </div>

                                    <div className="min-w-0 flex-1">
                                        <p className="truncate text-sm font-medium text-white">
                                            {item.title}
                                        </p>
                                        <p className="mt-1 text-xs text-slate-500">
                                            {item.subtitle}
                                        </p>
                                    </div>

                                    <span className="hidden shrink-0 text-xs text-slate-500 sm:block">
                                        {timeAgo(item.lastOpenedAt)}
                                    </span>

                                    <Icon name="arrow" className="size-4 shrink-0 text-slate-600" />
                                </Link>
                            ))}
                        </div>
                    ) : (
                        <div className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 bg-[#11161f]/50 px-5 py-12 text-center">
                            <div className="flex size-12 items-center justify-center rounded-2xl bg-violet-500/10 text-violet-300">
                                <Icon name="file" className="size-6" />
                            </div>

                            <h3 className="mt-4 text-sm font-semibold text-white">
                                Nothing here yet
                            </h3>

                            <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
                                Your recently opened tools and pages will appear here.
                                Start exploring your workspace!
                            </p>
                        </div>
                    )
                }
                </section>

            </div>
        </AppLayout>
    );
}