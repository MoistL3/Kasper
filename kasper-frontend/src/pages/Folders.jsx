import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import ContextMenu from '../components/ContextMenu';
import MoreButton from '../components/MoreButton';
import NewMenu from '../components/NewMenu';
import Notice from '../components/Notice';
import SearchInput from '../components/SearchInput';
import { Alert, Icon } from '../components/UI';
import * as foldersApi from '../api/folders';
import { filterByName } from '../utils/search';

// ---- Adapter: if your api/folders.js uses different names, change ONLY these lines ----
const api = {
    list: foldersApi.getFolders,
    create: foldersApi.createFolder,
    rename: foldersApi.renameFolder,
    remove: foldersApi.deleteFolder,
};

const MAX_NAME_LENGTH = 60;

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;

// Accepts both an array and { folders: [...] } responses
const toList = (result) => (Array.isArray(result) ? result : (result?.folders ?? []));

const fileCountOf = (folder) => folder.fileCount ?? folder.filesCount ?? null;

const countLabel = (n) => `${n} folder${n === 1 ? '' : 's'}`;

export default function Folders() {
    const navigate = useNavigate();

    const [folders, setFolders] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);
    const [folderPage, setFolderPage] = useState(1);
    const [folderPages, setFolderPages] = useState(1);
    const [loadingMoreFolders, setLoadingMoreFolders] = useState(false);

    const [query, setQuery] = useState('');
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message }
    const [busyIds, setBusyIds] = useState({});
    const [menu, setMenu] = useState(null); // context menu: { x, y, align?, items }

    // Create / rename dialog: null or { mode: 'create' } or { mode: 'rename', folder }
    const [dialog, setDialog] = useState(null);
    const [dialogName, setDialogName] = useState('');
    const [dialogError, setDialogError] = useState('');
    const [dialogBusy, setDialogBusy] = useState(false);

    useEffect(() => {
        let cancelled = false;
        Promise.resolve(api.list(1, 20))
            .then((result) => {
                if (!cancelled) {
                    setFolders(toList(result));
                    setFolderPage(result.page ?? 1);
                    setFolderPages(result.pages ?? 1);
                }
            })
            .catch((err) => {
                if (!cancelled) setLoadError(errorMessage(err, 'Could not load your folders.'));
            });
        return () => {
            cancelled = true;
        };
    }, [reloadKey]);

    // Must stay above the early return below (rules of hooks)
    const visibleFolders = useMemo(() => filterByName(folders ?? [], query), [folders, query]);

    if (!folders) {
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
                    {folderPage < folderPages && (
                        <button
                            type="button"
                            onClick={loadMoreFolders}
                            disabled={loadingMoreFolders}
                            className="mt-4 h-10 w-full max-w-none rounded-lg border border-white/[0.09] text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white disabled:opacity-60"
                        >
                            {loadingMoreFolders ? 'Loading...' : 'Load more folders'}
                        </button>
                    )}
                </div>
            </AppLayout>
        );
    }

    const isSearching = query.trim() !== '';

    // ---------- Create / rename ----------

    function openCreate() {
        setDialog({ mode: 'create' });
        setDialogName('');
        setDialogError('');
    }

    function openRename(folder) {
        setDialog({ mode: 'rename', folder });
        setDialogName(folder.name);
        setDialogError('');
    }

    function closeDialog() {
        if (dialogBusy) return;
        setDialog(null);
    }

    async function handleDialogSubmit(event) {
        event.preventDefault();
        setDialogError('');

        const name = dialogName.trim();
        if (!name) {
            setDialogError('Please enter a folder name.');
            return;
        }
        if (name.length > MAX_NAME_LENGTH) {
            setDialogError(`Folder name cannot exceed ${MAX_NAME_LENGTH} characters.`);
            return;
        }

        setDialogBusy(true);
        try {
            if (dialog.mode === 'create') {
                const created = await api.create(name);
                setFolders((prev) => [created, ...prev]);
                setQuery(''); // so the new folder is not hidden by an old search
                setFeedback({ type: 'success', message: `Folder "${created.name ?? name}" created.` });
            } else {
                const updated = await api.rename(dialog.folder.id, name);
                setFolders((prev) =>
                    prev.map((f) => (f.id === dialog.folder.id ? { ...f, ...updated } : f))
                );
                setFeedback({ type: 'success', message: 'Folder renamed.' });
            }
            setDialog(null);
        } catch (err) {
            setDialogError(
                errorMessage(
                    err,
                    dialog.mode === 'create'
                        ? 'Could not create the folder.'
                        : 'Could not rename the folder.'
                )
            );
        } finally {
            setDialogBusy(false);
        }
    }

    // ---------- Delete ----------

    async function handleDelete(folder) {
        if (!window.confirm(`Delete "${folder.name}"? This cannot be undone.`)) return;

        setFeedback(null);
        setBusyIds((prev) => ({ ...prev, [folder.id]: true }));
        try {
            await api.remove(folder.id);
            setFolders((prev) => prev.filter((f) => f.id !== folder.id));
        } catch (err) {
            setFeedback({ type: 'error', message: errorMessage(err, 'Could not delete the folder.') });
        } finally {
            setBusyIds((prev) => {
                const next = { ...prev };
                delete next[folder.id];
                return next;
            });
        }
    }

    async function loadMoreFolders() {
        if (loadingMoreFolders || folderPage >= folderPages) return;
        setLoadingMoreFolders(true);
        setFeedback(null);
        try {
            const result = await api.list(folderPage + 1, 20);
            setFolders((prev) => [...prev, ...toList(result)]);
            setFolderPage(result.page ?? folderPage + 1);
            setFolderPages(result.pages ?? folderPages);
        } catch (err) {
            setFeedback({ type: 'error', message: errorMessage(err, 'Could not load more folders.') });
        } finally {
            setLoadingMoreFolders(false);
        }
    }

    // ---------- Menus ----------

    const newItems = [{ label: 'New folder', icon: 'folder', onClick: openCreate }];

    const rowItems = (folder) => [
        { label: 'Open', icon: 'folder', onClick: () => navigate(`/folders/${folder.id}`) },
        { label: 'Rename', icon: 'pencil', onClick: () => openRename(folder) },
        { label: 'Delete', icon: 'trash', danger: true, onClick: () => handleDelete(folder) },
    ];

    function handleRowContextMenu(event, folder) {
        event.preventDefault();
        event.stopPropagation();
        setMenu({ x: event.clientX, y: event.clientY, items: rowItems(folder) });
    }

    function handleBackgroundContextMenu(event) {
        event.preventDefault();
        setMenu({ x: event.clientX, y: event.clientY, items: newItems });
    }

    return (
        <AppLayout action={<NewMenu items={newItems} />}>
            {/* flex-1 so right-clicking the empty space below the list also works */}
            <div className="flex flex-1 flex-col" onContextMenu={handleBackgroundContextMenu}>
                <div className="mb-6 flex w-full max-w-none flex-wrap items-end justify-between gap-4">
                    <div className="min-w-0">
                        <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">
                            Library
                        </p>
                        <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">
                            My folders
                        </h1>
                        <p className="mt-2 text-sm text-slate-500">
                            {isSearching
                                ? `${visibleFolders.length} of ${countLabel(folders.length)}`
                                : countLabel(folders.length)}
                        </p>
                    </div>

                    {folders.length > 0 && (
                        <SearchInput
                            value={query}
                            onChange={setQuery}
                            label="Search folders"
                            placeholder="Search folders"
                            className="w-full sm:w-72"
                        />
                    )}
                </div>

                {feedback && (
                    <div className="mb-6 w-full max-w-none">
                        <Notice type={feedback.type} message={feedback.message} />
                    </div>
                )}

                {folders.length === 0 ? (
                    <section className="flex w-full max-w-none flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
                        <div className="flex size-12 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                            <Icon name="folder" className="size-6" />
                        </div>
                        <h2 className="mt-5 text-sm font-semibold text-white">No folders yet</h2>
                        <p className="mt-1 max-w-sm text-sm text-slate-500">
                            Use the New button or right-click anywhere to create a folder for each course.
                        </p>
                        <button
                            type="button"
                            onClick={openCreate}
                            className="mt-5 flex h-10 items-center gap-2 rounded-lg bg-violet-500 px-4 text-xs font-semibold text-white transition hover:bg-violet-400"
                        >
                            <Icon name="plus" className="size-4" />
                            New folder
                        </button>
                    </section>
                ) : visibleFolders.length === 0 ? (
                    <section className="flex w-full max-w-none flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
                        <div className="flex size-12 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                            <Icon name="folder" className="size-6" />
                        </div>
                        <h2 className="mt-5 text-sm font-semibold text-white">No matching folders</h2>
                        <p className="mt-1 max-w-sm break-words text-sm text-slate-500">
                            Nothing matches “{query.trim()}”.
                        </p>
                        <button
                            type="button"
                            onClick={() => setQuery('')}
                            className="mt-5 h-9 rounded-lg border border-white/[0.09] px-4 text-xs font-medium text-slate-300 transition hover:bg-white/[0.04] hover:text-white"
                        >
                            Clear search
                        </button>
                    </section>
                ) : (
                    <ul className="grid w-full max-w-none gap-4 sm:grid-cols-2 lg:grid-cols-3">
                        {visibleFolders.map((folder) => {
                            const busy = Boolean(busyIds[folder.id]);
                            const count = fileCountOf(folder);

                            return (
                                <li
                                    key={folder.id}
                                    onContextMenu={(event) => handleRowContextMenu(event, folder)}
                                    className={`flex items-center gap-1 rounded-2xl border border-white/[0.08] bg-[#11161f]/90 pr-3 transition hover:border-violet-400/30 hover:bg-white/[0.04] ${
                                        busy ? 'opacity-60' : ''
                                    }`}
                                >
                                    <Link
                                        to={`/folders/${folder.id}`}
                                        className="flex min-w-0 flex-1 items-center gap-4 p-6"
                                    >
                                        <span className="flex size-14 shrink-0 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                                            <Icon name="folder" className="size-7" />
                                        </span>
                                        <span className="min-w-0">
                                            <span className="block truncate text-base font-medium text-white">
                                                {folder.name}
                                            </span>
                                            {count !== null && (
                                                <span className="mt-1 block text-sm text-slate-500">
                                                    {count} file{count === 1 ? '' : 's'}
                                                </span>
                                            )}
                                        </span>
                                    </Link>

                                    <MoreButton
                                        label={`More actions for ${folder.name}`}
                                        disabled={busy}
                                        onOpen={(point) => setMenu({ ...point, items: rowItems(folder) })}
                                    />
                                </li>
                            );
                        })}
                    </ul>
                )}
            </div>

            {/* ---------- Create / rename dialog ---------- */}
            {dialog && (
                <div
                    className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 px-5"
                    onMouseDown={(event) => {
                        if (event.target === event.currentTarget) closeDialog();
                    }}
                    onKeyDown={(event) => {
                        if (event.key === 'Escape') closeDialog();
                    }}
                    onContextMenu={(event) => event.stopPropagation()}
                >
                    <form
                        role="dialog"
                        aria-modal="true"
                        aria-label={dialog.mode === 'create' ? 'New folder' : 'Rename folder'}
                        onSubmit={handleDialogSubmit}
                        className="w-full max-w-sm rounded-2xl border border-white/10 bg-[#161c27] p-6 shadow-2xl shadow-black/40"
                    >
                        <h2 className="text-base font-semibold text-white">
                            {dialog.mode === 'create' ? 'New folder' : 'Rename folder'}
                        </h2>

                        <div className="mt-4 space-y-4">
                            {dialogError && <Alert message={dialogError} />}
                            <input
                                type="text"
                                autoFocus
                                value={dialogName}
                                maxLength={MAX_NAME_LENGTH}
                                disabled={dialogBusy}
                                aria-label="Folder name"
                                placeholder="e.g. Data Structures"
                                onChange={(event) => setDialogName(event.target.value)}
                                onFocus={(event) => event.target.select()}
                                className="h-11 w-full rounded-lg border border-white/10 bg-[#111720] px-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:opacity-50"
                            />
                        </div>

                        <div className="mt-6 flex justify-end gap-2">
                            <button
                                type="button"
                                onClick={closeDialog}
                                disabled={dialogBusy}
                                className="h-10 rounded-lg border border-white/[0.09] px-4 text-xs font-medium text-slate-300 transition hover:bg-white/[0.04] hover:text-white disabled:opacity-50"
                            >
                                Cancel
                            </button>
                            <button
                                type="submit"
                                disabled={dialogBusy || !dialogName.trim()}
                                className="h-10 rounded-lg bg-violet-500 px-5 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                {dialogBusy ? 'Saving...' : dialog.mode === 'create' ? 'Create' : 'Save'}
                            </button>
                        </div>
                    </form>
                </div>
            )}

            <ContextMenu menu={menu} onClose={() => setMenu(null)} />
        </AppLayout>
    );
}