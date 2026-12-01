import { useRef } from 'react';

// Controlled search box. Escape or the X button clears it.
export default function SearchInput({
                                        value,
                                        onChange,
                                        placeholder = 'Search',
                                        label = 'Search',
                                        className = '',
                                    }) {
    const inputRef = useRef(null);

    function handleKeyDown(event) {
        if (event.key === 'Escape' && value) {
            event.preventDefault();
            onChange('');
        }
    }

    function handleClear() {
        onChange('');
        inputRef.current?.focus();
    }

    return (
        // stopPropagation: the folder page has a custom right-click menu, don't let it hijack the input's native menu (paste)
        <div role="search" onContextMenu={(e) => e.stopPropagation()} className={`relative ${className}`}>
            <svg
                aria-hidden="true"
                className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-slate-500"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth="1.8"
                strokeLinecap="round"
                strokeLinejoin="round"
            >
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
            </svg>

            <input
                ref={inputRef}
                type="text"
                value={value}
                maxLength={100}
                autoComplete="off"
                spellCheck={false}
                aria-label={label}
                placeholder={placeholder}
                onChange={(event) => onChange(event.target.value)}
                onKeyDown={handleKeyDown}
                className="h-10 w-full rounded-lg border border-white/10 bg-[#111720] pl-9 pr-9 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10"
            />

            {value && (
                <button
                    type="button"
                    aria-label="Clear search"
                    onClick={handleClear}
                    className="absolute right-2 top-1/2 flex size-6 -translate-y-1/2 items-center justify-center rounded-md text-slate-500 transition hover:bg-white/[0.06] hover:text-white"
                >
                    <svg
                        aria-hidden="true"
                        className="size-3.5"
                        fill="none"
                        viewBox="0 0 24 24"
                        stroke="currentColor"
                        strokeWidth="2"
                        strokeLinecap="round"
                    >
                        <path d="M6 6l12 12M18 6 6 18" />
                    </svg>
                </button>
            )}
        </div>
    );
}