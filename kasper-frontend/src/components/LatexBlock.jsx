import { useMemo, useState } from 'react';
import katex from 'katex';
import { downloadText } from '../utils/download';
import { Icon } from './UI';

const isFullDocument = (code) => /\\documentclass/.test(code);

const ACTION =
    'flex h-7 items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[11px] font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white';

// A ```latex block from the assistant: Preview (formulas) / Source, plus Copy and Download .tex
export default function LatexBlock({ code }) {
    const fullDocument = isFullDocument(code);
    const [tab, setTab] = useState(fullDocument ? 'source' : 'preview');
    const [copied, setCopied] = useState(false);

    // KaTeX only knows math, so a complete document (\documentclass) cannot be previewed here
    const html = useMemo(
        () =>
            fullDocument
                ? ''
                : katex.renderToString(code, {
                    displayMode: true,
                    throwOnError: false, // a broken formula shows as red text instead of crashing
                    strict: 'ignore',
                }),
        [code, fullDocument]
    );

    async function handleCopy() {
        try {
            await navigator.clipboard.writeText(code);
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
        } catch {
            // clipboard blocked by the browser: nothing useful to show
        }
    }

    return (
        <div className="my-3 overflow-hidden rounded-lg border border-white/10 bg-black/20">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/10 px-3 py-2">
                <div role="tablist" className="flex gap-1">
                    {['preview', 'source'].map((name) => (
                        <button
                            key={name}
                            type="button"
                            role="tab"
                            aria-selected={tab === name}
                            disabled={name === 'preview' && fullDocument}
                            onClick={() => setTab(name)}
                            className={`h-7 rounded-md px-3 text-[11px] font-semibold capitalize transition disabled:cursor-not-allowed disabled:opacity-40 ${
                                tab === name
                                    ? 'bg-violet-500/20 text-violet-200'
                                    : 'text-slate-400 hover:text-white'
                            }`}
                        >
                            {name}
                        </button>
                    ))}
                </div>

                <div className="flex gap-1.5">
                    <button type="button" onClick={handleCopy} className={ACTION}>
                        <Icon name="copy" className="size-3.5" />
                        {copied ? 'Copied' : 'Copy'}
                    </button>
                    <button
                        type="button"
                        onClick={() => downloadText('kasper-math.tex', code, 'text/x-tex;charset=utf-8')}
                        className={ACTION}
                    >
                        <Icon name="download" className="size-3.5" />
                        .tex
                    </button>
                </div>
            </div>

            {fullDocument && (
                <p className="border-b border-white/10 px-3 py-2 text-xs text-amber-300">
                    This is a complete LaTeX document. The browser can only preview formulas, so compile it
                    with pdflatex or paste it into Overleaf.
                </p>
            )}

            {tab === 'preview' && !fullDocument ? (
                <div
                    dir="ltr"
                    className="overflow-x-auto p-4 [&_.katex-display]:my-0"
                    // KaTeX output is safe here: `trust` is off, so \href / \url and friends are disabled
                    dangerouslySetInnerHTML={{ __html: html }}
                />
            ) : (
                <pre dir="ltr" className="overflow-x-auto p-3 text-xs text-slate-200">
                    <code>{code}</code>
                </pre>
            )}
        </div>
    );
}