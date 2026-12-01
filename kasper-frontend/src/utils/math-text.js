// Models sometimes answer with \( ... \) and \[ ... \] even when asked for $ ... $.
// remark-math only understands $ and $$, so convert before rendering.
export function normalizeMathDelimiters(text) {
    return String(text ?? '')
        .replace(/\\\[([\s\S]+?)\\\]/g, (_, math) => `\n$$\n${math.trim()}\n$$\n`)
        .replace(/\\\(([\s\S]+?)\\\)/g, (_, math) => `$${math.trim()}$`);
}