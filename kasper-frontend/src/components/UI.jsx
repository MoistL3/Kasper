export function Icon({ name, className = 'size-5' }) {
    const paths = {
        arrow: <path d="m9 18 6-6-6-6" />,
        home: (
    <>
        <path d="m3 10 9-7 9 7" />
        <path d="M5 9v12h14V9" />
        <path d="M9 21v-8h6v8" />
    </>
),
        chevron: <path d="m15 18-6-6 6-6" />,
        folder: (
            <path d="M3.8 6.8A1.8 1.8 0 0 1 5.6 5h3l2 2h7.8a1.8 1.8 0 0 1 1.8 1.8v8.4a1.8 1.8 0 0 1-1.8 1.8H5.6a1.8 1.8 0 0 1-1.8-1.8Z" />
        ),
        grid: (
            <>
                <rect width="6" height="6" x="4" y="4" rx="1" />
                <rect width="6" height="6" x="14" y="4" rx="1" />
                <rect width="6" height="6" x="4" y="14" rx="1" />
                <rect width="6" height="6" x="14" y="14" rx="1" />
            </>
        ),
        logout: (
            <>
                <path d="M10 5H6.8A1.8 1.8 0 0 0 5 6.8v10.4A1.8 1.8 0 0 0 6.8 19H10" />
                <path d="m15 16 4-4-4-4M19 12H9" />
            </>
        ),
        menu: <path d="M5 7h14M5 12h14M5 17h14" />,
        plus: <path d="M12 5v14M5 12h14" />,
        settings: (
            <>
                <circle cx="12" cy="12" r="3" />
                <path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1-2.8 2.8-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6v.2h-4V21a1.7 1.7 0 0 0-1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1L4.2 17l.1-.1a1.7 1.7 0 0 0 .3-1.9A1.7 1.7 0 0 0 3 14H2.8v-4H3a1.7 1.7 0 0 0 1.6-1 1.7 1.7 0 0 0-.3-1.9L4.2 7 7 4.2l.1.1a1.7 1.7 0 0 0 1.9.3A1.7 1.7 0 0 0 10 3v-.2h4V3a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1L19.8 7l-.1.1a1.7 1.7 0 0 0-.3 1.9 1.7 1.7 0 0 0 1.6 1h.2v4H21a1.7 1.7 0 0 0-1.6 1Z" />
            </>
        ),
        sparkles: (
            <>
                <path d="m12 3 .8 2.2A6.2 6.2 0 0 0 16.5 9l2.2.8-2.2.8a6.2 6.2 0 0 0-3.7 3.7l-.8 2.2-.8-2.2a6.2 6.2 0 0 0-3.7-3.7l-2.2-.8L7.5 9a6.2 6.2 0 0 0 3.7-3.8Z" />
                <path d="m18.5 15 .3.9a3 3 0 0 0 1.8 1.8l.9.3-.9.3a3 3 0 0 0-1.8 1.8l-.3.9-.3-.9a3 3 0 0 0-1.8-1.8l-.9-.3.9-.3a3 3 0 0 0 1.8-1.8Z" />
            </>
        ),
        star: (
                  <path d="m12 3 2.8 5.7 6.2.9-4.5 4.4 1.1 6.2-5.6-2.9-5.6 2.9 1.1-6.2L3 9.6l6.2-.9Z" />
        ),
        user: (
            <>
                <circle cx="12" cy="8" r="4" />
                <path d="M4 21a8 8 0 0 1 16 0" />
            </>
        ),
        camera: (
            <>
                <path d="M14.5 4h-5L8 6H5a2 2 0 0 0-2 2v9a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V8a2 2 0 0 0-2-2h-3Z" />
                <circle cx="12" cy="12" r="3.5" />
            </>
        ),
        trash: (
            <>
                <path d="M4 7h16" />
                <path d="M10 11v6M14 11v6" />
                <path d="m6 7 1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12" />
                <path d="M9 7V4h6v3" />
            </>
        ),
        tasks: (
            <>
                <path d="m9 11 3 3L22 4" />
                <path d="M21 12v7a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h11" />
            </>
        ),
        calendar: (
            <>
                <rect width="18" height="18" x="3" y="4" rx="2" />
                <path d="M16 2v4M8 2v4M3 10h18" />
            </>
        ),
        calculator: (
            <>
                <rect width="16" height="20" x="4" y="2" rx="2" />
                <path d="M8 6h8" />
                <path d="M16 14v4" />
                <path d="M16 10h.01M12 10h.01M8 10h.01M12 14h.01M8 14h.01M12 18h.01M8 18h.01" />
            </>
        ),
        upload: (
            <>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <path d="m17 8-5-5-5 5" />
                <path d="M12 3v12" />
            </>
        ),
        check: <path d="m5 12 5 5L20 7" />,
        pencil: (
            <>
                <path d="M12 20h9" />
                <path d="M16.5 3.5a2.12 2.12 0 0 1 3 3L7 19l-4 1 1-4Z" />
            </>
        ),
        file: (
            <>
                <path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8Z" />
                <path d="M14 2v6h6" />
                <path d="M8 13h8M8 17h5" />
            </>
        ),
        image: (
            <>
                <rect width="18" height="18" x="3" y="3" rx="2" />
                <circle cx="9" cy="9" r="2" />
                <path d="m21 15-3.1-3.1a2 2 0 0 0-2.8 0L6 21" />
            </>
        ),
        download: (
            <>
                <path d="M21 15v4a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2v-4" />
                <path d="m7 10 5 5 5-5" />
                <path d="M12 15V3" />
            </>
        ),
        copy: (
            <>
                <rect width="14" height="14" x="8" y="8" rx="2" />
                <path d="M4 16c-1.1 0-2-.9-2-2V4c0-1.1.9-2 2-2h10c1.1 0 2 .9 2 2" />
            </>
        ),
        shield: <path d="M12 3 4.5 6v5.5c0 4.6 3.2 8.4 7.5 9.5 4.3-1.1 7.5-4.9 7.5-9.5V6Z" />,
    };

    return (
        <svg
            aria-hidden="true"
            className={className}
            fill="none"
            viewBox="0 0 24 24"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
        >
            {paths[name]}
        </svg>
    );
}

