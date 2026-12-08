import { useEffect, useMemo, useState } from 'react';
import AppLayout from '../components/AppLayout';
import { Alert, Icon } from '../components/UI';
import * as tasksApi from '../api/tasks';

const MAX_TITLE_LENGTH = 120;

// Full class names (not built dynamically) so Tailwind can see them
const PRIORITIES = {
    high: {
        label: 'High',
        rank: 0,
        bar: 'bg-red-500',
        badge: 'border-red-500/30 bg-red-500/10 text-red-300',
        pick: 'border-red-500/60 bg-red-500/15 text-red-200',
    },
    medium: {
        label: 'Medium',
        rank: 1,
        bar: 'bg-amber-400',
        badge: 'border-amber-400/30 bg-amber-400/10 text-amber-300',
        pick: 'border-amber-400/60 bg-amber-400/15 text-amber-200',
    },
    low: {
        label: 'Low',
        rank: 2,
        bar: 'bg-emerald-500',
        badge: 'border-emerald-500/30 bg-emerald-500/10 text-emerald-300',
        pick: 'border-emerald-500/60 bg-emerald-500/15 text-emerald-200',
    },
};

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;

// Local "YYYY-MM-DD", same shape the API returns for deadlines
const toDateKey = (date) =>
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(
        date.getDate()
    ).padStart(2, '0')}`;

const formatDate = (key) =>
    new Date(`${key}T00:00:00`).toLocaleDateString(undefined, {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
    });

// Open tasks first, then nearest deadline (no deadline last), then highest priority
const compareTasks = (a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    if (a.deadline !== b.deadline) {
        if (!a.deadline) return 1;
        if (!b.deadline) return -1;
        return a.deadline < b.deadline ? -1 : 1;
    }
    return PRIORITIES[a.priority].rank - PRIORITIES[b.priority].rank;
};

function deadlineInfo(task, today) {
    if (!task.deadline) return null;
    const label = formatDate(task.deadline);
    if (task.completed) return { text: label, className: 'text-slate-500' };
    if (task.deadline < today) return { text: `Overdue · ${label}`, className: 'text-red-300' };
    if (task.deadline === today) return { text: 'Due today', className: 'text-amber-300' };
    return { text: label, className: 'text-slate-400' };
}

export default function Tasks() {
    const [tasks, setTasks] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);
    const [taskPage, setTaskPage] = useState(1);
    const [taskPages, setTaskPages] = useState(1);
    const [loadingMoreTasks, setLoadingMoreTasks] = useState(false);

    const [title, setTitle] = useState('');
    const [deadline, setDeadline] = useState('');
    const [priority, setPriority] = useState('medium');
    const [adding, setAdding] = useState(false);
    const [busyIds, setBusyIds] = useState({});
    const [error, setError] = useState('');

    useEffect(() => {
        let cancelled = false;
        tasksApi
            .getMyTasks(1, 20)
            .then((data) => {
                if (!cancelled) {
                    setTasks(data.tasks);
                    setTaskPage(data.page);
                    setTaskPages(data.pages);
                }
            })
            .catch((err) => {
                if (!cancelled) setLoadError(errorMessage(err, 'Could not load your tasks.'));
            });
        return () => {
            cancelled = true;
        };
    }, [reloadKey]);

    const sorted = useMemo(() => (tasks ? [...tasks].sort(compareTasks) : []), [tasks]);

    if (!tasks) {
        return (
            <AppLayout>
                <div className="flex flex-1 items-center justify-center">
                    {loadError ? (
                        <div className="w-full max-w-sm space-y-4 text-center">
                            <Alert message={loadError} />
                            <button
                                type="button"
                                onClick={() => {
                                    setLoadError('');
                                    setReloadKey((k) => k + 1);
                                }}
                                className="h-10 rounded-lg border border-white/[0.09] px-4 text-xs font-medium text-slate-300 transition hover:bg-white/[0.04] hover:text-white"
                            >
                                Try again
                            </button>
                        </div>
                    ) : (
                        <div className="size-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
                    )}
                </div>
            </AppLayout>
        );
    }

    const today = toDateKey(new Date());
    const openCount = tasks.filter((t) => !t.completed).length;
    const overdueCount = tasks.filter((t) => !t.completed && t.deadline && t.deadline < today).length;

    async function handleAdd(event) {
        event.preventDefault();
        setError('');

        const trimmed = title.trim();
        if (!trimmed) {
            setError('Please enter a task title.');
            return;
        }

        setAdding(true);
        try {
            const task = await tasksApi.createTask({
                title: trimmed,
                deadline: deadline || null,
                priority,
            });
            setTasks((prev) => [task, ...prev]);
            setTitle('');
            setDeadline('');
        } catch (err) {
            setError(errorMessage(err, 'Could not add the task. Please try again.'));
        } finally {
            setAdding(false);
        }
    }

    async function runForTask(id, action, fallback) {
        setError('');
        setBusyIds((prev) => ({ ...prev, [id]: true }));
        try {
            await action();
        } catch (err) {
            setError(errorMessage(err, fallback));
        } finally {
            setBusyIds((prev) => {
                const next = { ...prev };
                delete next[id];
                return next;
            });
        }
    }

    const handleToggle = (task) =>
        runForTask(
            task.id,
            async () => {
                const updated = await tasksApi.updateTask(task.id, { completed: !task.completed });
                setTasks((prev) => prev.map((t) => (t.id === updated.id ? updated : t)));
            },
            'Could not update the task.'
        );

    const handleDelete = (task) =>
        runForTask(
            task.id,
            async () => {
                await tasksApi.deleteTask(task.id);
                setTasks((prev) => prev.filter((t) => t.id !== task.id));
            },
            'Could not delete the task.'
        );

    async function loadMoreTasks() {
        if (loadingMoreTasks || taskPage >= taskPages) return;
        setLoadingMoreTasks(true);
        setError('');
        try {
            const data = await tasksApi.getMyTasks(taskPage + 1, 20);
            setTasks((prev) => [...prev, ...data.tasks]);
            setTaskPage(data.page);
            setTaskPages(data.pages);
        } catch (err) {
            setError(errorMessage(err, 'Could not load more tasks.'));
        } finally {
            setLoadingMoreTasks(false);
        }
    }

    return (
        <AppLayout>
            <div className="mb-8">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">Planner</p>
                <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">Your tasks</h1>
                <p className="mt-2 text-sm text-slate-500">
                    {openCount} open
                    {overdueCount > 0 && <span className="text-red-300"> · {overdueCount} overdue</span>}
                </p>
            </div>

            {error && (
                <div className="mb-6 w-full max-w-none">
                    <Alert message={error} />
                </div>
            )}

            <div className="w-full max-w-none space-y-6">
                {/* Add task */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                    <h2 className="text-sm font-semibold text-white">New task</h2>

                    <form onSubmit={handleAdd} className="mt-4 space-y-4">
                        <input
                            type="text"
                            value={title}
                            maxLength={MAX_TITLE_LENGTH}
                            disabled={adding}
                            onChange={(event) => setTitle(event.target.value)}
                            placeholder="What needs to be done?"
                            aria-label="Task title"
                            className="h-11 w-full rounded-lg border border-white/10 bg-[#111720] px-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:opacity-50"
                        />

                        <div className="flex flex-wrap items-end gap-4">
                            <div>
                                <label htmlFor="deadline" className="mb-2 block text-[13px] font-medium text-slate-300">
                                    Deadline
                                </label>
                                <input
                                    id="deadline"
                                    type="date"
                                    value={deadline}
                                    disabled={adding}
                                    onChange={(event) => setDeadline(event.target.value)}
                                    className="h-10 rounded-lg border border-white/10 bg-[#111720] px-3 text-sm text-white outline-none transition focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:opacity-50"
                                />
                            </div>

                            <div>
                                <span className="mb-2 block text-[13px] font-medium text-slate-300">Priority</span>
                                <div className="flex gap-2">
                                    {Object.entries(PRIORITIES).map(([key, p]) => (
                                        <button
                                            key={key}
                                            type="button"
                                            aria-pressed={priority === key}
                                            disabled={adding}
                                            onClick={() => setPriority(key)}
                                            className={`h-10 rounded-lg border px-4 text-xs font-semibold transition disabled:opacity-50 ${
                                                priority === key
                                                    ? p.pick
                                                    : 'border-white/10 text-slate-400 hover:bg-white/[0.04] hover:text-white'
                                            }`}
                                        >
                                            {p.label}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <button
                                type="submit"
                                disabled={adding || !title.trim()}
                                className="ml-auto flex h-10 items-center gap-2 rounded-lg bg-violet-500 px-5 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <Icon name="plus" className="size-4" />
                                {adding ? 'Adding...' : 'Add task'}
                            </button>
                        </div>
                    </form>
                </section>

                {/* Task list */}
                {sorted.length === 0 ? (
                    <section className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
                        <div className="flex size-12 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                            <Icon name="tasks" className="size-6" />
                        </div>
                        <h2 className="mt-5 text-sm font-semibold text-white">No tasks yet</h2>
                        <p className="mt-1 max-w-sm text-sm text-slate-500">
                            Add your first task above to start tracking deadlines.
                        </p>
                    </section>
                ) : (
                    <ul className="space-y-3">
                        {sorted.map((task) => {
                            const p = PRIORITIES[task.priority];
                            const info = deadlineInfo(task, today);
                            const busy = Boolean(busyIds[task.id]);

                            return (
                                <li
                                    key={task.id}
                                    className={`flex items-center gap-4 rounded-xl border border-white/[0.08] bg-[#11161f]/90 p-4 transition ${
                                        task.completed ? 'opacity-60' : ''
                                    }`}
                                >
                                    <span className={`h-10 w-1 shrink-0 rounded-full ${p.bar}`} aria-hidden="true" />

                                    <button
                                        type="button"
                                        aria-pressed={task.completed}
                                        aria-label={task.completed ? 'Mark as not done' : 'Mark as done'}
                                        disabled={busy}
                                        onClick={() => handleToggle(task)}
                                        className={`flex size-6 shrink-0 items-center justify-center rounded-md border transition disabled:opacity-50 ${
                                            task.completed
                                                ? 'border-violet-500 bg-violet-500 text-white'
                                                : 'border-white/20 text-transparent hover:border-violet-400/60'
                                        }`}
                                    >
                                        <Icon name="check" className="size-4" />
                                    </button>

                                    <div className="min-w-0 flex-1">
                                        <p
                                            className={`break-words text-sm font-medium ${
                                                task.completed ? 'text-slate-500 line-through' : 'text-white'
                                            }`}
                                        >
                                            {task.title}
                                        </p>
                                        {info && (
                                            <p className={`mt-1 flex items-center gap-1.5 text-xs ${info.className}`}>
                                                <Icon name="calendar" className="size-3.5" />
                                                {info.text}
                                            </p>
                                        )}
                                    </div>

                                    <span
                                        className={`hidden rounded-full border px-2.5 py-1 text-[10px] font-semibold uppercase tracking-[0.1em] sm:inline-block ${p.badge}`}
                                    >
                                        {p.label}
                                    </span>

                                    <button
                                        type="button"
                                        aria-label="Delete task"
                                        disabled={busy}
                                        onClick={() => handleDelete(task)}
                                        className="flex size-9 shrink-0 items-center justify-center rounded-lg border border-white/[0.09] text-slate-500 transition hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-50"
                                    >
                                        <Icon name="trash" className="size-4" />
                                    </button>
                                </li>
                            );
                        })}
                    </ul>
                )}
                {taskPage < taskPages && (
                    <button
                        type="button"
                        onClick={loadMoreTasks}
                        disabled={loadingMoreTasks}
                        className="h-10 w-full rounded-lg border border-white/[0.09] text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white disabled:opacity-60"
                    >
                        {loadingMoreTasks ? 'Loading...' : 'Load more tasks'}
                    </button>
                )}
            </div>
        </AppLayout>
    );
}