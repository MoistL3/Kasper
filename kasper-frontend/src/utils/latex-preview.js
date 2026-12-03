import katex from 'katex';

const escapeHtml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

// Reads a balanced {...} group that starts at s[start] === '{'. Returns [content, indexAfter] or null.
function readGroup(s, start) {
    let depth = 0;
    for (let i = start; i < s.length; i += 1) {
        const ch = s[i];
        if (ch === '\\') {
            i += 1;
            continue;
        }
        if (ch === '{') depth += 1;
        else if (ch === '}') {
            depth -= 1;
            if (depth === 0) return [s.slice(start + 1, i), i + 1];
        }
    }
    return null;
}

function commandArg(src, name) {
    const m = new RegExp(`\\\\${name}\\s*\\{`).exec(src);
    if (!m) return null;
    const group = readGroup(src, m.index + m[0].length - 1);
    return group ? group[0] : null;
}

// \newcommand / \renewcommand / \DeclareMathOperator -> KaTeX macros
function parseMacros(src) {
    const macros = {};
    const cmd = /\\(?:re)?newcommand\*?\s*\{?\\([a-zA-Z]+)\}?\s*(?:\[(\d)\])?\s*\{/g;
    let m;
    while ((m = cmd.exec(src)) !== null) {
        const group = readGroup(src, m.index + m[0].length - 1);
        if (group) macros[`\\${m[1]}`] = group[0];
    }
    const op = /\\DeclareMathOperator(\*?)\s*\{\\([a-zA-Z]+)\}\s*\{/g;
    while ((m = op.exec(src)) !== null) {
        const group = readGroup(src, m.index + m[0].length - 1);
        if (group) macros[`\\${m[2]}`] = `\\operatorname${m[1]}{${group[0]}}`;
    }
    return macros;
}

// \newtheorem{name}[shared]{Title}[within]
function parseTheorems(src) {
    const theorems = {};
    for (const name of ['theorem', 'lemma', 'proposition', 'corollary', 'definition', 'example', 'remark']) {
        theorems[name] = {
            title: name[0].toUpperCase() + name.slice(1),
            counter: name,
            numbered: true,
            within: null,
        };
    }
    const re = /\\newtheorem(\*?)\{(\w+)\}(?:\[(\w+)\])?\{([^}]*)\}(?:\[(\w+)\])?/g;
    let m;
    while ((m = re.exec(src)) !== null) {
        theorems[m[2]] = {
            title: m[4],
            counter: m[3] || m[2],
            numbered: m[1] !== '*',
            within: m[5] || null,
        };
    }
    return theorems;
}

const INLINE = {
    textbf: ['<strong>', '</strong>'],
    emph: ['<em>', '</em>'],
    textit: ['<em>', '</em>'],
    textsl: ['<em>', '</em>'],
    texttt: ['<code class="lt-code">', '</code>'],
    underline: ['<u>', '</u>'],
    textsc: ['<span class="lt-sc">', '</span>'],
    textrm: ['<span>', '</span>'],
    textsf: ['<span>', '</span>'],
    mbox: ['<span>', '</span>'],
};
const BRACE_STYLE = {
    bf: INLINE.textbf,
    bfseries: INLINE.textbf,
    it: INLINE.emph,
    itshape: INLINE.emph,
    em: INLINE.emph,
    sl: INLINE.emph,
};
const BLOCKS = {
    abstract: ['<div class="lt-abstract"><strong>Abstract</strong> ', '</div>'],
    center: ['<div class="lt-center">', '</div>'],
    quote: ['<blockquote class="lt-quote">', '</blockquote>'],
    quotation: ['<blockquote class="lt-quote">', '</blockquote>'],
    itemize: ['<ul class="lt-list"><li>', '</li></ul>'],
    enumerate: ['<ol class="lt-list"><li>', '</li></ol>'],
};
const UPRIGHT = new Set(['definition', 'example', 'remark', 'note', 'notation', 'exercise', 'problem', 'solution']);
const LEVELS = { section: 1, subsection: 2, subsubsection: 3 };
const PB = '<span class="lt-pb"></span>';

// Best-effort conversion of a full LaTeX document to HTML. Text is escaped, math goes through KaTeX.
export function latexToHtml(source) {
    const begin = source.indexOf('\\begin{document}');
    let body = begin === -1 ? source : source.slice(begin + '\\begin{document}'.length);
    const end = body.indexOf('\\end{document}'); // missing when the answer was cut off: that is fine
    if (end !== -1) body = body.slice(0, end);
    if (begin === -1) {
        body = body.replace(/\\(?:documentclass|usepackage)(?:\[[^\]]*\])?\{[^{}]*\}/g, '');
    }

    const macros = parseMacros(source);
    const theorems = parseTheorems(source);

    // Anything already converted to HTML is parked here so later text rules cannot touch it
    const store = [];
    const hold = (html) => {
        store.push(html);
        return `\uE000${store.length - 1}\uE001`;
    };
    const renderMath = (tex, display) =>
        hold(
            katex.renderToString(
                tex.replace(/\\label\{[^{}]*\}|\\(?:nonumber|notag|qedhere)(?![a-zA-Z])/g, ''),
                { displayMode: display, throwOnError: false, strict: 'ignore', macros }
            )
        );

    // \maketitle -> internal markers (so the title can contain math / formatting)
    const title = commandArg(source, 'title');
    const author = commandArg(source, 'author');
    const date = commandArg(source, 'date');
    body = body.replace(
        /\\maketitle/g,
        () => `\\ltxtitle{${title ?? ''}}\\ltxauthor{${author ?? ''}}\\ltxdate{${date ?? '\\today'}}`
    );

    // 1) comments, then escaped characters (\% \& \_ ...) and \today
    body = body
        .replace(/(^|[^\\])%.*$/gm, '$1')
        .replace(/\\today(?![a-zA-Z])/g, () =>
            hold(new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }))
        )
        .replace(/\\([&%_#{}$])/g, (_, ch) => hold(ch === '&' ? '&amp;' : ch));

    // 2) math (display environments first, inline $...$ last)
    const wrapped = { align: 'aligned', flalign: 'aligned', eqnarray: 'aligned', gather: 'gathered' };
    body = body
        .replace(
            /\\begin\{(equation|align|flalign|gather|multline|eqnarray)(\*?)\}([\s\S]*?)\\end\{\1\2\}/g,
            (_, env, _star, inner) =>
                wrapped[env]
                    ? renderMath(`\\begin{${wrapped[env]}}${inner}\\end{${wrapped[env]}}`, true)
                    : renderMath(inner, true)
        )
        .replace(/\$\$([\s\S]+?)\$\$/g, (_, tex) => renderMath(tex, true))
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, tex) => renderMath(tex, true))
        .replace(/\\\(([\s\S]+?)\\\)/g, (_, tex) => renderMath(tex, false))
        .replace(/\$([^$]+?)\$/g, (_, tex) => renderMath(tex, false));

    // 3) everything left is plain text: escape it
    body = escapeHtml(body);

    // 4) inline formatting, innermost first so nesting works
    let prev;
    do {
        prev = body;
        body = body
            .replace(
                /\\(textbf|emph|textit|textsl|texttt|underline|textsc|textrm|textsf|mbox)\{([^{}]*)\}/g,
                (_, cmd, inner) => `${INLINE[cmd][0]}${inner}${INLINE[cmd][1]}`
            )
            .replace(
                /\{\\(bf|bfseries|it|itshape|em|sl)\s+([^{}]*)\}/g,
                (_, cmd, inner) => `${BRACE_STYLE[cmd][0]}${inner}${BRACE_STYLE[cmd][1]}`
            )
            .replace(/\\footnote\{([^{}]*)\}/g, (_, inner) => ` <small>(${inner})</small>`)
            .replace(/\\thanks\{[^{}]*\}/g, '')
            .replace(/\\href\{[^{}]*\}\{([^{}]*)\}/g, '$1')
            .replace(/\\url\{([^{}]*)\}/g, '$1');
    } while (body !== prev);

    // 5) sections and environments, in document order (theorem numbering depends on it)
    const counters = {};
    const sections = [0, 0, 0];
    body = body.replace(
        /\\(section|subsection|subsubsection)(\*?)\{([^{}]*)\}|\\begin\{(\w+)(\*?)\}(?:\[([^\]]*)\])?|\\end\{(\w+)\*?\}/g,
        (_, cmd, star, heading, open, openStar, opt, close) => {
            if (cmd) {
                const level = LEVELS[cmd];
                let label = '';
                if (!star) {
                    sections[level - 1] += 1;
                    for (let i = level; i < 3; i += 1) sections[i] = 0;
                    if (level === 1) {
                        for (const key of Object.keys(counters)) {
                            if (theorems[key]?.within === 'section') counters[key] = 0;
                        }
                    }
                    label = `${sections.slice(0, level).join('.')}&nbsp;&nbsp;`;
                }
                return `<h${level + 1} class="lt-h${level}">${label}${heading}</h${level + 1}>`;
            }

            if (open) {
                if (Object.hasOwn(BLOCKS, open)) return BLOCKS[open][0];
                if (open === 'proof') return `<div class="lt-proof"><em>${opt || 'Proof'}.</em> `;
                if (Object.hasOwn(theorems, open)) {
                    const thm = theorems[open];
                    let label = escapeHtml(thm.title);
                    if (thm.numbered && !openStar) {
                        counters[thm.counter] = (counters[thm.counter] ?? 0) + 1;
                        const n = counters[thm.counter];
                        label += theorems[thm.counter]?.within === 'section' ? ` ${sections[0]}.${n}` : ` ${n}`;
                    }
                    if (opt) label += ` (${opt})`;
                    const style = UPRIGHT.has(open) ? 'upright' : 'plain';
                    return `<div class="lt-thm lt-${style}"><strong>${label}.</strong> `;
                }
                return ''; // unknown environment: drop the tag, keep the content
            }

            if (Object.hasOwn(BLOCKS, close)) return BLOCKS[close][1];
            if (close === 'proof') return '<span class="lt-qed">∎</span></div>';
            if (Object.hasOwn(theorems, close)) return '</div>';
            return '';
        }
    );

    // 6) lists, title block, spacing, typography
    body = body
        .replace(/\\item(?![a-zA-Z])(?:\[([^\]]*)\])?/g, (_, label) =>
            label ? `</li><li><strong>${label}</strong> ` : '</li><li>'
        )
        .replace(/\\(?:ref|eqref|pageref|cite|citep|citet)\{([^{}]*)\}/g, '[$1]')
        .replace(/\\(?:label|vspace|hspace)\*?\{[^{}]*\}/g, '')
        .replace(
            /\\(?:newpage|clearpage|noindent|centering|medskip|bigskip|smallskip|tableofcontents|hfill|raggedright|large|Large|LARGE|small|footnotesize|normalsize)(?![a-zA-Z])/g,
            ''
        )
        .replace(/\\paragraph\*?\{([^{}]*)\}/g, '<strong>$1.</strong> ')
        .replace(/\\par(?![a-zA-Z])/g, PB)
        .replace(/\\(?:quad|qquad)(?![a-zA-Z])/g, '&emsp;')
        .replace(/\\ltxtitle\{([^{}]*)\}/g, (_, v) => (v.trim() ? `<h1 class="lt-title">${v}</h1>` : ''))
        .replace(/\\ltxauthor\{([^{}]*)\}/g, (_, v) => (v.trim() ? `<div class="lt-author">${v}</div>` : ''))
        .replace(/\\ltxdate\{([^{}]*)\}/g, (_, v) => (v.trim() ? `<div class="lt-date">${v}</div>` : ''))
        .replace(/\\\\(?:\[[^\]]*\])?/g, '<br>')
        .replace(/---/g, '—')
        .replace(/--/g, '–')
        .replace(/``/g, '“')
        .replace(/''/g, '”')
        .replace(/\\(?:ldots|dots|cdots)(?![a-zA-Z])/g, '…')
        .replace(/~/g, '&nbsp;')
        .replace(/\n[ \t]*\n+/g, PB)
        .replace(/\n/g, ' ')
        .replace(/\\[a-zA-Z]+\*?/g, '') // unknown commands
        .replace(/[{}]/g, '')
        .replace(/(<(?:ul|ol)[^>]*>)<li>(?:\s|<span class="lt-pb"><\/span>)*<\/li><li>/g, '$1<li>');

    return body.replace(/\uE000(\d+)\uE001/g, (_, i) => store[Number(i)] ?? '');
}