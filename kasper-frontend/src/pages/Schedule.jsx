import { useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout.jsx';
import Notice from '../components/Notice';
import { Alert, Icon } from '../components/UI.jsx';
import * as scheduleApi from '../api/schedule.js';

const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_SIZE = 5 * 1024 * 1024; // keep in sync with the backend limit
const MAX_NOTES_LENGTH = 2000;

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;

export default function Schedule() {
    const fileInputRef = useRef(null);

    const [schedule, setSchedule] = useState(null);
    const [loadError, setLoadError] = useState('');
    const [reloadKey, setReloadKey] = useState(0);

    const [notesDraft, setNotesDraft] = useState(null); // null = untouched, show server value
    const [savingNotes, setSavingNotes] = useState(false);
    const [imageBusy, setImageBusy] = useState(false);
    const [failedUrl, setFailedUrl] = useState(null); // signed URL that failed to load
    const [feedback, setFeedback] = useState(null); // { type: 'success' | 'error', message }

    useEffect(() => {
        let cancelled = false;
        scheduleApi
            .getMySchedule()
            .then((data) => {
                if (!cancelled) setSchedule(data);
            })
            .catch((err) => {
                if (!cancelled) setLoadError(errorMessage(err, 'Could not load your schedule.'));
            });
        return () => {
            cancelled = true;
        };
    }, [reloadKey]);

    if (!schedule) {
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

    const imageUrl = schedule.imageUrl;
    const imageBroken = Boolean(imageUrl) && failedUrl === imageUrl;
    const notes = notesDraft ?? schedule.notes ?? '';
    const isDirty = notesDraft !== null && notesDraft !== (schedule.notes ?? '');

    async function handleFileChange(event) {
        const file = event.target.files?.[0];
        event.target.value = ''; // lets the user pick the same file again later
        if (!file) return;

        setFeedback(null);
        if (!ALLOWED_TYPES.includes(file.type)) {
            setFeedback({ type: 'error', message: 'Only JPEG, PNG or WebP images are allowed.' });
            return;
        }
        if (file.size > MAX_IMAGE_SIZE) {
            setFeedback({ type: 'error', message: 'Image is too large. Max size is 5MB.' });
            return;
        }

        setImageBusy(true);
        try {
            setSchedule(await scheduleApi.uploadScheduleImage(file));
            setFeedback({ type: 'success', message: 'Schedule image updated.' });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: errorMessage(err, 'Could not upload the image. Please try again.'),
            });
        } finally {
            setImageBusy(false);
        }
    }

    async function handleRemoveImage() {
        setFeedback(null);
        setImageBusy(true);
        try {
            setSchedule(await scheduleApi.removeScheduleImage());
            setFeedback({ type: 'success', message: 'Schedule image removed.' });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: errorMessage(err, 'Could not remove the image. Please try again.'),
            });
        } finally {
            setImageBusy(false);
        }
    }

    async function handleSaveNotes(event) {
        event.preventDefault();
        if (!isDirty) return;

        setFeedback(null);
        setSavingNotes(true);
        try {
            setSchedule(await scheduleApi.updateMyNotes(notes));
            setNotesDraft(null);
            setFeedback({ type: 'success', message: 'Notes saved.' });
        } catch (err) {
            setFeedback({
                type: 'error',
                message: errorMessage(err, 'Could not save your notes. Please try again.'),
            });
        } finally {
            setSavingNotes(false);
        }
    }

    return (
        <AppLayout>
            <div className="mb-8">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">Planner</p>
                <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">
                    Your schedule
                </h1>
            </div>

            {feedback && (
                <div className="mb-6 w-full max-w-none">
                    <Notice type={feedback.type} message={feedback.message} />
                </div>
            )}

            <div className="w-full max-w-none space-y-6">
                {/* Schedule image */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                    <div className="flex flex-wrap items-start justify-between gap-3">
                        <div>
                            <h2 className="text-sm font-semibold text-white">Schedule image</h2>
                            <p className="mt-1 text-xs text-slate-500">JPG, PNG or WebP. Max 5MB.</p>
                        </div>

                        <div className="flex gap-2">
                            <button
                                type="button"
                                disabled={imageBusy}
                                onClick={() => fileInputRef.current?.click()}
                                className="flex h-10 items-center gap-2 rounded-lg bg-violet-500 px-4 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <Icon name="upload" className="size-4" />
                                {imageUrl ? 'Change image' : 'Upload image'}
                            </button>
                            {imageUrl && (
                                <button
                                    type="button"
                                    disabled={imageBusy}
                                    onClick={handleRemoveImage}
                                    className="flex h-10 items-center gap-2 rounded-lg border border-white/[0.09] px-4 text-xs font-medium text-slate-400 transition hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-60"
                                >
                                    <Icon name="trash" className="size-4" />
                                    Remove
                                </button>
                            )}
                        </div>
                    </div>

                    <input
                        ref={fileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp"
                        onChange={handleFileChange}
                        className="hidden"
                    />

                    <div className="relative mt-5">
                        {imageUrl && !imageBroken ? (
                            <a
                                href={imageUrl}
                                target="_blank"
                                rel="noreferrer"
                                title="Open full size"
                                className="block overflow-hidden rounded-xl border border-white/[0.08] bg-black/20"
                            >
                                <img
                                    src={imageUrl}
                                    alt="Your class schedule"
                                    onError={() => setFailedUrl(imageUrl)}
                                    className="max-h-[560px] w-full object-contain"
                                />
                            </a>
                        ) : imageBroken ? (
                            <div className="flex h-56 items-center justify-center rounded-xl border border-dashed border-red-500/20 px-6 text-center text-sm text-red-300">
                                The image could not be loaded. Try uploading it again.
                            </div>
                        ) : (
                            <button
                                type="button"
                                disabled={imageBusy}
                                onClick={() => fileInputRef.current?.click()}
                                className="flex h-56 w-full flex-col items-center justify-center gap-3 rounded-xl border border-dashed border-white/15 text-slate-500 transition hover:border-violet-400/40 hover:bg-violet-500/[0.04] hover:text-violet-300 disabled:cursor-not-allowed disabled:opacity-60"
                            >
                                <Icon name="upload" className="size-7" />
                                <span className="text-sm">Upload a photo or screenshot of your schedule</span>
                            </button>
                        )}

                        {imageBusy && (
                            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/60">
                                <div className="size-7 animate-spin rounded-full border-2 border-white border-t-transparent" />
                            </div>
                        )}
                    </div>
                </section>

                {/* Notes under the schedule */}
                <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                    <form onSubmit={handleSaveNotes}>
                        <div className="mb-2 flex items-center justify-between">
                            <label htmlFor="notes" className="text-sm font-semibold text-white">
                                Notes
                            </label>
                            <span
                                className={`text-xs ${
                                    notes.length > MAX_NOTES_LENGTH ? 'text-red-400' : 'text-slate-500'
                                }`}
                            >
                                {notes.length}/{MAX_NOTES_LENGTH}
                            </span>
                        </div>
                        <textarea
                            id="notes"
                            rows={6}
                            value={notes}
                            disabled={savingNotes}
                            onChange={(event) => setNotesDraft(event.target.value)}
                            placeholder="Anything worth remembering about your schedule"
                            className="w-full resize-y rounded-lg border border-white/10 bg-[#111720] px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:opacity-50"
                        />

                        <div className="mt-4 flex justify-end">
                            <button
                                type="submit"
                                disabled={!isDirty || savingNotes || notes.length > MAX_NOTES_LENGTH}
                                className="h-10 rounded-lg bg-white px-5 text-xs font-semibold text-slate-950 transition hover:bg-slate-200 disabled:cursor-not-allowed disabled:opacity-40"
                            >
                                {savingNotes ? 'Saving...' : 'Save notes'}
                            </button>
                        </div>
                    </form>
                </section>
            </div>
        </AppLayout>
    );
}