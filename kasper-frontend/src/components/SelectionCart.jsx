export default function SelectionCart({ items, onRemove, onClear }) {
    return (
        <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
            <div className="flex items-center justify-between gap-2">
                <div>
                    <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
                        Selection cart
                    </p>
                    <h2 className="mt-1 text-sm font-semibold text-white">
                        Selected items ({items.length})
                    </h2>
                </div>

                {items.length > 0 && (
                    <button
                        type="button"
                        onClick={onClear}
                        className="rounded-lg border border-white/[0.09] px-2.5 py-1.5 text-xs font-medium text-slate-400 transition hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300"
                    >
                        Clear all
                    </button>
                )}
            </div>

            {items.length === 0 ? (
                <p className="mt-4 text-xs text-slate-500">
                    No items selected yet. Click <span className="text-slate-300">+ Add</span> on any item below to review your selection.
                </p>
            ) : (
                <ul className="mt-4 space-y-2">
                    {items.map((item) => (
                        <li
                            key={item.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-white/[0.06] bg-[#111720] px-3 py-2 text-xs"
                        >
                            <div className="min-w-0">
                                <p className="truncate font-medium text-white">{item.title}</p>
                                {item.category && (
                                    <p className="truncate text-[11px] text-slate-500">{item.category}</p>
                                )}
                            </div>
                            <button
                                type="button"
                                onClick={() => onRemove(item.id)}
                                aria-label={`Remove ${item.title}`}
                                className="shrink-0 rounded-md border border-white/[0.08] px-2.5 py-1 text-[11px] font-medium text-slate-400 transition hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300"
                            >
                                Remove
                            </button>
                        </li>
                    ))}
                </ul>
            )}
        </section>
    );
}