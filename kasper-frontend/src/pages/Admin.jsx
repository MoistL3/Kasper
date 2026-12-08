import { useEffect, useMemo, useState } from 'react';
import AppLayout from '../components/AppLayout';
import Avatar from '../components/Avatar';
import { Alert, Icon } from '../components/UI';
import { useAuth } from '../context/auth-context';
import * as adminApi from '../api/admin';

const PAGE_SIZE = 20;
const TABS = [
    { id: 'overview', label: 'Overview' },
    { id: 'folders', label: 'Folders' },
    { id: 'tasks', label: 'Tasks' },
    { id: 'schedule', label: 'Schedule' },
    { id: 'reviews', label: 'Reviews' },
];

const STAT_ITEMS = [
    { key: 'users', label: 'Total users', icon: 'user' },
    { key: 'verifiedUsers', label: 'Verified users', icon: 'check' },
    { key: 'activeLast7Days', label: 'Active · 7 days', icon: 'calendar' },
    { key: 'folders', label: 'Folders', icon: 'folder' },
    { key: 'files', label: 'Files', icon: 'file' },
    { key: 'tasks', label: 'Tasks', icon: 'tasks' },
    { key: 'reviews', label: 'Reviews', icon: 'star' },
];

const messageOf = (error, fallback) => error?.response?.data?.message || error?.message || fallback;
const idOf = (item) => String(item?.id ?? item?._id ?? '');
const dateOf = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? '—'
        : date.toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' });
};
const shortDateOf = (value) => {
    if (!value) return '—';
    const date = new Date(value);
    return Number.isNaN(date.getTime())
        ? '—'
        : date.toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });
};
const bytesOf = (value) => {
    const bytes = Number(value) || 0;
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 ** 2) return `${(bytes / 1024).toFixed(1)} KB`;
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
};
const numberOf = (value) => (Number(value) || 0).toLocaleString();

function StatCard({ item, value }) {
    return (
        <article className="rounded-2xl border border-white/[0.07] bg-[#111720] p-4">
            <div className="flex items-center justify-between gap-3">
                <p className="text-xs font-medium text-slate-500">{item.label}</p>
                <span className="flex size-8 items-center justify-center rounded-lg bg-violet-500/10 text-violet-300">
                    <Icon name={item.icon} className="size-4" />
                </span>
            </div>
            <p className="mt-3 text-2xl font-semibold tracking-tight text-white">{numberOf(value)}</p>
        </article>
    );
}

function Badge({ children, tone = 'muted' }) {
    const tones = {
        muted: 'border-white/10 bg-white/[0.04] text-slate-400',
        green: 'border-emerald-400/20 bg-emerald-400/10 text-emerald-300',
        red: 'border-rose-400/20 bg-rose-400/10 text-rose-300',
        violet: 'border-violet-400/20 bg-violet-400/10 text-violet-300',
        amber: 'border-amber-400/20 bg-amber-400/10 text-amber-300',
    };
    return (
        <span className={`inline-flex items-center rounded-full border px-2.5 py-1 text-[11px] font-medium ${tones[tone] || tones.muted}`}>
            {children}
        </span>
    );
}

function SectionHeading({ title, subtitle, action = null }) {
    return (
        <div className="flex flex-wrap items-end justify-between gap-3">
            <div>
                <h2 className="text-sm font-semibold text-white">{title}</h2>
                {subtitle && <p className="mt-1 text-xs text-slate-500">{subtitle}</p>}
            </div>
            {action}
        </div>
    );
}

function EmptyState({ children }) {
    return <p className="rounded-xl border border-dashed border-white/10 px-4 py-8 text-center text-sm text-slate-500">{children}</p>;
}

