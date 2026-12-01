// Pure helpers (no React) for client-side search.

// Lowercase + strip accents/Arabic diacritics + unify common Arabic letter variants
export const normalize = (value) =>
    String(value ?? '')
        .normalize('NFKD')
        .replace(/\p{M}/gu, '') // accents and tashkeel (also turns أ / إ / آ into ا)
        .replace(/ى/g, 'ي')
        .replace(/ة/g, 'ه')
        .toLowerCase()
        .trim();

// Keeps the items whose name contains EVERY word of the query (any order).
// An empty query returns the original array untouched.
export function filterByName(items, query, getName = (item) => item.name) {
    const tokens = normalize(query).split(/\s+/).filter(Boolean);
    if (tokens.length === 0) return items;

    return items.filter((item) => {
        const name = normalize(getName(item));
        return tokens.every((token) => name.includes(token));
    });
}