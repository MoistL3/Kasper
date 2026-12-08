import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import Avatar from '../components/Avatar';
import SearchInput from '../components/SearchInput';
import { Alert, Icon } from '../components/UI';
import * as adminApi from '../api/admin';

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;

const formatBytes = (bytes) => {
    if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
    if (bytes < 1024 ** 3) return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
    return `${(bytes / 1024 ** 3).toFixed(2)} GB`;
};

const formatDate = (iso) =>
    iso
        ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
        : '—';

const BADGE = 'rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider';

export default function AdminUsers() {
    const [stats, setStats] = useState(null);
    const [data, setData] = useState(null); // { users, total, page, pages }
    const [error, setError] = useState('');
    const [query, setQuery] = useState('');
    const [search, setSearch] = useState(''); // the debounced query
    const [page, setPage] = useState(1);

    useEffect(() => {
        let cancelled = false;
        adminApi
            .getStats()
            .then((result) => !cancelled && setStats(result))
            .catch(() => {});
        return () => {
            cancelled = true;
        };
    }, []);

    // Wait 300ms after the last keystroke before searching
    useEffect(() => {
        const timer = setTimeout(() => {
            setSearch(query.trim());
            setPage(1);
        }, 300);
        return () => clearTimeout(timer);
    }, [query]);

    useEffect(() => {
        let cancelled = false;
        adminApi
            .listUsers({ search, page })
            .then((result) => {
                if (cancelled) return;
                setData(result);
                setError('');
            })
            .catch((err) => {
                if (!cancelled) setError(errorMessage(err, 'Could not load users.'));
            });
        return () => {
            cancelled = true;
        };
    }, [search, page]);

    const cards = stats && [
        ['Users', stats.users],
        ['Verified', stats.verifiedUsers],
        ['Active (7d)', stats.activeLast7Days],
        ['Folders', stats.folders],
        ['Files', stats.files],
        ['Tasks', stats.tasks],
        ['Storage', formatBytes(stats.storageBytes)],
    ];

    return (
        <AppLayout>
            <div className="mb-8">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">Admin</p>
                <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">Users</h1>
            </div>

            {cards && (
                <div className="mb-6 grid w-full max-w-none grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-7">
                    {cards.map(([label, value]) => (
                        <div key={label} className="rounded-xl border border-white/[0.08] bg-[#11161f]/90 p-4">
                            <p className="text-xs text-slate-500">{label}</p>
                            <p className="mt-1 text-lg font-semibold text-white">{value}</p>
                        </div>
                    ))}
                </div>
            )}

            <div className="mb-4 flex w-full max-w-none flex-wrap items-center justify-between gap-3">
                <p className="text-sm text-slate-500">{data ? `${data.total} user${data.total === 1 ? '' : 's'}` : ''}</p>
                <SearchInput
                    value={query}
                    onChange={setQuery}
                    label="Search users"
                    placeholder="Search by name or email"
                    className="w-full sm:w-80"
                />
            </div>

            {error && (
                <div className="mb-4 w-full max-w-none">
                    <Alert message={error} />
                </div>
            )}

            {!data && !error && (
                <div className="flex justify-center py-12">
                    <div className="size-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
                </div>
            )}

            {data && (
                <>
                    <section className="w-full max-w-none overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11161f]/90">
                        {data.users.length === 0 ? (
                            <p className="px-6 py-12 text-center text-sm text-slate-500">No users found.</p>
                        ) : (
                            <ul>
                                {data.users.map((user) => (
                                    <li key={user.id} className="border-b border-white/[0.06] last:border-b-0">
                                        <Link
                                            to={`/admin/users/${user.id}`}
                                            className="flex items-center gap-3 px-4 py-3 transition hover:bg-white/[0.04]"
                                        >
                                            <Avatar name={user.name} className="size-9" />
                                            <div className="min-w-0 flex-1">
                                                <p className="truncate text-sm font-medium text-white">{user.name}</p>
                                                <p className="truncate text-xs text-slate-500">{user.email}</p>
                                            </div>
                                            <div className="hidden flex-wrap justify-end gap-1.5 sm:flex">
                                                {user.role === 'admin' && (
                                                    <span className={`${BADGE} border-violet-400/30 text-violet-300`}>admin</span>
                                                )}
                                                {!user.isEmailVerified && (
                                                    <span className={`${BADGE} border-amber-400/30 text-amber-300`}>unverified</span>
                                                )}
                                                {!user.isActive && (
                                                    <span className={`${BADGE} border-red-400/30 text-red-300`}>disabled</span>
                                                )}
                                            </div>
                                            <span className="hidden w-28 text-right text-xs text-slate-500 md:block">
                                                {formatDate(user.lastLoginAt)}
                                            </span>
                                            <Icon name="arrow" className="size-4 shrink-0 text-slate-600" />
                                        </Link>
                                    </li>
                                ))}
                            </ul>
                        )}
                    </section>

                    {data.pages > 1 && (
                        <div className="mt-4 flex w-full max-w-none items-center justify-between text-xs text-slate-400">
                            <button
                                type="button"
                                disabled={data.page <= 1}
                                onClick={() => setPage((p) => p - 1)}
                                className="h-9 rounded-lg border border-white/[0.09] px-4 transition hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Previous
                            </button>
                            <span>
                                Page {data.page} of {data.pages}
                            </span>
                            <button
                                type="button"
                                disabled={data.page >= data.pages}
                                onClick={() => setPage((p) => p + 1)}
                                className="h-9 rounded-lg border border-white/[0.09] px-4 transition hover:bg-white/[0.04] disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                Next
                            </button>
                        </div>
                    )}
                </>
            )}
        </AppLayout>
    );
}