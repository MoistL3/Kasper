import { useEffect, useRef, useState } from 'react';
import AppLayout from '../components/AppLayout';
import MathMarkdown from '../components/MathMarkdown';
import { Alert, Icon } from '../components/UI';
import { askMath } from '../api/math';

const MAX_INPUT_LENGTH = 1500; // keep in sync with the backend limit

const SUGGESTIONS = [
    'Solve x² − 5x + 6 = 0 step by step',
    'Find the derivative of x² · sin(x)',
    'احسب تكامل x · e^x بالتفصيل',
    'Explain eigenvalues with a 2×2 example',
];

const errorMessage = (err, fallback) => err.response?.data?.message || fallback;

let nextMessageId = 1;
const createMessage = (role, content, extra = {}) => ({ id: nextMessageId++, role, content, ...extra });

export default function MathAssistant() {
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [sending, setSending] = useState(false);
    const [error, setError] = useState('');

    const requestIdRef = useRef(0); // lets us ignore the answer of a request the user already cleared
    const bottomRef = useRef(null);
    const textareaRef = useRef(null);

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

    function send(text) {
        const content = text.trim();
        if (!content || sending) return;
        if (content.length > MAX_INPUT_LENGTH) {
            setError(`Please keep your question under ${MAX_INPUT_LENGTH} characters.`);
            return;
        }

        const next = [...messages, createMessage('user', content)];
        setMessages(next);
        setInput('');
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

    function useSuggestion(text) {
        setInput(text);
        textareaRef.current?.focus();
    }

    function clearChat() {
        requestIdRef.current += 1; // invalidates any request still in flight
        setMessages([]);
        setInput('');
        setError('');
        setSending(false);
    }

    const lastIsUser = messages.at(-1)?.role === 'user';
    const canSend = !sending && input.trim() !== '' && input.length <= MAX_INPUT_LENGTH;

    return (
        <AppLayout>
            <div className="mb-6 flex max-w-4xl flex-wrap items-end justify-between gap-4">
                <div>
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">Planner</p>
                    <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">
                        Math assistant
                    </h1>
                    <p className="mt-2 text-sm text-slate-500">
                        Ask in English or Arabic and get a step-by-step solution.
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
                                Algebra, calculus, linear algebra, statistics and more. Try one of these:
                            </p>
                            <div className="mt-5 flex flex-wrap justify-center gap-2">
                                {SUGGESTIONS.map((suggestion) => (
                                    <button
                                        key={suggestion}
                                        type="button"
                                        dir="auto"
                                        onClick={() => useSuggestion(suggestion)}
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
                                <p
                                    dir="auto"
                                    className="max-w-[85%] whitespace-pre-wrap break-words rounded-2xl rounded-br-md bg-violet-500 px-4 py-2.5 text-sm text-white"
                                >
                                    {message.content}
                                </p>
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
                    <form onSubmit={handleSubmit} className="flex items-end gap-2">
                        <textarea
                            ref={textareaRef}
                            dir="auto"
                            rows={2}
                            value={input}
                            disabled={sending}
                            aria-label="Your math question"
                            placeholder="Type a problem, e.g. ∫ x² dx from 0 to 3"
                            onChange={(event) => setInput(event.target.value)}
                            onKeyDown={handleKeyDown}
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
        </AppLayout>
    );
}