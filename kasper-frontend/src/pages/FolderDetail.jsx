import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import AppLayout from '../components/AppLayout';
import ContextMenu from '../components/ContextMenu';
import MoreButton from '../components/MoreButton';
import NewMenu from '../components/NewMenu';
import Notice from '../components/Notice';
import SearchInput from '../components/SearchInput';
import { Alert, Icon } from '../components/UI';
import * as foldersApi from '../api/folders';
import { filterByName } from '../utils/search';
import { recordRecentActivity } from '../api/recent';

const MAX_FILE_SIZE = 100 * 1024 * 1024; // keep in sync with the backend limit
const ACCEPT = '.pdf,.doc,.docx,.ppt,.pptx,.xls,.xlsx,.txt,.md,.png,.jpg,.jpeg,.webp';
const ROW_GRID =
    'grid grid-cols-[minmax(0,1fr)_auto] items-center gap-3 sm:grid-cols-[minmax(0,1fr)_90px_130px_40px]';

const errorMessage = (err, fallback) => err.response?.data?.message || err.message || fallback;

const formatSize = (bytes) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024) return `${Math.round(bytes / 1024)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
};

const formatDate = (iso) =>
    new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' });

export default function FolderDetail() {
    const { id } = useParams();
    const fileInputRef = useRef(null);

    const [data, setData] = useState(null); // { folder, files }
    const [loadError, setLoadError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);
    const [filePage, setFilePage] = useState(1);
    const [filePages, setFilePages] = useState(1);
    const [loadingMoreFiles, setLoadingMoreFiles] = useState(false);

    const [uploading, setUploading] = useState(false);
    const [progress, setProgress] = useState(null); // { current, total }
    const [busyIds, setBusyIds] = useState({});
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message }
    const [menu, setMenu] = useState(null); // context menu: { x, y, align?, items }
    const [query, setQuery] = useState('');

    useEffect(() => {
        let cancelled = false;
        foldersApi
            .getFolderFiles(id, 1, 20)
            .then((result) => {
                if (!cancelled) {
                    setData(result);
                    setFilePage(result.page ?? 1);
                    setFilePages(result.pages ?? 1);
                }
            })
            .catch((err) => {
                if (!cancelled) setLoadError(errorMessage(err, 'Could not load this folder.'));
            });
        return () => {
            cancelled = true;
        };
    }, [id, reloadKey]);

    async function loadMoreFiles() {
        if (loadingMoreFiles || filePage >= filePages) return;
        setLoadingMoreFiles(true);
        setFeedback(null);
        try {
            const result = await foldersApi.getFolderFiles(id, filePage + 1, 20);
            setData((prev) => ({ ...prev, files: [...prev.files, ...result.files] }));
            setFilePage(result.page ?? filePage + 1);
            setFilePages(result.pages ?? filePages);
        } catch (err) {
            setFeedback({ type: 'error', message: errorMessage(err, 'Could not load more files.') });
        } finally {
            setLoadingMoreFiles(false);
        }
    }

    // Must stay above the early return below (rules of hooks)
    const visibleFiles = useMemo(
        () => filterByName(data?.files ?? [], query),
        [data, query]
    );

    if (!data) {
        return (
            <AppLayout>
                <div className="flex flex-1 items-center justify-center">
                    {loadError ? (
                        <div className="w-full max-w-sm space-y-4 text-center">
                            <Alert message={loadError} />
                            <div className="flex justify-center gap-2">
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
                                <Link
                                    to="/folders"
                                    className="flex h-10 items-center rounded-lg border border-white/[0.09] px-4 text-xs font-medium text-slate-300 transition hover:bg-white/[0.04] hover:text-white"
                                >
                                    Back to folders
                                </Link>
                            </div>
                        </div>
                    ) : (
                        <div className="size-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
                    )}
                </div>
            </AppLayout>
        );
    }

    const { folder, files } = data;
    const isSearching = query.trim() !== '';

    // ---------- Upload ----------

    function openPicker() {
        fileInputRef.current?.click();
    }

    async function handleFiles(event) {
        const selected = Array.from(event.target.files ?? []);
        event.target.value = ''; // lets the user pick the same file again later
        if (selected.length === 0) return;

        setFeedback(null);
        setQuery(''); // so the newly uploaded files are not hidden by an old search
        setUploading(true);

        const failures = [];
        let uploaded = 0;

        // Upload sequentially to make per-file progress and errors clear.
        for (const [index, file] of selected.entries()) {
            setProgress({ current: index + 1, total: selected.length, percent: 0 });

            if (file.size > MAX_FILE_SIZE) {
                failures.push(`${file.name}: larger than 100MB`);
                continue;
            }
            try {
                const result = await foldersApi.uploadFile(id, file, (percent) =>
                    setProgress({ current: index + 1, total: selected.length, percent })
                );
                setData((prev) => ({
                    ...prev,
                    files: [result.file, ...prev.files],
                    storage: result.storage,
                }));
                uploaded += 1;
            } catch (err) {
                failures.push(`${file.name}: ${errorMessage(err, 'upload failed')}`);
            }
        }

        setUploading(false);
        setProgress(null);
        if (failures.length > 0) {
            setFeedback({ type: 'error', message: failures.join(' | ') });
        } else {
            setFeedback({
                type: 'success',
                message: `${uploaded} file${uploaded === 1 ? '' : 's'} uploaded.`,
            });
        }
    }

    // ---------- Delete ----------

    async function handleDelete(file) {
        if (!window.confirm(`Delete "${file.name}"? This cannot be undone.`)) return;

        setFeedback(null);
        setBusyIds((prev) => ({ ...prev, [file.id]: true }));
        try {
            await foldersApi.deleteFile(id, file.id);
            setData((prev) => ({
                ...prev,
                files: prev.files.filter((f) => f.id !== file.id),
                storage: prev.storage
                    ? {
                          ...prev.storage,
                          usedStorage: Math.max(0, prev.storage.usedStorage - file.size),
                      }
                    : prev.storage,
            }));
        } catch (err) {
            setFeedback({ type: 'error', message: errorMessage(err, 'Could not delete the file.') });
        } finally {
            setBusyIds((prev) => {
                const next = { ...prev };
                delete next[file.id];
                return next;
            });
        }
    }
 // ---------- Recent Activity ----------

function trackFileActivity(file) {
    recordRecentActivity({
        type: 'file',
        folderId: id,
        fileId: file.id,
    }).catch((error) => {
        console.error('Failed to record file activity:', error);
    });
}

    // ---------- Menus ----------

    const newItems = [{ label: 'File upload', icon: 'upload', disabled: uploading, onClick: openPicker }];

    const rowItems = (file) => [
        {
            label: 'Open',
            icon: 'file',
            onClick: () => {
                     trackFileActivity(file);
                    window.open(file.url, '_blank', 'noopener,noreferrer');
            },
        },
        { label: 'Delete', icon: 'trash', danger: true, onClick: () => handleDelete(file) },
    ];

    function handleRowContextMenu(event, file) {
        event.preventDefault();
        event.stopPropagation();
        setMenu({ x: event.clientX, y: event.clientY, items: rowItems(file) });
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
                        <h1 className="flex min-w-0 flex-wrap items-center gap-2 text-2xl font-semibold tracking-[-0.035em] text-white">
                            <Link to="/folders" className="text-slate-500 transition hover:text-white">
                                My folders
                            </Link>
                            <Icon name="arrow" className="size-5 shrink-0 text-slate-600" />
                            <span className="break-words">{folder.name}</span>
                        </h1>
                        <p className="mt-2 text-sm text-slate-500">
                            {isSearching
                                ? `${visibleFiles.length} of ${files.length} file${files.length === 1 ? '' : 's'}`
                                : `${files.length} file${files.length === 1 ? '' : 's'}`}
                        </p>
                        {data.storage && (
                            <div className="mt-3 max-w-xs">
                                <div className="flex justify-between text-xs text-slate-500">
                                    <span>Storage used</span>
                                    <span>
                                        {formatSize(data.storage.usedStorage)} / {formatSize(data.storage.storageLimit)}
                                    </span>
                                </div>
                                <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
                                    <div
                                        className="h-full rounded-full bg-violet-500"
                                        style={{
                                            width: `${
                                                data.storage.storageLimit > 0
                                                    ? Math.min(
                                                          100,
                                                          (data.storage.usedStorage /
                                                              data.storage.storageLimit) *
                                                              100
                                                      )
                                                    : 0
                                            }%`,
                                        }}
                                    />
                                </div>
                            </div>
                        )}
                    </div>

                    {files.length > 0 && (
                        <SearchInput
                            value={query}
                            onChange={setQuery}
                            label="Search files in this folder"
                            placeholder="Search files"
                            className="w-full sm:w-72"
                        />
                    )}
                </div>

                {uploading && progress && (
                    <div
                        role="status"
                        className="mb-6 flex w-full items-center gap-3 rounded-lg border border-violet-500/20 bg-violet-500/[0.08] px-3.5 py-3 text-[13px] text-violet-200"
                    >
                        <div className="size-4 animate-spin rounded-full border-2 border-violet-300 border-t-transparent" />
                        <div className="min-w-0 flex-1">
                            <div className="flex justify-between gap-3">
                                <span>Uploading {progress.current} of {progress.total}...</span>
                                <span>{progress.percent}%</span>
                            </div>
                            <div className="mt-2 h-1 overflow-hidden rounded-full bg-violet-950">
                                <div
                                    className="h-full rounded-full bg-violet-300 transition-[width]"
                                    style={{ width: `${progress.percent}%` }}
                                />
                            </div>
                        </div>
                    </div>
                )}

                {feedback && (
                    <div className="mb-6 w-full max-w-none">
                        <Notice type={feedback.type} message={feedback.message} />
                    </div>
                )}

                <input
                    ref={fileInputRef}
                    type="file"
                    multiple
                    accept={ACCEPT}
                    onChange={handleFiles}
                    className="hidden"
                />

                {files.length === 0 ? (
                    <section className="flex w-full max-w-none flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
                        <div className="flex size-12 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                            <Icon name="file" className="size-6" />
                        </div>
                        <h2 className="mt-5 text-sm font-semibold text-white">No files yet</h2>
                        <p className="mt-1 max-w-sm text-sm text-slate-500">
                            Use the New button or right-click anywhere to upload lectures, sheets or notes.
                            PDF, Word, PowerPoint, Excel, images or text, up to 20MB each.
                        </p>
                    </section>
                ) : visibleFiles.length === 0 ? (
                    <section className="flex w-full max-w-none flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-14 text-center">
                        <div className="flex size-12 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                            <Icon name="file" className="size-6" />
                        </div>
                        <h2 className="mt-5 text-sm font-semibold text-white">No matching files</h2>
                        <p className="mt-1 max-w-sm break-words text-sm text-slate-500">
                            Nothing in this folder matches “{query.trim()}”.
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
                    <section className="w-full max-w-none overflow-hidden rounded-2xl border border-white/[0.08] bg-[#11161f]/90">
                        <div className="hidden items-center gap-3 border-b border-white/[0.08] px-4 py-3 text-xs font-medium text-slate-500 sm:grid sm:grid-cols-[minmax(0,1fr)_90px_130px_40px]">
                            <span>Name</span>
                            <span>Size</span>
                            <span>Uploaded</span>
                            <span />
                        </div>

                        <ul>
                            {visibleFiles.map((file) => {
                                const busy = Boolean(busyIds[file.id]);
                                return (
                                    <li
                                        key={file.id}
                                        onContextMenu={(event) => handleRowContextMenu(event, file)}
                                        className={`${ROW_GRID} border-b border-white/[0.06] px-4 py-2.5 transition last:border-b-0 hover:bg-white/[0.04] ${
                                            busy ? 'opacity-60' : ''
                                        }`}
                                    >
                                        <div className="flex min-w-0 items-center gap-3 py-1">
                                            <Icon name="file" className="size-5 shrink-0 text-violet-300" />
                                            <div className="min-w-0">
                                                <a
                                                    href={file.url}
                                                    target="_blank"
                                                    rel="noreferrer"
                                                    onClick={() => trackFileActivity(file)}
                                                    title="Open"
                                                    className="block truncate text-sm font-medium text-white transition hover:text-violet-300"
                                                >
                                                    {file.name}
                                                </a>
                                                <span className="block text-xs text-slate-500 sm:hidden">
                                                    {formatSize(file.size)} · {formatDate(file.createdAt)}
                                                </span>
                                            </div>
                                        </div>
                                        <span className="hidden text-sm text-slate-400 sm:block">
                                            {formatSize(file.size)}
                                        </span>
                                        <span className="hidden text-sm text-slate-400 sm:block">
                                            {formatDate(file.createdAt)}
                                        </span>
                                        <MoreButton
                                            label={`More actions for ${file.name}`}
                                            disabled={busy}
                                            onOpen={(point) => setMenu({ ...point, items: rowItems(file) })}
                                        />
                                    </li>
                                );
                            })}
                        </ul>
                    </section>
                )}
                {filePage < filePages && (
                    <button
                        type="button"
                        onClick={loadMoreFiles}
                        disabled={loadingMoreFiles}
                        className="h-10 w-full rounded-lg border border-white/[0.09] text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white disabled:opacity-60"
                    >
                        {loadingMoreFiles ? 'Loading...' : 'Load more files'}
                    </button>
                )}
            </div>

            <ContextMenu menu={menu} onClose={() => setMenu(null)} />
        </AppLayout>
    );
}