export default function Admin() {
    const { user: currentUser } = useAuth();
    const currentUserId = idOf(currentUser);

    const [stats, setStats] = useState(null);
    const [auditEntries, setAuditEntries] = useState([]);
    const [usersResult, setUsersResult] = useState({ users: [], total: 0, page: 1, pages: 1 });
    const [dashboardLoading, setDashboardLoading] = useState(true);
    const [dashboardError, setDashboardError] = useState('');
    const [usersLoading, setUsersLoading] = useState(false);

    const [search, setSearch] = useState('');
    const [page, setPage] = useState(1);
    const [selectedUserId, setSelectedUserId] = useState('');
    const [detail, setDetail] = useState(null);
    const [detailLoading, setDetailLoading] = useState(false);
    const [detailError, setDetailError] = useState('');
    const [activeTab, setActiveTab] = useState('overview');
    const [tabCache, setTabCache] = useState({});
    const [tabLoading, setTabLoading] = useState(false);
    const [tabError, setTabError] = useState('');
    const [expandedFolderId, setExpandedFolderId] = useState('');
    const [fileCache, setFileCache] = useState({});
    const [filesLoadingFor, setFilesLoadingFor] = useState('');
    const [statusBusy, setStatusBusy] = useState(false);
    const [actionError, setActionError] = useState('');

    useEffect(() => {
        let cancelled = false;

        Promise.all([adminApi.getAdminStats(), adminApi.getAdminAuditLog()])
            .then(([nextStats, nextAudit]) => {
                if (cancelled) return;
                setStats(nextStats);
                setAuditEntries(Array.isArray(nextAudit) ? nextAudit : []);
            })
            .catch((error) => {
                if (!cancelled) setDashboardError(messageOf(error, 'Could not load admin dashboard.'));
            })
            .finally(() => {
                if (!cancelled) setDashboardLoading(false);
            });

        return () => { cancelled = true; };
    }, []);

    useEffect(() => {
        let cancelled = false;
        const timer = window.setTimeout(() => {
            setUsersLoading(true);
            adminApi.getAdminUsers({ search: search.trim(), page, limit: PAGE_SIZE })
                .then((result) => {
                    if (cancelled) return;
                    setUsersResult({
                        users: Array.isArray(result.users) ? result.users : [],
                        total: Number(result.total) || 0,
                        page: Number(result.page) || page,
                        pages: Math.max(1, Number(result.pages) || 1),
                    });
                })
                .catch((error) => {
                    if (!cancelled) setDashboardError(messageOf(error, 'Could not load users.'));
                })
                .finally(() => {
                    if (!cancelled) setUsersLoading(false);
                });
        }, search ? 250 : 0);

        return () => {
            cancelled = true;
            window.clearTimeout(timer);
        };
    }, [search, page]);

    useEffect(() => {
        if (!selectedUserId) return undefined;

        let cancelled = false;

        adminApi.getAdminUserDetail(selectedUserId)
            .then((result) => {
                if (!cancelled) setDetail(result);
            })
            .catch((error) => {
                if (!cancelled) setDetailError(messageOf(error, 'Could not load this user.'));
            })
            .finally(() => {
                if (!cancelled) setDetailLoading(false);
            });

        return () => { cancelled = true; };
    }, [selectedUserId]);

    useEffect(() => {
        if (!selectedUserId || activeTab === 'overview') return undefined;
        const cacheKey = `${selectedUserId}:${activeTab}`;
        if (Object.prototype.hasOwnProperty.call(tabCache, cacheKey)) return undefined;

        let cancelled = false;

        const loaders = {
            folders: adminApi.getAdminUserFolders,
            tasks: adminApi.getAdminUserTasks,
            schedule: adminApi.getAdminUserSchedule,
            reviews: adminApi.getAdminUserReviews,
        };

        loaders[activeTab](selectedUserId)
            .then((result) => {
                if (!cancelled) setTabCache((current) => ({ ...current, [cacheKey]: result }));
            })
            .catch((error) => {
                if (!cancelled) setTabError(messageOf(error, `Could not load ${activeTab}.`));
            })
            .finally(() => {
                if (!cancelled) setTabLoading(false);
            });

        return () => { cancelled = true; };
    }, [selectedUserId, activeTab, tabCache]);

    const users = usersResult.users;
    const selectedTabData = tabCache[`${selectedUserId}:${activeTab}`];
    const detailUser = detail?.user;
    const isSelectedSelf = selectedUserId && selectedUserId === currentUserId;
    const visibleRange = useMemo(() => {
        if (!usersResult.total) return '0 users';
        const first = (usersResult.page - 1) * PAGE_SIZE + 1;
        const last = Math.min(usersResult.page * PAGE_SIZE, usersResult.total);
        return `${first}–${last} of ${numberOf(usersResult.total)} users`;
    }, [usersResult.page, usersResult.total]);

    const handleSelectUser = (userId) => {
        if (userId === selectedUserId) return;

        setSelectedUserId(userId);
        setDetail(null);
        setDetailLoading(true);
        setDetailError('');
        setActiveTab('overview');
        setTabLoading(false);
        setTabError('');
        setExpandedFolderId('');
        setActionError('');
    };

    const handleTabChange = (tabId) => {
        setActiveTab(tabId);
        setTabError('');
        const cacheKey = `${selectedUserId}:${tabId}`;
        setTabLoading(
            tabId !== 'overview' &&
                Boolean(selectedUserId) &&
                !Object.prototype.hasOwnProperty.call(tabCache, cacheKey)
        );
    };

    const handleStatusChange = async () => {
        if (!detailUser || statusBusy || isSelectedSelf) return;
        setStatusBusy(true);
        setActionError('');
        try {
            const updated = await adminApi.setAdminUserStatus(selectedUserId, !detailUser.isActive);
            setDetail((current) => current ? { ...current, user: updated } : current);
            setUsersResult((current) => ({
                ...current,
                users: current.users.map((item) => idOf(item) === selectedUserId ? { ...item, ...updated } : item),
            }));
        } catch (error) {
            setActionError(messageOf(error, 'Could not update this account status.'));
        } finally {
            setStatusBusy(false);
        }
    };

    const handleToggleFolder = async (folder) => {
        const folderId = idOf(folder);
        if (!folderId) return;
        if (expandedFolderId === folderId) {
            setExpandedFolderId('');
            return;
        }

        setExpandedFolderId(folderId);
        const cacheKey = `${selectedUserId}:${folderId}`;
        if (fileCache[cacheKey]) return;

        setFilesLoadingFor(folderId);
        try {
            const result = await adminApi.getAdminUserFiles(selectedUserId, folderId);
            setFileCache((current) => ({ ...current, [cacheKey]: result }));
        } catch (error) {
            setActionError(messageOf(error, 'Could not load this folder’s files.'));
        } finally {
            setFilesLoadingFor('');
        }
    };

    const refreshDashboard = async () => {
        setDashboardError('');
        try {
            const [nextStats, nextAudit] = await Promise.all([
                adminApi.getAdminStats(),
                adminApi.getAdminAuditLog(),
            ]);
            setStats(nextStats);
            setAuditEntries(Array.isArray(nextAudit) ? nextAudit : []);
        } catch (error) {
            setDashboardError(messageOf(error, 'Could not refresh the dashboard.'));
        }
    };

    return (
        <AppLayout>
            <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-violet-300">Workspace control</p>
                    <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">Admin dashboard</h1>
                    <p className="mt-2 max-w-2xl text-sm text-slate-500">Monitor platform activity and inspect user workspaces.</p>
                </div>
                <button
                    type="button"
                    onClick={refreshDashboard}
                    className="flex h-10 items-center gap-2 rounded-lg border border-white/10 px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[0.05] hover:text-white"
                >
                    <Icon name="settings" className="size-4" />
                    Refresh overview
                </button>
            </div>

            {dashboardError && <div className="mb-5"><Alert message={dashboardError} /></div>}

            <section className="mb-8">
                <SectionHeading title="Platform overview" subtitle="Live counts from the application database" />
                {dashboardLoading && !stats ? (
                    <div className="mt-4 rounded-2xl border border-white/[0.07] bg-[#111720] px-5 py-8 text-sm text-slate-500">Loading overview…</div>
                ) : stats ? (
                    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-7">
                        {STAT_ITEMS.map((item) => <StatCard key={item.key} item={item} value={stats[item.key]} />)}
                    </div>
                ) : (
                    <EmptyState>Statistics are not available right now.</EmptyState>
                )}
                {stats && (
                    <p className="mt-3 text-xs text-slate-500">Stored file data: <span className="font-medium text-slate-300">{bytesOf(stats.storageBytes)}</span></p>
                )}
            </section>

            <div className="grid min-w-0 gap-6 xl:grid-cols-[minmax(0,1.15fr)_minmax(360px,0.85fr)]">
                <section className="min-w-0 rounded-2xl border border-white/[0.07] bg-[#111720] p-4 sm:p-5">
                    <div className="flex flex-wrap items-end justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-semibold text-white">Users</h2>
                            <p className="mt-1 text-xs text-slate-500">Search accounts and select one to inspect its workspace.</p>
                        </div>
                        <Badge>{numberOf(usersResult.total)} total</Badge>
                    </div>

                    <label className="relative mt-5 block">
                        <span className="sr-only">Search users</span>
                        <Icon name="grid" className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500" />
                        <input
                            type="search"
                            value={search}
                            onChange={(event) => { setSearch(event.target.value); setPage(1); }}
                            placeholder="Search by name or email…"
                            className="h-10 w-full rounded-lg border border-white/10 bg-[#0c1017] pl-9 pr-3 text-sm text-white outline-none placeholder:text-slate-600 focus:border-violet-500/60"
                        />
                    </label>

                    <div className="mt-4 overflow-x-auto">
                        <table className="w-full min-w-[590px] border-collapse text-left">
                            <thead>
                            <tr className="border-b border-white/[0.07] text-[11px] uppercase tracking-wide text-slate-500">
                                <th className="px-2 py-3 font-medium">User</th>
                                <th className="px-2 py-3 font-medium">Role</th>
                                <th className="px-2 py-3 font-medium">Email</th>
                                <th className="px-2 py-3 font-medium">Status</th>
                            </tr>
                            </thead>
                            <tbody>
                            {users.map((item) => {
                                const selected = idOf(item) === selectedUserId;
                                return (
                                    <tr key={idOf(item)}>
                                        <td colSpan={4} className="p-0">
                                            <button
                                                type="button"
                                                onClick={() => handleSelectUser(idOf(item))}
                                                aria-pressed={selected}
                                                className={`grid w-full grid-cols-[minmax(170px,1.4fr)_75px_minmax(160px,1.5fr)_95px] items-center border-b border-white/[0.05] px-2 py-3 text-left text-xs transition hover:bg-white/[0.035] ${selected ? 'bg-violet-500/[0.08]' : ''}`}
                                            >
                                                    <span className="flex min-w-0 items-center gap-2.5">
                                                        <Avatar name={item.name} className="size-8" />
                                                        <span className="min-w-0">
                                                            <span className="block truncate font-medium text-slate-200">{item.name}</span>
                                                            <span className="block truncate text-[11px] text-slate-500">{item.email}</span>
                                                        </span>
                                                    </span>
                                                <span className="text-slate-400">{item.role || 'student'}</span>
                                                <span className="text-slate-400">{item.isEmailVerified ? 'Verified' : 'Unverified'}</span>
                                                <span><Badge tone={item.isActive ? 'green' : 'red'}>{item.isActive ? 'Active' : 'Disabled'}</Badge></span>
                                            </button>
                                        </td>
                                    </tr>
                                );
                            })}
                            </tbody>
                        </table>
                        {usersLoading && <p className="py-4 text-center text-xs text-slate-500">Loading users…</p>}
                        {!usersLoading && users.length === 0 && <EmptyState>No users match this search.</EmptyState>}
                    </div>

                    <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
                        <p className="text-xs text-slate-500">{visibleRange}</p>
                        <div className="flex items-center gap-2">
                            <button
                                type="button"
                                disabled={page <= 1 || usersLoading}
                                onClick={() => setPage((value) => Math.max(1, value - 1))}
                                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-35"
                            >Previous</button>
                            <span className="min-w-14 text-center text-xs tabular-nums text-slate-500">{usersResult.page} / {usersResult.pages}</span>
                            <button
                                type="button"
                                disabled={page >= usersResult.pages || usersLoading}
                                onClick={() => setPage((value) => Math.min(usersResult.pages, value + 1))}
                                className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 hover:bg-white/[0.05] disabled:cursor-not-allowed disabled:opacity-35"
                            >Next</button>
                        </div>
                    </div>
                </section>

                <section className="min-w-0 rounded-2xl border border-white/[0.07] bg-[#111720] p-4 sm:p-5">
                    <SectionHeading title="User workspace" subtitle="Read-only inspection with account status controls" />

                    {!selectedUserId ? (
                        <div className="mt-5"><EmptyState>Select a user from the list to view their details.</EmptyState></div>
                    ) : detailLoading ? (
                        <div className="mt-5 rounded-xl border border-white/[0.07] px-4 py-8 text-center text-sm text-slate-500">Loading user details…</div>
                    ) : detailError ? (
                        <div className="mt-5"><Alert message={detailError} /></div>
                    ) : detailUser ? (
                        <>
                            <div className="mt-5 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.07] bg-[#0c1017] p-3">
                                <div className="flex min-w-0 items-center gap-3">
                                    {detail.profile?.avatarUrl ? (
                                        <a
                                            href={detail.profile.avatarUrl}
                                            target="_blank"
                                            rel="noreferrer"
                                            aria-label={`Open ${detailUser.name}'s profile photo`}
                                            title="Open profile photo"
                                            className="shrink-0 rounded-full focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
                                        >
                                            <Avatar name={detailUser.name} src={detail.profile.avatarUrl} className="size-11" />
                                        </a>
                                    ) : (
                                        <Avatar name={detailUser.name} className="size-11" />
                                    )}
                                    <div className="min-w-0">
                                        <p className="truncate text-sm font-semibold text-white">{detailUser.name}</p>
                                        <p className="truncate text-xs text-slate-500">{detailUser.email}</p>
                                        <div className="mt-1 flex flex-wrap gap-1.5">
                                            <Badge tone={detailUser.isActive ? 'green' : 'red'}>{detailUser.isActive ? 'Active' : 'Disabled'}</Badge>
                                            <Badge tone={detailUser.isEmailVerified ? 'violet' : 'amber'}>{detailUser.isEmailVerified ? 'Verified' : 'Unverified'}</Badge>
                                        </div>
                                    </div>
                                </div>
                                <button
                                    type="button"
                                    disabled={statusBusy || isSelectedSelf}
                                    onClick={handleStatusChange}
                                    title={isSelectedSelf ? 'You cannot change your own status' : ''}
                                    className={`rounded-lg border px-3 py-2 text-xs font-medium transition disabled:cursor-not-allowed disabled:opacity-40 ${detailUser.isActive ? 'border-rose-400/20 text-rose-300 hover:bg-rose-400/10' : 'border-emerald-400/20 text-emerald-300 hover:bg-emerald-400/10'}`}
                                >
                                    {statusBusy ? 'Saving…' : detailUser.isActive ? 'Disable account' : 'Enable account'}
                                </button>
                            </div>

                            {actionError && <div className="mt-3"><Alert message={actionError} /></div>}

                            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3">
                                {[
                                    ['Folders', detail.counts?.folders],
                                    ['Files', detail.counts?.files],
                                    ['Tasks', detail.counts?.tasks],
                                    ['Open tasks', detail.counts?.openTasks],
                                    ['Reviews', detail.counts?.reviews],
                                    ['Joined', shortDateOf(detailUser.createdAt)],
                                ].map(([label, value]) => (
                                    <div key={label} className="rounded-lg border border-white/[0.06] bg-[#0c1017] px-3 py-2.5">
                                        <p className="text-[10px] uppercase tracking-wide text-slate-600">{label}</p>
                                        <p className="mt-1 truncate text-sm font-semibold text-slate-200">{value ?? '—'}</p>
                                    </div>
                                ))}
                            </div>

                            <div className="mt-5 flex gap-1 overflow-x-auto border-b border-white/[0.07]">
                                {TABS.map((tab) => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => handleTabChange(tab.id)}
                                        className={`shrink-0 border-b-2 px-3 py-2.5 text-xs font-medium transition ${activeTab === tab.id ? 'border-violet-400 text-violet-200' : 'border-transparent text-slate-500 hover:text-slate-300'}`}
                                    >
                                        {tab.label}
                                    </button>
                                ))}
                            </div>

                            <div className="mt-4 min-h-44">
                                {activeTab === 'overview' && (
                                    <div className="space-y-3 text-xs">
                                        <InfoLine label="College" value={detailUser.college} />
                                        <InfoLine label="Department" value={detailUser.department} />
                                        <InfoLine label="Last login" value={dateOf(detailUser.lastLoginAt)} />
                                        <InfoLine label="Created" value={dateOf(detailUser.createdAt)} />
                                        <div className="rounded-lg border border-white/[0.06] bg-[#0c1017] p-3">
                                            <p className="mb-2 text-[10px] uppercase tracking-wide text-slate-600">Profile bio</p>
                                            <p className="whitespace-pre-wrap leading-6 text-slate-300">{detail.profile?.bio || 'No bio added.'}</p>
                                        </div>
                                    </div>
                                )}

                                {tabLoading && <p className="py-8 text-center text-xs text-slate-500">Loading {activeTab}…</p>}
                                {tabError && <Alert message={tabError} />}

                                {!tabLoading && !tabError && activeTab === 'folders' && (
                                    <FolderList
                                        folders={Array.isArray(selectedTabData) ? selectedTabData : []}
                                        expandedFolderId={expandedFolderId}
                                        onToggle={handleToggleFolder}
                                        filesLoadingFor={filesLoadingFor}
                                        fileCache={fileCache}
                                        selectedUserId={selectedUserId}
                                    />
                                )}
                                {!tabLoading && !tabError && activeTab === 'tasks' && <TaskList tasks={Array.isArray(selectedTabData) ? selectedTabData : []} />}
                                {!tabLoading && !tabError && activeTab === 'schedule' && <SchedulePanel schedule={selectedTabData} />}
                                {!tabLoading && !tabError && activeTab === 'reviews' && <ReviewList reviews={Array.isArray(selectedTabData) ? selectedTabData : []} />}
                            </div>
                        </>
                    ) : null}
                </section>
            </div>

            <section className="mt-8 rounded-2xl border border-white/[0.07] bg-[#111720] p-4 sm:p-5">
                <SectionHeading title="Recent admin activity" subtitle="The latest recorded administrative actions" />
                <div className="mt-4 divide-y divide-white/[0.06]">
                    {auditEntries.map((entry) => (
                        <div key={idOf(entry) || `${entry.adminEmail}-${entry.createdAt}`} className="flex flex-wrap items-center justify-between gap-2 py-3 first:pt-0 last:pb-0">
                            <div className="min-w-0">
                                <p className="text-xs font-medium text-slate-200">{String(entry.action || 'Admin action').replaceAll('_', ' ')}</p>
                                <p className="mt-1 truncate text-[11px] text-slate-500">
                                    {entry.adminEmail || 'Unknown admin'}
                                    {entry.targetUser?.email ? ` · ${entry.targetUser.email}` : ''}
                                </p>
                            </div>
                            <time className="text-[11px] text-slate-600">{dateOf(entry.createdAt)}</time>
                        </div>
                    ))}
                    {auditEntries.length === 0 && <EmptyState>No administrative actions have been recorded yet.</EmptyState>}
                </div>
            </section>
        </AppLayout>
    );
}

