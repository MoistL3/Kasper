import { useEffect, useRef, useState } from 'react';
import { Icon } from './UI';

// Drive-style "New" button with a dropdown. items: [{ label, icon, onClick, disabled? }]
export default function NewMenu({ items }) {
    const [open, setOpen] = useState(false);
    const rootRef = useRef(null);

    useEffect(() => {
        if (!open) return undefined;

        const onDown = (event) => {
            if (!rootRef.current?.contains(event.target)) setOpen(false);
        };
        const onKey = (event) => {
            if (event.key === 'Escape') setOpen(false);
        };

        document.addEventListener('mousedown', onDown);
        document.addEventListener('keydown', onKey);
        return () => {
            document.removeEventListener('mousedown', onDown);
            document.removeEventListener('keydown', onKey);
        };
    }, [open]);

    return (
        <div ref={rootRef} className="relative">
            <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={open}
                onClick={() => setOpen((value) => !value)}
                className="flex h-12 w-full items-center gap-3 rounded-2xl bg-violet-500 px-5 text-sm font-semibold text-white shadow-lg shadow-violet-950/30 transition hover:bg-violet-400 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-violet-400"
            >
                <Icon name="plus" className="size-5" />
                New
            </button>

            {open && (
                <div
                    role="menu"
                    className="absolute left-0 top-full z-30 mt-2 w-60 rounded-xl border border-white/10 bg-[#161c27] py-2 shadow-2xl shadow-black/40"
                >
                    {items.map((item) => (
                        <button
                            key={item.label}
                            type="button"
                            role="menuitem"
                            disabled={item.disabled}
                            onClick={() => {
                                setOpen(false);
                                item.onClick();
                            }}
                            className="flex h-10 w-full items-center gap-3 px-4 text-left text-sm text-slate-200 transition hover:bg-white/[0.06] disabled:cursor-not-allowed disabled:opacity-40"
                        >
                            <Icon name={item.icon} className="size-[18px] shrink-0 text-slate-400" />
                            {item.label}
                        </button>
                    ))}
                </div>
            )}
        </div>
    );
}