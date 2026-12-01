import { useEffect } from 'react';
import { createPortal } from 'react-dom';
import MathMarkdown from './MathMarkdown';
import { downloadText } from '../utils/download';
import { Icon } from './UI';

const ACTION =
    'flex h-9 items-center gap-2 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-300 transition hover:bg-white/[0.04] hover:text-white';

// Full-screen "paper" view of one answer. Print -> "Save as PDF" gives a vector PDF with selectable text.
// It is rendered in a portal so the print stylesheet (index.css) can hide the rest of the app.
export default function AnswerPreview({ content, onClose }) {
    useEffect(() => {
        const onKey = (event) => event.key === 'Escape' && onClose();
        const previousOverflow = document.body.style.overflow;
        window.addEventListener('keydown', onKey);
        document.body.style.overflow = 'hidden';
        return () => {
            window.removeEventListener('keydown', onKey);
            document.body.style.overflow = previousOverflow;
        };
    }, [onClose]);

    return createPortal(
        <div
            role="dialog"
            aria-modal="true"
            aria-label="Document preview"
            className="print-portal fixed inset-0 z-50 flex flex-col bg-[#0c1017]/95 backdrop-blur"
        >
            <div className="no-print flex flex-wrap items-center justify-between gap-3 border-b border-white/10 px-5 py-3">
                <p className="text-sm font-semibold text-white">Document preview</p>
                <div className="flex flex-wrap gap-2">
                    <button
                        type="button"
                        onClick={() => window.print()}
                        className="flex h-9 items-center gap-2 rounded-lg bg-violet-500 px-4 text-xs font-semibold text-white transition hover:bg-violet-400"
                    >
                        <Icon name="download" className="size-4" />
                        Print / Save as PDF
                    </button>
                    <button
                        type="button"
                        onClick={() => downloadText('kasper-math-solution.md', content, 'text/markdown;charset=utf-8')}
                        className={ACTION}
                    >
                        Markdown
                    </button>
                    <button type="button" onClick={onClose} className={ACTION}>
                        Close
                    </button>
                </div>
            </div>

            <div className="print-scroll flex-1 overflow-y-auto px-4 py-6">
                <article className="paper mx-auto max-w-[820px] rounded-md bg-white p-10 shadow-2xl">
                    <MathMarkdown>{content}</MathMarkdown>
                </article>
            </div>
        </div>,
        document.body
    );
}