import AppLayout from '../components/AppLayout';
import { Icon } from '../components/UI';

export default function ComingSoon({ title, icon, description }) {
    return (
        <AppLayout>
            <div className="mb-8">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">Planner</p>
                <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">{title}</h1>
            </div>

            <section className="flex w-full max-w-none flex-col items-center rounded-2xl border border-dashed border-white/10 px-6 py-16 text-center">
                <div className="flex size-12 items-center justify-center rounded-xl border border-violet-400/20 bg-violet-500/10 text-violet-300">
                    <Icon name={icon} className="size-6" />
                </div>
                <h2 className="mt-5 text-sm font-semibold text-white">Coming soon</h2>
                <p className="mt-1 max-w-sm text-sm text-slate-500">{description}</p>
            </section>
        </AppLayout>
    );
}