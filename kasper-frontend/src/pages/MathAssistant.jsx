import { useCallback, useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout';
import AnswerPreview from '../components/AnswerPreview';
import MathMarkdown from '../components/MathMarkdown';
import { Alert, Icon } from '../components/UI';
import {
    askMath,
    createMathConversation,
    getMathConversation,
    getMathConversations,
} from '../api/math';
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
const createClientMessageId = () =>
    globalThis.crypto?.randomUUID?.() ?? `${Date.now()}-${Math.random().toString(36).slice(2)}`;
const fromSavedMessage = (message) => ({
    ...message,
    id: message.id,
    images: message.images ?? [],
});
const titleFromMessage = (message) =>
    message?.content?.trim().slice(0, 100) || (message?.images?.length ? 'Image question' : 'New conversation');

export default function MathAssistant() {
    const [messages, setMessages] = useState([]);
    const [conversations, setConversations] = useState([]);
    const [conversationPage, setConversationPage] = useState(1);
    const [conversationPages, setConversationPages] = useState(1);
    const [loadingMoreConversations, setLoadingMoreConversations] = useState(false);
    const [selectedConversationId, setSelectedConversationId] = useState('');
    const [loadingHistory, setLoadingHistory] = useState(true);
    const [loadingConversation, setLoadingConversation] = useState(false);
    const [input, setInput] = useState('');
    const [images, setImages] = useState([]); // [{ id, dataUrl }] waiting to be sent
    const [processing, setProcessing] = useState(false); // shrinking the picked photos
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');
    const [copiedId, setCopiedId] = useState(null);
    const [previewContent, setPreviewContent] = useState(null); // answer shown in the paper preview

    const requestIdRef = useRef(0); // lets us ignore an answer after switching chats
    const conversationLoadIdRef = useRef(0);
    const bottomRef = useRef(null);
    const textareaRef = useRef(null);
    const fileInputRef = useRef(null);

    const closePreview = useCallback(() => setPreviewContent(null), []);

    useEffect(() => {
        let cancelled = false;
        const loadHistory = async () => {
            try {
                const savedResult = await getMathConversations(1, 20);
                if (cancelled) return;
                setConversations(savedResult.conversations);
                setConversationPage(savedResult.page);
                setConversationPages(savedResult.pages);
                const saved = savedResult.conversations;

                if (saved.length > 0) {
                    setLoadingConversation(true);
                    const latest = await getMathConversation(saved[0].id);
                    if (cancelled) return;
                    setSelectedConversationId(saved[0].id);
                    const restoredMessages = latest.messages.map(fromSavedMessage);
                    setMessages(restoredMessages);
                    if (restoredMessages.at(-1)?.role === 'user') {
                        setError('The last question did not receive an answer. You can try it again.');
                    }
                }
            } catch (err) {
                if (!cancelled) {
                    setError(errorMessage(err, 'Could not load your saved conversations.'));
                }
            } finally {
                if (!cancelled) {
                    setLoadingHistory(false);
                    setLoadingConversation(false);
                }
            }
        };

        loadHistory();
        return () => {
            cancelled = true;
        };
    }, []);

    useEffect(() => {
        if (messages.length > 0 || sending) {
            bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
        }
    }, [messages, sending, error]);

    async function run(history, conversationId = selectedConversationId) {
        const requestId = ++requestIdRef.current;
        let activeConversationId = conversationId;
        setError('');
        setSending(true);
        try {
            if (!activeConversationId) {
                const conversation = await createMathConversation();
                if (requestId !== requestIdRef.current) return;
                activeConversationId = conversation.id;
                setSelectedConversationId(conversation.id);
                setConversations((current) => [conversation, ...current]);
            }

            const firstQuestion = history.find((message) => message.role === 'user');
            const title = titleFromMessage(firstQuestion);
            const updatedAt = new Date().toISOString();
            setConversations((current) => {
                const existing = current.find((item) => item.id === activeConversationId);
                const updated = {
                    ...(existing ?? { id: activeConversationId, createdAt: updatedAt }),
                    title: existing?.title && existing.title !== 'New conversation' ? existing.title : title,
                    updatedAt,
                };
                return [updated, ...current.filter((item) => item.id !== activeConversationId)];
            });

            const lastUserMessage = history.at(-1);
            const { reply, truncated } = await askMath(
                activeConversationId,
                lastUserMessage.clientMessageId,
                history
            );
            if (requestId !== requestIdRef.current) return;
            setMessages((prev) => [...prev, createMessage('assistant', reply, { truncated })]);
        } catch (err) {
            if (requestId !== requestIdRef.current) return;
            if (
                err.response?.status === 404 &&
                err.response?.data?.message === 'Conversation not found' &&
                activeConversationId
            ) {
                setSelectedConversationId((current) =>
                    current === activeConversationId ? '' : current
                );
                setConversations((current) =>
                    current.filter((conversation) => conversation.id !== activeConversationId)
                );
            }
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
        const next = [
            ...messages,
            createMessage('user', content, { ...extra, clientMessageId: createClientMessageId() }),
        ];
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

    function startNewChat() {
        requestIdRef.current += 1; // invalidates any request still in flight
        conversationLoadIdRef.current += 1;
        setSelectedConversationId('');
        setMessages([]);
        setInput('');
        setImages([]);
        setError('');
        setSending(false);
        setLoadingConversation(false);
        setPreviewContent(null);
    }

    async function openConversation(conversationId) {
        if (!conversationId) {
            startNewChat();
            return;
        }

        const loadId = ++conversationLoadIdRef.current;
        requestIdRef.current += 1;
        setSending(false);
        setLoadingConversation(true);
        setError('');
        try {
            const saved = await getMathConversation(conversationId);
            if (loadId !== conversationLoadIdRef.current) return;
            setSelectedConversationId(conversationId);
            const restoredMessages = saved.messages.map(fromSavedMessage);
            setMessages(restoredMessages);
            setInput('');
            setImages([]);
            setPreviewContent(null);
            if (restoredMessages.at(-1)?.role === 'user') {
                setError('The last question did not receive an answer. You can try it again.');
            }
        } catch (err) {
            if (loadId === conversationLoadIdRef.current) {
                setError(errorMessage(err, 'Could not open this conversation.'));
            }
        } finally {
            if (loadId === conversationLoadIdRef.current) setLoadingConversation(false);
        }
    }

    async function loadMoreConversations() {
        if (loadingMoreConversations || conversationPage >= conversationPages) return;
        setLoadingMoreConversations(true);
        try {
            const result = await getMathConversations(conversationPage + 1, 20);
            setConversations((current) => [...current, ...result.conversations]);
            setConversationPage(result.page);
            setConversationPages(result.pages);
        } catch (err) {
            setError(errorMessage(err, 'Could not load more conversations.'));
        } finally {
            setLoadingMoreConversations(false);
        }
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
        !loadingHistory &&
        !loadingConversation &&
        (input.trim() !== '' || images.length > 0) &&
        input.length <= MAX_INPUT_LENGTH;

    return (
        <AppLayout>
            <div className="mb-6 flex w-full max-w-none flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">Planner</p>
                    <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">
                        Math assistant
                    </h1>
                    <p className="mt-2 text-sm text-slate-500">
                        Ask in English or Arabic, or attach a photo of the problem.
                    </p>
                </div>

                <div className="flex items-center gap-2">
                    <label className="sr-only" htmlFor="saved-conversations">
                        Saved conversations
                    </label>
                    <select
                        id="saved-conversations"
                        value={selectedConversationId}
                        onChange={(event) => openConversation(event.target.value)}
                        disabled={loadingHistory || loadingConversation || sending || processing}
                        className="h-9 max-w-52 rounded-lg border border-white/[0.09] bg-[#111720] px-3 text-xs text-slate-300 outline-none transition focus:border-violet-500/60 disabled:opacity-50"
                    >
                        <option value="">New conversation</option>
                        {conversations.map((conversation) => (
                            <option key={conversation.id} value={conversation.id}>
                                {conversation.title}
                            </option>
                        ))}
                    </select>
                    <button
                        type="button"
                        onClick={startNewChat}
                        disabled={loadingHistory || loadingConversation || sending || processing}
                        className="h-9 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
                    >
                        New chat
                    </button>
                    {conversationPage < conversationPages && (
                        <button
                            type="button"
                            onClick={loadMoreConversations}
                            disabled={loadingMoreConversations}
                            className="h-9 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-400 transition hover:bg-white/[0.04] hover:text-white disabled:opacity-50"
                        >
                            {loadingMoreConversations ? 'Loading...' : 'More'}
                        </button>
                    )}
                </div>
            </div>

            <div className="flex w-full max-w-none flex-1 flex-col">
                <div role="log" aria-live="polite" className="flex-1 space-y-5 pb-6">
                    {(loadingHistory || loadingConversation) && (
                        <p className="py-8 text-center text-sm text-slate-500">Loading saved conversation...</p>
                    )}

                    {messages.length === 0 && !sending && !loadingHistory && !loadingConversation && (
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
                            disabled={sending || processing || loadingHistory || loadingConversation || images.length >= MAX_IMAGES}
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
                            disabled={sending || loadingHistory || loadingConversation}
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