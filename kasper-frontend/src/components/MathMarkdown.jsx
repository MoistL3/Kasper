import { Children, isValidElement, memo } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import remarkMath from 'remark-math';
import rehypeKatex from 'rehype-katex';
import 'katex/dist/katex.min.css';
import LatexBlock from './LatexBlock';
import { normalizeMathDelimiters } from '../utils/math-text';

const REMARK_PLUGINS = [remarkGfm, remarkMath];
// throwOnError: false -> a broken formula shows as red text instead of crashing the whole answer
const REHYPE_PLUGINS = [[rehypeKatex, { throwOnError: false, strict: 'ignore' }]];

const PRE_CLASS =
    'my-3 overflow-x-auto rounded-lg border border-white/10 bg-black/30 p-3 text-xs [&_code]:bg-transparent [&_code]:p-0';

// react-markdown passes the AST `node` prop; we drop it so it never reaches the DOM.
// dir="auto" lets Arabic paragraphs render right-to-left and English ones left-to-right.
// eslint-disable-next-line no-unused-vars
const styled = (Tag, base, extra = {}) => function Styled({ node, className = '', ...props }) {
    return <Tag {...extra} {...props} className={`${base} ${className}`.trim()} />;
};

// ```latex blocks get Preview / Source / Copy / Download; every other code block stays a plain <pre>
// eslint-disable-next-line no-unused-vars
function Pre({ node, children, className = '', ...props }) {
    const child = Children.toArray(children)[0];
    const language = isValidElement(child)
        ? /language-(\w+)/.exec(child.props.className ?? '')?.[1]
        : null;

    if (language === 'latex' || language === 'tex') {
        return <LatexBlock code={String(child.props.children ?? '').replace(/\n$/, '')} />;
    }
    return (
        <pre {...props} className={`${PRE_CLASS} ${className}`.trim()}>
            {children}
        </pre>
    );
}

const COMPONENTS = {
    p: styled('p', 'my-2 leading-7', { dir: 'auto' }),
    h1: styled('h3', 'mb-2 mt-4 text-base font-semibold text-white', { dir: 'auto' }),
    h2: styled('h3', 'mb-2 mt-4 text-base font-semibold text-white', { dir: 'auto' }),
    h3: styled('h4', 'mb-1 mt-3 text-sm font-semibold text-white', { dir: 'auto' }),
    ul: styled('ul', 'my-2 list-disc space-y-1 ps-6', { dir: 'auto' }),
    ol: styled('ol', 'my-2 list-decimal space-y-1 ps-6', { dir: 'auto' }),
    li: styled('li', 'leading-7', { dir: 'auto' }),
    strong: styled('strong', 'font-semibold text-white'),
    blockquote: styled('blockquote', 'my-3 border-s-2 border-violet-400/40 ps-4 text-slate-300', { dir: 'auto' }),
    hr: styled('hr', 'my-4 border-white/10'),
    pre: Pre,
    code: styled('code', 'rounded bg-white/10 px-1.5 py-0.5 font-mono text-[0.85em]'),
    th: styled('th', 'border border-white/10 bg-white/[0.04] px-3 py-2 font-medium text-white'),
    td: styled('td', 'border border-white/10 px-3 py-2'),
    a: styled('a', 'text-violet-300 underline underline-offset-2 hover:text-violet-200', {
        target: '_blank',
        rel: 'noreferrer',
    }),
    // eslint-disable-next-line no-unused-vars
    table: ({ node, ...props }) => (
        <div className="my-3 overflow-x-auto">
            <table className="w-full border-collapse text-left text-sm" {...props} />
        </div>
    ),
};

function MathMarkdown({ children }) {
    return (
        <div className="min-w-0 break-words text-sm text-slate-200 [&_.katex-display]:overflow-x-auto [&_.katex-display]:overflow-y-hidden [&_.katex-display]:py-1">
            <ReactMarkdown
                remarkPlugins={REMARK_PLUGINS}
                rehypePlugins={REHYPE_PLUGINS}
                components={COMPONENTS}
            >
                {normalizeMathDelimiters(children)}
            </ReactMarkdown>
        </div>
    );
}

// memo: typing in the input re-renders the page, and KaTeX should not re-parse old answers on every key
export default memo(MathMarkdown);