export function Logo({ compact = false }) {
    return (
        <div className="flex items-center gap-3">
            <div className="brand-mark" aria-hidden="true">
                <span />
                <span />
            </div>
            {!compact && (
                <>
                    <span className="text-[19px] font-semibold tracking-[-0.03em] text-white">Kasper</span>
                    {/* الـ wrapper بيتقص (overflow hidden) والـ border جوه الـ span الداخلي */}
                    <span className="tagline hidden sm:inline-block">
                        <span className="block whitespace-nowrap border-l border-white/10 pl-3 text-xs font-medium text-violet-300">
                            your smart academic assistant
                        </span>
                    </span>
                </>
            )}
        </div>
    );
}

export function Field({
                          label,
                          type = 'text',
                          placeholder,
                          value,
                          onChange,
                          autoComplete,
                          hint,
                          disabled = false,
                      }) {
    const id = label.toLowerCase().replaceAll(' ', '-');

    return (
        <div>
            <div className="mb-2 flex items-center justify-between">
                <label htmlFor={id} className="text-[13px] font-medium text-slate-300">
                    {label}
                </label>
                {hint && <span className="text-xs text-slate-500">{hint}</span>}
            </div>
            <input
                id={id}
                type={type}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
                placeholder={placeholder}
                autoComplete={autoComplete}
                className="h-11 w-full rounded-lg border border-white/10 bg-[#111720] px-3.5 text-sm text-white outline-none transition placeholder:text-slate-600 focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:opacity-50"
            />
        </div>
    );
}

export function SelectField({
                                label,
                                value,
                                onChange,
                                options,
                                placeholder,
                                hint,
                                disabled = false,
                            }) {
    const id = label.toLowerCase().replaceAll(' ', '-');

    return (
        <div>
            <div className="mb-2 flex items-center justify-between">
                <label htmlFor={id} className="text-[13px] font-medium text-slate-300">
                    {label}
                </label>
                {hint && <span className="text-xs text-slate-500">{hint}</span>}
            </div>
            <select
                id={id}
                value={value}
                disabled={disabled}
                onChange={(event) => onChange(event.target.value)}
                className="h-11 w-full cursor-pointer rounded-lg border border-white/10 bg-[#111720] px-3 text-sm text-white outline-none transition focus:border-violet-500/70 focus:ring-4 focus:ring-violet-500/10 disabled:cursor-not-allowed disabled:opacity-50"
            >
                <option value="" disabled>
                    {placeholder}
                </option>
                {options.map((option) => (
                    <option key={option} value={option}>
                        {option}
                    </option>
                ))}
            </select>
        </div>
    );
}

export function AuthLayout({ children }) {
    return (
        <main className="auth-bg relative flex min-h-screen flex-col overflow-hidden px-5 py-7 sm:px-8">
            <div className="auth-glow" />
            <header className="relative z-10 mx-auto flex w-full max-w-6xl items-center justify-between">
                <Logo />
                <span className="hidden text-xs font-medium tracking-wide text-slate-600 sm:block">
          SECURE WORKSPACE
        </span>
            </header>
            <div className="relative z-10 flex flex-1 items-center justify-center py-12">{children}</div>
            <p className="relative z-10 text-center text-xs text-slate-600">
                © {new Date().getFullYear()} Team Kasper. All rights reserved.
            </p>
        </main>
    );
}

export function Alert({ message }) {
    return (
        <div
            role="alert"
            className="flex gap-3 rounded-lg border border-red-500/20 bg-red-500/[0.08] px-3.5 py-3 text-[13px] leading-5 text-red-300"
        >
      <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-red-400/70 text-[10px] font-bold">
        !
      </span>
            <span>{message}</span>
        </div>
    );
}