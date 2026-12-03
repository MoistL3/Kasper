import { useMemo, useState } from 'react';
import katex from 'katex';
import { downloadText } from '../utils/download';
import { latexToHtml } from '../utils/latex-preview';
import { Icon } from './UI';

const isFullDocument = (code) => /\\documentclass/.test(code);

const ACTION =
    'flex h-7 items-center gap-1.5 rounded-md border border-white/10 px-2.5 text-[11px] font-medium text-slate-300 transition hover:bg-white/[0.06] hover:text-white';

export default function LatexBlock({ code }) {
    const fullDocument = isFullDocument(code);
    const [tab, setTab] = useState('preview');
    const [copied, setCopied] = useState(false);

    const html = useMemo(() => {
        try {
            return fullDocument
                ? latexToHtml(code)
                : katex.renderToString(code, {
                    displayMode: true,
                    throwOnError: false,
                    strict: 'ignore',
                });
        } catch {
            return ''; // the Source tab is still there
        }
    }, [code, fullDocument]);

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
                            onClick={() => setTab(name)}
                            className={`h-7 rounded-md px-3 text-[11px] font-semibold capitalize transition ${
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

            {fullDocument && tab === 'preview' && (
                <p className="border-b border-white/10 px-3 py-2 text-xs text-amber-300">
                    Approximate preview. For the exact output, compile the .tex with pdflatex or Overleaf.
                </p>
            )}

            {tab === 'preview' && html ? (
                <div
                    dir="ltr"
                    className={
                        fullDocument
                            ? 'latex-doc max-h-[600px] overflow-y-auto p-5'
                            : 'overflow-x-auto p-4 [&_.katex-display]:my-0'
                    }
                    // Safe: the converter escapes all text and KaTeX runs with `trust` off
                    dangerouslySetInnerHTML={{ __html: html }}
                />
            ) : tab === 'preview' ? (
                <p className="p-4 text-xs text-slate-400">Could not render a preview. Check the Source tab.</p>
            ) : (
                <pre dir="ltr" className="overflow-x-auto p-3 text-xs text-slate-200">
                    <code>{code}</code>
                </pre>
            )}
        </div>
    );
}