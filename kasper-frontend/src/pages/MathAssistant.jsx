import { useCallback, useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout';
import AnswerPreview from '../components/AnswerPreview';
import MathMarkdown from '../components/MathMarkdown';
import { Alert, Icon } from '../components/UI';
import { askMath } from '../api/math';
import { fileToDataUrl } from '../utils/image';

const MAX_INPUT_LENGTH = 1500; // keep in sync with the backend limit
const MAX_IMAGES = 3; // keep in sync with the backend limit
const MAX_FILE_SIZE = 15 * 1024 * 1024; // checked before the photo is shrunk
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

const SUGGESTIONS = [
    'Solve x² − 5x + 6 = 0 step by step',
    'Find the derivative of x² · sin(x)',
    'احسب تكامل x · e^x بالتفصيل',
    'Explain eigenvalues with a 2×2 example',
];

const ACTION =
    'flex h-8 items-center gap-1.5 rounded-lg border border-white/[0.09] px-2.5 text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white';

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;

let nextMessageId = 1;
let nextImageId = 1;
const createMessage = (role, content, extra = {}) => ({ id: nextMessageId++, role, content, ...extra });

export default function MathAssistant() {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [images, setImages] = useState([]); // [{ id, dataUrl }] waiting to be sent
    const [processing, setProcessing] = useState(false); // shrinking the picked photos
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const [copiedId, setCopiedId] = useState(null);
    const [previewContent, setPreviewContent] = useState(null); // answer shown in the paper preview

    const requestIdRef = useRef(0); // lets us ignore the answer of a request the user already cleared
    const bottomRef = useRef(null);
    const textareaRef = useRef(null);
    const fileInputRef = useRef(null);

    const closePreview = useCallback(() => setPreviewContent(null), []);

    useEffect(() => {
        if (messages.length > 0 || sending) {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
    }, [messages, sending, error]);

    async function run(history) {
        const requestId = ++requestIdRef.current;
        setError('');
        setSending(true);
        try {
            const { reply, truncated } = await askMath(history);
            if (requestId !== requestIdRef.current) return;
            setMessages((prev) => [...prev, createMessage('assistant', reply, { truncated })]);
        } catch (err) {
            if (requestId !== requestIdRef.current) return;
            setError(errorMessage(err, 'Could not reach the math assistant. Please try again.'));
        } finally {
            if (requestId === requestIdRef.current) setSending(false);
        }
    }

    // ---------- Images ----------

    async function addImages(fileList) {
        const files = Array.from(fileList ?? []);
        if (files.length === 0) return;

        setError('');
        const room = MAX_IMAGES - images.length;
        if (room <= 0) {
            setError(`You can attach up to ${MAX_IMAGES} images.`);
            return;
        }

        setProcessing(true);
        const added = [];
        for (const file of files.slice(0, room)) {
            if (!IMAGE_TYPES.includes(file.type)) {
                setError('Only JPEG, PNG or WebP images are supported.');
                continue;
            }
            if (file.size > MAX_FILE_SIZE) {
                setError('That image is too large (max 15MB).');
                continue;
            }
            try {
                added.push({ id: nextImageId++, dataUrl: await fileToDataUrl(file) });
            } catch {
                setError('Could not read that image. Try another one.');
            }
        }
        if (files.length > room) setError(`Only ${MAX_IMAGES} images are allowed, the rest were ignored.`);

        setImages((prev) => [...prev, ...added].slice(0, MAX_IMAGES));
        setProcessing(false);
    }

    function removeImage(id) {
        setImages((prev) => prev.filter((image) => image.id !== id));
    }

    function handlePaste(event) {
        const files = Array.from(event.clipboardData?.files ?? []).filter((f) => f.type.startsWith('image/'));
        if (files.length > 0) {
            event.preventDefault();
            addImages(files);
        }
    }

    // ---------- Sending ----------

    function send(text) {
        const content = text.trim();
        if ((!content && images.length === 0) || sending || processing) return;
        if (content.length > MAX_INPUT_LENGTH) {
            setError(`Please keep your question under ${MAX_INPUT_LENGTH} characters.`);
            return;
        }

        const extra = images.length > 0 ? { images: images.map((image) => image.dataUrl) } : {};
        const next = [...messages, createMessage('user', content, extra)];
        setMessages(next);
        setInput('');
        setImages([]);
        run(next);
    }

    function handleSubmit(event) {
        event.preventDefault();
        send(input);
    }

    function handleKeyDown(event) {
        // Enter sends, Shift+Enter adds a new line. Ignore Enter while an IME is composing text.
        if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
            event.preventDefault();
            send(input);
        }
    }

    function applySuggestion(text) {
        setInput(text);
        textareaRef.current?.focus();
    }

    function clearChat() {
        requestIdRef.current += 1; // invalidates any request still in flight
        setMessages([]);
        setInput('');
        setImages([]);
        setError('');
        setSending(false);
    }

    async function handleCopy(message) {
        try {
            await navigator.clipboard.writeText(message.content);
            setCopiedId(message.id);
            setTimeout(() => setCopiedId((current) => (current === message.id ? null : current)), 1500);
        } catch {
            setError('Could not copy: your browser blocked clipboard access.');
        }
    }

    const lastIsUser = messages.at(-1)?.role === 'user';
    const canSend =
        !sending &&
        !processing &&
        (input.trim() !== '' || images.length > 0) &&
        input.length <= MAX_INPUT_LENGTH;

    return (
        <AppLayout>
            <div className="mb-6 flex max-w-4xl flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">Planner</p>
                    <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">
                        Math assistant
                    </h1>
                    <p className="mt-2 text-sm text-slate-500">
                        Ask in English or Arabic, or attach a photo of the problem.
                    </p>
                </div>

                {messages.length > 0 && (
                    <button
                        type="button"
                        onClick={clearChat}
                        className="h-9 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-400 transition hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300"
                    >
                        Clear chat
                    </button>
                )}
            </div>

            <div className="flex w-full max-w-4xl flex-1 flex-col">
                <div role="log" aria-live="polite" className="flex-1 space-y-5 pb-6">
                    {messages.length === 0 && !sending && (
                        <section className="flex flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-12 text-center">
                            <div className="flex size-12 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                                <Icon name="sparkles" className="size-6" />
                            </div>
                            <h2 className="mt-5 text-sm font-semibold text-white">Ask any math problem</h2>
                            <p className="mt-1 max-w-sm text-sm text-slate-500">
                                Algebra, calculus, linear algebra, statistics and more. Type it, or attach, paste
                                or drop a photo. Try one of these:
                            </p>
                            <div className="mt-5 flex flex-wrap justify-center gap-2">
                                {SUGGESTIONS.map((suggestion) => (
                                    <button
                                        key={suggestion}
                                        type="button"
                                        dir="auto"
                                        onClick={() => applySuggestion(suggestion)}
                                        className="rounded-lg border border-white/10 px-3 py-2 text-xs text-slate-300 transition hover:border-violet-400/40 hover:bg-violet-500/[0.06] hover:text-white"
                                    >
                                        {suggestion}
                                    </button>
                                ))}
                            </div>
                        </section>
                    )}

                    {messages.map((message) =>
                        message.role === 'user' ? (
                            <div key={message.id} className="flex justify-end">
                                <div className="flex max-w-[85%] flex-col items-end gap-2">
                                    {message.images?.length > 0 && (
                                        <div className="flex flex-wrap justify-end gap-2">
                                            {message.images.map((src, index) => (
                                                <img
                                                    key={index}
                                                    src={src}
                                                    alt={`Attached problem ${index + 1}`}
                                                    className="max-h-40 rounded-lg border border-white/10 object-contain"
                                                />
                                            ))}
                                        </div>
                                    )}
                                    {message.content && (
                                        <p
                                            dir="auto"
                                            className="whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-violet-500 px-4 py-2.5 text-sm text-white"
                                        >
                                            {message.content}
                                        </p>
                                    )}
                                </div>
                            </div>
                        ) : (
                            <div key={message.id} className="flex gap-3">
                                <span className="mt-1 flex size-8 shrink-0 items-center justify-center rounded-lg border border-violet-400/20 bg-violet-500/10 text-violet-300">
                                    <Icon name="sparkles" className="size-4" />
                                </span>
                                <div className="min-w-0 flex-1 rounded-2xl rounded-tl-md border border-white/[0.08] bg-[#11161f]/90 px-4 py-3">
                                    <MathMarkdown>{message.content}</MathMarkdown>
                                    {message.truncated && (
                                        <p className="mt-3 text-xs text-amber-300">
                                            This answer was cut off. Send &ldquo;continue&rdquo; to get the rest.
                                        </p>
                                    )}

                                    <div className="mt-3 flex flex-wrap gap-2 border-t border-white/[0.06] pt-3">
                                        <button type="button" onClick={() => handleCopy(message)} className={ACTION}>
                                            <Icon name="copy" className="size-3.5" />
                                            {copiedId === message.id ? 'Copied' : 'Copy'}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setPreviewContent(message.content)}
                                            className={ACTION}
                                        >
                                            <Icon name="file" className="size-3.5" />
                                            Preview / PDF
                                        </button>
                                    </div>
                                </div>
                            </div>
                        )
                    )}

                    {sending && (
                        <div className="flex items-center gap-3 text-sm text-slate-400">
                            <div className="size-4 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
                            Thinking...
                        </div>
                    )}

                    {error && (
                        <div className="space-y-3">
                            <Alert message={error} />
                            {lastIsUser && !sending && (
                                <button
                                    type="button"
                                    onClick={() => run(messages)}
                                    className="h-9 rounded-lg border border-white/[0.09] px-4 text-xs font-medium text-slate-300 transition hover:bg-white/[0.04] hover:text-white"
                                >
                                    Try again
                                </button>
                            )}
                        </div>
                    )}

                    <div ref={bottomRef} />
                </div>

                <div className="sticky bottom-0 bg-[#0c1017]/95 pb-4 pt-3 backdrop-blur">
                    {(images.length > 0 || processing) && (
                        <div className="mb-2 flex flex-wrap items-center gap-2">
                            {images.map((image, index) => (
                                <div key={image.id} className="relative">
                                    <img
                                        src={image.dataUrl}
                                        alt={`Attachment ${index + 1}`}
                                        className="size-16 rounded-lg border border-white/10 object-cover"
                                    />
                                    <button
                                        type="button"
                                        aria-label={`Remove image ${index + 1}`}
                                        onClick={() => removeImage(image.id)}
                                        className="absolute -right-1.5 -top-1.5 flex size-5 items-center justify-center rounded-full bg-slate-700 text-xs leading-none text-white transition hover:bg-red-500"
                                    >
                                        ×
                                    </button>
                                </div>
                            ))}
                            {processing && (
                                <div className="flex size-16 items-center justify-center rounded-lg border border-dashed border-white/15">
                                    <div className="size-4 animate-spin rounded-full border-2 border-violet-400 border-t-transparent" />
                                </div>
                            )}
                        </div>
                    )}

                    <form
                        onSubmit={handleSubmit}
                        onDragOver={(event) => event.preventDefault()}
                        onDrop={(event) => {
                            event.preventDefault();
                            addImages(event.dataTransfer.files);
                        }}
                        className="flex items-end gap-2"
                    >
                        <input
                            ref={fileInputRef}
                            type="file"
                            multiple
                            accept="image/jpeg,image/png,image/webp"
                            className="hidden"
                            onChange={(event) => {
                                addImages(event.target.files);
                                event.target.value = ''; // lets the user pick the same photo again
                            }}
                        />
                        <button
                            type="button"
                            aria-label="Attach an image"
                            disabled={sending || processing || images.length >= MAX_IMAGES}
                            onClick={() => fileInputRef.current?.click()}
                            className="flex size-[52px] shrink-0 items-center justify-center rounded-xl border border-white/10 text-slate-400 transition hover:border-violet-400/40 hover:text-violet-300 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Icon name="image" className="size-5" />
                        </button>

                        <textarea
                            ref={textareaRef}
                            dir="auto"
                            rows={2}
                            value={input}
                            disabled={sending}
                            aria-label="Your math question"
                            placeholder="Type a problem, or attach / paste a photo of it"
                            onChange={(event) => setInput(event.target.value)}
                            onKeyDown={handleKeyDown}
                            onPaste={handlePaste}
                            className="max-h-40 min-h-[52px] w-full resize-none rounded-xl border border-white/10 bg-[#111720] px-3.5 py-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:opacity-50"
                        />
                        <button
                            type="submit"
                            disabled={!canSend}
                            aria-label="Send question"
                            className="flex size-[52px] shrink-0 items-center justify-center rounded-xl bg-violet-500 text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50"
                        >
                            <Icon name="arrow" className="size-5" />
                        </button>
                    </form>

                    <div className="mt-2 flex items-center justify-between gap-3 text-xs text-slate-600">
                        <span>AI can make mistakes. Double-check important results.</span>
                        <span className={input.length > MAX_INPUT_LENGTH ? 'text-red-400' : ''}>
                            {input.length}/{MAX_INPUT_LENGTH}
                        </span>
                    </div>
                </div>
            </div>

            {previewContent !== null && <AnswerPreview content={previewContent} onClose={closePreview} />}
        </AppLayout>
    );
}