function InfoLine({ label, value }) {
    return (
        <div className="flex flex-wrap justify-between gap-2 border-b border-white/[0.05] py-2 last:border-0">
            <span className="text-slate-500">{label}</span>
            <span className="text-right text-slate-300">{value || '—'}</span>
        </div>
    );
}

function FolderList({ folders, expandedFolderId, onToggle, filesLoadingFor, fileCache, selectedUserId }) {
    if (!folders.length) return <EmptyState>This user has no folders.</EmptyState>;

    return (
        <div className="space-y-2">
            {folders.map((folder) => {
                const folderId = idOf(folder);
                const cacheKey = `${selectedUserId}:${folderId}`;
                const fileResult = fileCache[cacheKey];
                const expanded = expandedFolderId === folderId;
                return (
                    <div key={folderId} className="overflow-hidden rounded-lg border border-white/[0.07] bg-[#0c1017]">
                        <button
                            type="button"
                            onClick={() => onToggle(folder)}
                            aria-expanded={expanded}
                            className="flex w-full items-center justify-between gap-3 px-3 py-3 text-left hover:bg-white/[0.03]"
                        >
                            <span className="flex min-w-0 items-center gap-2">
                                <Icon name="folder" className="size-4 shrink-0 text-violet-300" />
                                <span className="truncate text-xs font-medium text-slate-200">{folder.name}</span>
                            </span>
                            <span className="flex shrink-0 items-center gap-2 text-[11px] text-slate-500">
                                {folder.fileCount ?? 0} files
                                <Icon name="chevron" className={`size-3 transition ${expanded ? '-rotate-90' : 'rotate-180'}`} />
                            </span>
                        </button>
                        {expanded && (
                            <div className="border-t border-white/[0.06] px-3 py-2">
                                {filesLoadingFor === folderId && <p className="py-2 text-xs text-slate-500">Loading files…</p>}
                                {fileResult?.files?.length > 0 && fileResult.files.map((file) => (
                                    <div key={idOf(file) || file.name} className="flex items-center justify-between gap-3 py-2 text-xs">
                                        <a
                                            href={file.url}
                                            target="_blank"
                                            rel="noreferrer"
                                            className="flex min-w-0 items-center gap-2 text-violet-300 transition hover:text-violet-200 hover:underline"
                                        >
                                            <Icon name="file" className="size-3.5 shrink-0 text-slate-500" />
                                            <span className="truncate">{file.name}</span>
                                        </a>
                                        <span className="shrink-0 text-slate-600">{bytesOf(file.size)}</span>
                                    </div>
                                ))}
                                {fileResult && !fileResult.files?.length && <p className="py-2 text-xs text-slate-500">This folder is empty.</p>}
                            </div>
                        )}
                    </div>
                );
            })}
        </div>
    );
}

