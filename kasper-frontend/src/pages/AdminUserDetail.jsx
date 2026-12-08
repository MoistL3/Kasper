import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import Avatar from '../components/Avatar';
import { Alert, Icon } from '../components/UI';
import * as adminApi from '../api/admin';

const TABS = [
    ['overview', 'Overview'],
    ['folders', 'Folders & files'],
    ['tasks', 'Tasks'],
    ['schedule', 'Schedule'],
    ['reviews', 'Feedback'],
];

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;

const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 ** 2) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / 1024 ** 2).toFixed(1)} MB`;
};

const formatDate = (iso) =>
    iso
        ? new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })
        : '—';

const CARD = 'rounded-2xl border border-white/[0.08] bg-[#11161f]/90';

function useLoad(loader, deps) {
    const [state, setState] = useState({ data: null, error: '' });

    useEffect(() => {
        let cancelled = false;
        loader()
            .then((data) => !cancelled && setState({ data, error: '' }))
            .catch((err) => !cancelled && setState({ data: null, error: errorMessage(err, 'Could not load this data.') }));
        return () => {
            cancelled = true;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, deps);

    return state;
}

function Loaded({ state, children }) {
    if (state.error) return <Alert message={state.error} />;
    if (state.data === null) {
        return (
            <div className="flex justify-center py-12">
                <div className="size-7 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
            </div>
        );
    }
    return children(state.data);
}

const Empty = ({ text }) => <p className={`${CARD} px-6 py-10 text-center text-sm text-slate-500`}>{text}</p>;

function Overview({ detail }) {
    const { user, profile, counts } = detail;
    const rows = [
        ['College', user.college],
        ['Department', user.department],
        ['Role', user.role],
        ['Email verified', user.isEmailVerified ? 'Yes' : 'No'],
        ['Last login', formatDate(user.lastLoginAt)],
        ['Registered', formatDate(user.createdAt)],
    ];
    const cards = [
        ['Folders', counts.folders],
        ['Files', counts.files],
        ['Tasks', `${counts.openTasks} open / ${counts.tasks}`],
        ['Feedback', counts.reviews],
    ];

    return (
        <div className="space-y-6">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {cards.map(([label, value]) => (
                    <div key={label} className={`${CARD} p-4`}>
                        <p className="text-xs text-slate-500">{label}</p>
                        <p className="mt-1 text-lg font-semibold text-white">{value}</p>
                    </div>
                ))}
            </div>
            <section className={`${CARD} p-6`}>
                {rows.map(([label, value]) => (
                    <div key={label} className="flex justify-between gap-4 border-b border-white/[0.06] py-3 last:border-b-0">
                        <span className="text-xs font-medium uppercase tracking-[0.1em] text-slate-600">{label}</span>
                        <span className="truncate text-sm text-slate-200">{value || '—'}</span>
                    </div>
                ))}
                <p className="mt-4 whitespace-pre-wrap break-words text-sm text-slate-400">
                    {profile.bio || 'No bio.'}
                </p>
            </section>
        </div>
    );
}

function FilesView({ userId, folder, onBack }) {
    const state = useLoad(() => adminApi.getUserFiles(userId, folder.id), [userId, folder.id]);

    return (
        <div>
            <button type="button" onClick={onBack} className="mb-4 flex items-center gap-1 text-xs text-slate-400 hover:text-white">
                <Icon name="chevron" className="size-4" /> Back to folders
            </button>
            <h2 className="mb-3 text-sm font-semibold text-white">{folder.name}</h2>
            <Loaded state={state}>
                {({ files }) =>
                    files.length === 0 ? (
                        <Empty text="No files in this folder." />
                    ) : (
                        <ul className={`${CARD} overflow-hidden`}>
                            {files.map((file) => (
                                <li key={file.id} className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3 last:border-b-0">
                                    <Icon name="file" className="size-5 shrink-0 text-violet-300" />
                                    <a
                                        href={file.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="min-w-0 flex-1 truncate text-sm text-white hover:text-violet-300"
                                    >
                                        {file.name}
                                    </a>
                                    <span className="text-xs text-slate-500">{formatSize(file.size)}</span>
                                    <span className="hidden text-xs text-slate-500 sm:block">{formatDate(file.createdAt)}</span>
                                </li>
                            ))}
                        </ul>
                    )
                }
            </Loaded>
        </div>
    );
}

function FoldersTab({ userId }) {
    const [open, setOpen] = useState(null);
    const state = useLoad(() => adminApi.getUserFolders(userId), [userId]);

    if (open) return <FilesView userId={userId} folder={open} onBack={() => setOpen(null)} />;

    return (
        <Loaded state={state}>
            {(folders) =>
                folders.length === 0 ? (
                    <Empty text="No folders." />
                ) : (
                    <ul className="grid gap-3 sm:grid-cols-2">
                        {folders.map((folder) => (
                            <li key={folder.id}>
                                <button
                                    type="button"
                                    onClick={() => setOpen(folder)}
                                    className={`${CARD} flex w-full items-center gap-3 p-4 text-left transition hover:border-violet-400/30`}
                                >
                                    <Icon name="folder" className="size-5 shrink-0 text-violet-300" />
                                    <span className="min-w-0 flex-1 truncate text-sm font-medium text-white">{folder.name}</span>
                                    <span className="text-xs text-slate-500">
                                        {folder.fileCount} file{folder.fileCount === 1 ? '' : 's'}
                                    </span>
                                </button>
                            </li>
                        ))}
                    </ul>
                )
            }
        </Loaded>
    );
}

function TasksTab({ userId }) {
    const state = useLoad(() => adminApi.getUserTasks(userId), [userId]);

    return (
        <Loaded state={state}>
            {(tasks) =>
                tasks.length === 0 ? (
                    <Empty text="No tasks." />
                ) : (
                    <ul className={`${CARD} overflow-hidden`}>
                        {tasks.map((task) => (
                            <li key={task.id} className="flex items-center gap-3 border-b border-white/[0.06] px-4 py-3 last:border-b-0">
                                <Icon name="check" className={`size-4 shrink-0 ${task.completed ? 'text-emerald-400' : 'text-slate-700'}`} />
                                <span className={`min-w-0 flex-1 break-words text-sm ${task.completed ? 'text-slate-500 line-through' : 'text-white'}`}>
                                    {task.title}
                                </span>
                                <span className="text-xs uppercase text-slate-500">{task.priority}</span>
                                <span className="w-24 text-right text-xs text-slate-500">{task.deadline ?? 'No deadline'}</span>
                            </li>
                        ))}
                    </ul>
                )
            }
        </Loaded>
    );
}

function ScheduleTab({ userId }) {
    const state = useLoad(() => adminApi.getUserSchedule(userId), [userId]);

    return (
        <Loaded state={state}>
            {(schedule) =>
                !schedule.notes && !schedule.imageUrl ? (
                    <Empty text="Nothing saved in the schedule." />
                ) : (
                    <div className="space-y-4">
                        {schedule.imageUrl && (
                            <a href={schedule.imageUrl} target="_blank" rel="noreferrer" className={`${CARD} block overflow-hidden`}>
                                <img src={schedule.imageUrl} alt="Schedule" className="max-h-[480px] w-full object-contain" />
                            </a>
                        )}
                        {schedule.notes && (
                            <p className={`${CARD} whitespace-pre-wrap break-words p-5 text-sm text-slate-300`}>{schedule.notes}</p>
                        )}
                    </div>
                )
            }
        </Loaded>
    );
}

function ReviewsTab({ userId }) {
    const state = useLoad(() => adminApi.getUserReviews(userId), [userId]);

    return (
        <Loaded state={state}>
            {(reviews) =>
                reviews.length === 0 ? (
                    <Empty text="No feedback sent." />
                ) : (
                    <ul className="space-y-3">
                        {reviews.map((review) => (
                            <li key={review.id} className={`${CARD} p-5`}>
                                <div className="flex items-center justify-between gap-3">
                                    <span className="text-amber-300">{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)}</span>
                                    <span className="text-xs text-slate-500">
                                        {review.category} · {review.status} · {formatDate(review.createdAt)}
                                    </span>
                                </div>
                                {review.title && <p className="mt-2 text-sm font-medium text-white">{review.title}</p>}
                                <p className="mt-1 whitespace-pre-wrap break-words text-sm text-slate-300">{review.message}</p>
                            </li>
                        ))}
                    </ul>
                )
            }
        </Loaded>
    );
}

function Detail({ id }) {
    const [tab, setTab] = useState('overview');
    const [updated, setUpdated] = useState(null); // user returned by the status toggle
    const [actionError, setActionError] = useState('');
    const state = useLoad(() => adminApi.getUser(id), [id]);

    async function toggleActive(user) {
        const next = !user.isActive;
        const verb = next ? 'Enable' : 'Disable';
        if (!window.confirm(`${verb} the account of ${user.email}?`)) return;

        setActionError('');
        try {
            setUpdated(await adminApi.setUserActive(id, next));
        } catch (err) {
            setActionError(errorMessage(err, 'Could not change the account status.'));
        }
    }

    return (
        <AppLayout>
            <Link to="/admin" className="mb-6 flex w-fit items-center gap-1 text-xs text-slate-400 hover:text-white">
                <Icon name="chevron" className="size-4" /> All users
            </Link>

            <Loaded state={state}>
                {(detail) => {
                    const user = updated ?? detail.user;
                    const isAdmin = user.role === 'admin';

                    return (
                        <>
                            <div className="mb-6 flex w-full max-w-none flex-wrap items-center gap-4">
                                <Avatar src={detail.profile.avatarUrl} name={user.name} className="size-14" textClassName="text-lg" />
                                <div className="min-w-0 flex-1">
                                    <h1 className="truncate text-2xl font-semibold tracking-[-0.035em] text-white">{user.name}</h1>
                                    <p className="truncate text-sm text-slate-500">{user.email}</p>
                                </div>
                                {!user.isActive && (
                                    <span className="rounded-full border border-red-400/30 px-2.5 py-1 text-[10px] font-semibold uppercase text-red-300">
                                        disabled
                                    </span>
                                )}
                                {!isAdmin && (
                                    <button
                                        type="button"
                                        onClick={() => toggleActive(user)}
                                        className={`h-9 rounded-lg border px-4 text-xs font-medium transition ${
                                            user.isActive
                                                ? 'border-white/[0.09] text-slate-300 hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300'
                                                : 'border-emerald-400/30 text-emerald-300 hover:bg-emerald-500/10'
                                        }`}
                                    >
                                        {user.isActive ? 'Disable account' : 'Enable account'}
                                    </button>
                                )}
                            </div>

                            {actionError && (
                                <div className="mb-4 w-full max-w-none">
                                    <Alert message={actionError} />
                                </div>
                            )}

                            <div role="tablist" className="mb-6 flex w-full max-w-none gap-1 overflow-x-auto border-b border-white/[0.07]">
                                {TABS.map(([key, label]) => (
                                    <button
                                        key={key}
                                        type="button"
                                        role="tab"
                                        aria-selected={tab === key}
                                        onClick={() => setTab(key)}
                                        className={`shrink-0 border-b-2 px-4 py-2.5 text-sm font-medium transition ${
                                            tab === key
                                                ? 'border-violet-400 text-violet-200'
                                                : 'border-transparent text-slate-400 hover:text-white'
                                        }`}
                                    >
                                        {label}
                                    </button>
                                ))}
                            </div>

                            <div className="w-full max-w-none">
                                {tab === 'overview' && <Overview detail={{ ...detail, user }} />}
                                {tab === 'folders' && <FoldersTab userId={id} />}
                                {tab === 'tasks' && <TasksTab userId={id} />}
                                {tab === 'schedule' && <ScheduleTab userId={id} />}
                                {tab === 'reviews' && <ReviewsTab userId={id} />}
                            </div>
                        </>
                    );
                }}
            </Loaded>
        </AppLayout>
    );
}

export default function AdminUserDetail() {
    const { id } = useParams();
    return <Detail key={id} id={id} />; // fresh state when you jump to another user
}