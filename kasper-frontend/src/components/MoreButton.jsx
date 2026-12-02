// The "⋮" button at the end of a row. onOpen receives the point where the menu should appear.
export default function MoreButton({ label, disabled = false, onOpen }) {
    return (
        <button
            type="button"
            aria-label={label}
            aria-haspopup="menu"
            disabled={disabled}
            onClick={(event) => {
                const rect = event.currentTarget.getBoundingClientRect();
                onOpen({ x: rect.right, y: rect.bottom + 4, align: 'right' });
            }}
            className="flex size-9 shrink-0 items-center justify-center rounded-lg text-slate-500 transition hover:bg-white/[0.06] hover:text-white disabled:cursor-not-allowed disabled:opacity-50"
        >
            <svg aria-hidden="true" className="size-5" viewBox="0 0 24 24" fill="currentColor">
                <circle cx="12" cy="5" r="1.7" />
                <circle cx="12" cy="12" r="1.7" />
                <circle cx="12" cy="19" r="1.7" />
            </svg>
        </button>
    );
}