function TaskList({ tasks }) {
    if (!tasks.length) return <EmptyState>This user has no tasks.</EmptyState>;
    return (
        <div className="space-y-2">
            {tasks.map((task) => (
                <div key={idOf(task)} className="flex items-start justify-between gap-3 rounded-lg border border-white/[0.06] bg-[#0c1017] px-3 py-3">
                    <div className="min-w-0">
                        <p className={`text-xs font-medium ${task.completed ? 'text-slate-500 line-through' : 'text-slate-200'}`}>{task.title}</p>
                        <p className="mt-1 text-[11px] text-slate-600">Due {shortDateOf(task.deadline)}</p>
                    </div>
                    <div className="flex shrink-0 flex-col items-end gap-1.5">
                        <Badge tone={task.completed ? 'green' : 'muted'}>{task.completed ? 'Completed' : 'Open'}</Badge>
                        <span className="text-[10px] capitalize text-slate-500">{task.priority || 'medium'} priority</span>
                    </div>
                </div>
            ))}
        </div>
    );
}

function SchedulePanel({ schedule }) {
    if (!schedule) return <EmptyState>No schedule information is available.</EmptyState>;
    return (
        <div className="space-y-3">
            <div className="rounded-lg border border-white/[0.06] bg-[#0c1017] p-3">
                <p className="mb-2 text-[10px] uppercase tracking-wide text-slate-600">Schedule notes</p>
                <p className="whitespace-pre-wrap text-xs leading-6 text-slate-300">{schedule.notes || 'No notes added.'}</p>
            </div>
            {schedule.imageUrl && (
                <a href={schedule.imageUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-xs text-violet-300 hover:text-violet-200">
                    <Icon name="image" className="size-4" /> Open schedule image
                </a>
            )}
        </div>
    );
}

function ReviewList({ reviews }) {
    if (!reviews.length) return <EmptyState>This user has not submitted a review.</EmptyState>;
    return (
        <div className="space-y-2">
            {reviews.map((review) => (
                <article key={idOf(review)} className="rounded-lg border border-white/[0.06] bg-[#0c1017] p-3">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <p className="text-xs font-medium text-slate-200">{review.title || review.category || 'Review'}</p>
                        <Badge tone="amber">{review.rating ?? '—'} / 5</Badge>
                    </div>
                    {review.message && <p className="mt-2 whitespace-pre-wrap text-xs leading-5 text-slate-400">{review.message}</p>}
                    <p className="mt-2 text-[10px] text-slate-600">{review.page || 'General'} · {shortDateOf(review.createdAt)}</p>
                </article>
            ))}
        </div>
    );
}