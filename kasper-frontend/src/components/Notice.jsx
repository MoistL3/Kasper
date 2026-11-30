import { Alert } from './UI';

export default function Notice({ type, message }) {
    if (type === 'error') return <Alert message={message} />;
    return (
        <div
            role="status"
            className="flex gap-3 rounded-lg border border-emerald-500/20 bg-emerald-500/[0.08] px-3.5 py-3 text-[13px] leading-5 text-emerald-300"
        >
            <span className="mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border border-emerald-400/70 text-[10px] font-bold">
                ✓
            </span>
            <span>{message}</span>
        </div>
    );
}