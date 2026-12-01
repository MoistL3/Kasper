import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import ContextMenu from '../components/ContextMenu';
import MoreButton from '../components/MoreButton';
import NewMenu from '../components/NewMenu';
import { Alert, Icon } from '../components/UI';
import * as foldersApi from '../api/folders';

const MAX_NAME_LENGTH = 60;
const ROW_GRID =
    'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_80px_130px_40px]';

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;

const byName = (a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: 'base' });

const fileLabel = (count) => `${count} file${count === 1 ? '' : 's'}`;

const formatDate = (iso) =>
    new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function Folders() {
    const navigate = useNavigate();

    const [folders, setFolders] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);

    const [isNaming, setIsNaming] = useState(false); // the "new folder" row is visible
    const [newName, setNewName] = useState('');
    const [creating, setCreating] = useState(false);
    const [renamingId, setRenamingId] = useState(null);
    const [renameValue, setRenameValue] = useState('');
    const [busyIds, setBusyIds] = useState({});
    const [error, setError] = useState('');
    const [menu, setMenu] = useState(null); // context menu: { x, y, align?, items }

    useEffect(() => {
        let cancelled = false;
        foldersApi
            .getFolders()
            .then((data) => {
                if (!cancelled) setFolders(data);
            })
            .catch((err) => {
                if (!cancelled) setLoadError(errorMessage(err, 'Could not load your folders.'));
            });
        return () => {
            cancelled = true;
        };
    }, [reloadKey]);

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
                </div>
            </AppLayout>
        );
    }

    // ---------- Create ----------

    function startCreate() {
        setError('');
        setRenamingId(null);
        setNewName('Untitled folder');
        setIsNaming(true);
    }

    function cancelCreate() {
        setIsNaming(false);
        setNewName('');
    }

    async function handleCreate(event) {
        event.preventDefault();
        setError('');

        const trimmed = newName.trim();
        if (!trimmed) {
            setError('Please enter a folder name.');
            return;
        }

        setCreating(true);
        try {
            const folder = await foldersApi.createFolder(trimmed);
            setFolders((prev) => [...prev, folder].sort(byName));
            cancelCreate();
        } catch (err) {
            setError(errorMessage(err, 'Could not create the folder. Please try again.'));
        } finally {
            setCreating(false);
        }
    }

    // ---------- Rename / delete ----------

    function startRename(folder) {
        setError('');
        setIsNaming(false);
        setRenamingId(folder.id);
        setRenameValue(folder.name);
    }

    function cancelRename() {
        setRenamingId(null);
        setRenameValue('');
    }

    async function runForFolder(id, action, fallback) {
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

    function handleRename(event, folder) {
        event.preventDefault();
        const trimmed = renameValue.trim();
        if (!trimmed || trimmed === folder.name) {
            cancelRename();
            return undefined;
        }
        return runForFolder(
            folder.id,
            async () => {
                const updated = await foldersApi.renameFolder(folder.id, trimmed);
                setFolders((prev) => prev.map((f) => (f.id === updated.id ? updated : f)).sort(byName));
                cancelRename();
            },
            'Could not rename the folder.'
        );
    }

    function handleDelete(folder) {
        const detail =
            folder.fileCount > 0
                ? ` and its ${folder.fileCount} file${folder.fileCount === 1 ? '' : 's'}`
                : '';
        if (!window.confirm(`Delete "${folder.name}"${detail}? This cannot be undone.`)) return undefined;

        return runForFolder(
            folder.id,
            async () => {
                await foldersApi.deleteFolder(folder.id);
                setFolders((prev) => prev.filter((f) => f.id !== folder.id));
            },
            'Could not delete the folder.'
        );
    }

    // ---------- Menus ----------

    const newItems = [{ label: 'New folder', icon: 'plus', onClick: startCreate }];

    const rowItems = (folder) => [
        { label: 'Open', icon: 'folder', onClick: () => navigate(`/folders/${folder.id}`) },
        { label: 'Rename', icon: 'pencil', onClick: () => startRename(folder) },
        { label: 'Delete', icon: 'trash', danger: true, onClick: () => handleDelete(folder) },
    ];

    function handleRowContextMenu(event, folder) {
        if (event.target.closest('input, textarea')) return; // keep the native menu inside text fields
        event.preventDefault();
        event.stopPropagation();
        setMenu({ x: event.clientX, y: event.clientY, items: rowItems(folder) });
    }

    function handleBackgroundContextMenu(event) {
        if (event.target.closest('input, textarea')) return;
        event.preventDefault();
        setMenu({ x: event.clientX, y: event.clientY, items: newItems });
    }

    const showList = folders.length > 0 || isNaming;

    return (
        <AppLayout action={<NewMenu items={newItems} />}>
            {/* flex-1 so right-clicking the empty space below the list also works */}
            <div className="flex flex-1 flex-col" onContextMenu={handleBackgroundContextMenu}>
                <div className="mb-6">
                    <h1 className="text-2xl font-semibold tracking-[-0.035em] text-white">My folders</h1>
                    <p className="mt-2 text-sm text-slate-500">
                        {folders.length} folder{folders.length === 1 ? '' : 's'}
                    </p>
                </div>

                {error && (
                    <div className="mb-6 max-w-5xl">
                        <Alert message={error} />
                    </div>
                )}

                {showList ? (
                    <section className="max-w-5xl overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11161f]/90">
                        <div className="hidden items-center gap-3 border-b border-white/[0.08] px-4 py-3 text-xs font-medium text-slate-500 sm:grid sm:grid-cols-[minmax(0,1fr)_80px_130px_40px]">
                            <span>Name</span>
                            <span>Files</span>
                            <span>Created</span>
                            <span />
                        </div>

                        <ul>
                            {isNaming && (
                                <li className="border-b border-white/[0.06] px-4 py-2.5">
                                    <form onSubmit={handleCreate} className="flex items-center gap-3">
                                        <Icon name="folder" className="size-5 shrink-0 text-violet-300" />
                                        <input
                                            autoFocus
                                            type="text"
                                            value={newName}
                                            maxLength={MAX_NAME_LENGTH}
                                            disabled={creating}
                                            onFocus={(event) => event.target.select()}
                                            onChange={(event) => setNewName(event.target.value)}
                                            onKeyDown={(event) => event.key === 'Escape' && cancelCreate()}
                                            aria-label="New folder name"
                                            className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#111720] px-3 text-sm text-white outline-none focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:opacity-50"
                                        />
                                        <button
                                            type="submit"
                                            disabled={creating || !newName.trim()}
                                            aria-label="Create folder"
                                            className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-500 text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50"
                                        >
                                            <Icon name="check" className="size-4" />
                                        </button>
                                        <button
                                            type="button"
                                            disabled={creating}
                                            onClick={cancelCreate}
                                            className="h-9 shrink-0 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
                                        >
                                            Cancel
                                        </button>
                                    </form>
                                </li>
                            )}

                            {folders.map((folder) => {
                                const busy = Boolean(busyIds[folder.id]);
                                const renaming = renamingId === folder.id;

                                return (
                                    <li
                                        key={folder.id}
                                        onContextMenu={(event) => handleRowContextMenu(event, folder)}
                                        className={`${ROW_GRID} border-b border-white/[0.06] px-4 py-2.5 transition last:border-b-0 hover:bg-white/[0.04] ${
                                            busy ? 'opacity-60' : ''
                                        }`}
                                    >
                                        {renaming ? (
                                            <form
                                                onSubmit={(event) => handleRename(event, folder)}
                                                className="col-span-full flex items-center gap-3"
                                            >
                                                <Icon name="folder" className="size-5 shrink-0 text-violet-300" />
                                                <input
                                                    autoFocus
                                                    type="text"
                                                    value={renameValue}
                                                    maxLength={MAX_NAME_LENGTH}
                                                    disabled={busy}
                                                    onFocus={(event) => event.target.select()}
                                                    onChange={(event) => setRenameValue(event.target.value)}
                                                    onKeyDown={(event) => event.key === 'Escape' && cancelRename()}
                                                    aria-label="New folder name"
                                                    className="h-10 min-w-0 flex-1 rounded-lg border border-white/10 bg-[#111720] px-3 text-sm text-white outline-none focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:opacity-50"
                                                />
                                                <button
                                                    type="submit"
                                                    disabled={busy}
                                                    aria-label="Save name"
                                                    className="flex size-9 shrink-0 items-center justify-center rounded-lg bg-violet-500 text-white transition hover:bg-violet-400 disabled:opacity-50"
                                                >
                                                    <Icon name="check" className="size-4" />
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={busy}
                                                    onClick={cancelRename}
                                                    className="h-9 shrink-0 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white"
                                                >
                                                    Cancel
                                                </button>
                                            </form>
                                        ) : (
                                            <>
                                                <Link
                                                    to={`/folders/${folder.id}`}
                                                    className="flex min-w-0 items-center gap-3 py-1"
                                                >
                                                    <Icon name="folder" className="size-5 shrink-0 text-violet-300" />
                                                    <span className="min-w-0">
                                                        <span className="block truncate text-sm font-medium text-white">
                                                            {folder.name}
                                                        </span>
                                                        <span className="block text-xs text-slate-500 sm:hidden">
                                                            {fileLabel(folder.fileCount)}
                                                        </span>
                                                    </span>
                                                </Link>
                                                <span className="hidden text-sm text-slate-400 sm:block">
                                                    {folder.fileCount}
                                                </span>
                                                <span className="hidden text-sm text-slate-400 sm:block">
                                                    {formatDate(folder.createdAt)}
                                                </span>
                                                <MoreButton
                                                    label={`More actions for ${folder.name}`}
                                                    disabled={busy}
                                                    onOpen={(point) => setMenu({ ...point, items: rowItems(folder) })}
                                                />
                                            </>
                                        )}
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                ) : (
                    <section className="flex max-w-5xl flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
                        <div className="flex size-12 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                            <Icon name="folder" className="size-6" />
                        </div>
                        <h2 className="mt-5 text-sm font-semibold text-white">No folders yet</h2>
                        <p className="mt-1 max-w-sm text-sm text-slate-500">
                            Use the New button or right-click anywhere to create a folder for each course.
                        </p>
                    </section>
                )}
            </div>

            <ContextMenu menu={menu} onClose={() => setMenu(null)} />
        </AppLayout>
    );
}