import { useMemo, useState } from 'react';
import AppLayout from '../components/AppLayout';
import { Alert, Icon } from '../components/UI';
import { DEFAULT_SYSTEM, GPA_SYSTEMS } from '../config/gpa-scales';
import { useProfile } from '../context/profile-context';
import {
    MAX_CREDITS_PER_COURSE,
    MAX_MARK,
    calculateCumulative,
    calculateSemester,
    formatGpa,
    isValidCredits,
    isValidMark,
    markToGrade,
} from '../utils/gpa';

const MAX_COURSES = 20;
const INITIAL_ROWS = 5;
const DEFAULT_CREDITS = '3';

let nextCourseId = 1;
const createCourse = () => ({ id: nextCourseId++, name: '', credits: DEFAULT_CREDITS, mark: '' });

// Full class strings (not built dynamically) so Tailwind can see them
const INPUT_BASE =
    'h-10 w-full rounded-lg border bg-[#111720] px-3 text-sm text-white outline-none transition placeholder:text-slate-600 focus:ring-4 disabled:opacity-50';
const inputTone = (invalid) =>
    invalid
        ? 'border-red-500/50 focus:border-red-500/70 focus:ring-red-500/10'
        : 'border-white/10 focus:border-violet-500/70 focus:ring-violet-500/10';

const ROW_GRID =
    'grid grid-cols-[1fr_1fr_84px_40px] items-center gap-2 sm:grid-cols-[minmax(0,1fr)_88px_88px_100px_40px]';
const HEADER_GRID = 'sm:grid-cols-[minmax(0,1fr)_88px_88px_100px_40px]';

const formatPointsRange = (band) =>
    band.from === band.to
        ? band.from.toFixed(1)
        : `${band.from.toFixed(1)} – ${band.to.toFixed(1)}`;

export default function GpaCalculator() {
    const { profile, loading: profileLoading, saveAcademicGpa } = useProfile();
    const [gpaDraft, setGpaDraft] = useState(null);
    const [systemOverride, setSystemOverride] = useState(null);
    const [courses, setCourses] = useState(() => Array.from({ length: INITIAL_ROWS }, createCourse));
    const [useCumulativeOverride, setUseCumulativeOverride] = useState(null);
    const [gpaSaveState, setGpaSaveState] = useState({ status: 'idle', message: '' });
    const savedGpa = profile?.academicGpa;
    const systemKey = systemOverride ?? savedGpa?.system ?? DEFAULT_SYSTEM;
    const previousGpa = gpaDraft?.gpa ?? (savedGpa ? String(savedGpa.gpa) : '');
    const previousCredits = gpaDraft?.credits ?? (savedGpa ? String(savedGpa.credits) : '');
    const useCumulative = useCumulativeOverride ?? Boolean(savedGpa);

    const system = GPA_SYSTEMS[systemKey];

    const semester = useMemo(() => calculateSemester(courses, system), [courses, system]);

    const cumulative = useMemo(
        () =>
            useCumulative
                ? calculateCumulative({
                    semester,
                    previousGpa,
                    previousCredits,
                    maxGpa: system.max,
                })
                : null,
        [useCumulative, semester, previousGpa, previousCredits, system.max]
    );

    // Rows where the user typed a mark but the mark or the credit hours are unusable
    const ignoredCount = courses.filter(
        (c) => c.mark !== '' && (!isValidMark(c.mark) || !isValidCredits(c.credits))
    ).length;

    function updateCourse(id, patch) {
        setCourses((prev) => prev.map((c) => (c.id === id ? { ...c, ...patch } : c)));
    }

    function updateGpaDraft(patch) {
        setGpaDraft({
            gpa: previousGpa,
            credits: previousCredits,
            system: systemKey,
            ...patch,
        });
        setGpaSaveState({ status: 'idle', message: '' });
    }

    function addCourse() {
        setCourses((prev) => (prev.length >= MAX_COURSES ? prev : [...prev, createCourse()]));
    }

    function removeCourse(id) {
        setCourses((prev) => (prev.length <= 1 ? prev : prev.filter((c) => c.id !== id)));
    }

    function clearAll() {
        setCourses(Array.from({ length: INITIAL_ROWS }, createCourse));
        setGpaDraft({ gpa: '', credits: '', system: systemKey });
        setUseCumulativeOverride(false);
    }

    function handleSystemChange(key) {
        if (key === systemKey) return;
        // Marks are system-independent, so they stay. A previous GPA from the other system is meaningless.
        setSystemOverride(key);
        setGpaDraft({ gpa: '', credits: previousCredits, system: key });
        setGpaSaveState({ status: 'idle', message: '' });
    }

    async function saveGpa() {
        if (cumulative?.status === 'invalid' || cumulative?.status === 'empty') return;
        setGpaSaveState({ status: 'saving', message: '' });
        try {
            await saveAcademicGpa({
                gpa: Number(previousGpa),
                credits: Number(previousCredits),
                system: systemKey,
            });
            setGpaSaveState({ status: 'saved', message: 'Your GPA was saved to your profile.' });
        } catch (error) {
            setGpaSaveState({
                status: 'error',
                message: error.response?.data?.message || 'Could not save your GPA. Please try again.',
            });
        }
    }

    return (
        <AppLayout>
            <div className="mb-8">
                <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-600">Planner</p>
                <h1 className="mt-2 text-2xl font-semibold tracking-[-0.035em] text-white">
                    GPA calculator
                </h1>
                <p className="mt-2 text-sm text-slate-500">
                    Enter your mark for each course and see the grade and GPA instantly.
                </p>
            </div>

            <div className="grid w-full max-w-none items-start gap-6 lg:grid-cols-[1fr_320px]">
                {/* ---------- Left: inputs ---------- */}
                <div className="min-w-0 space-y-6">
                    <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                        <h2 className="text-sm font-semibold text-white">Grading system</h2>
                        <div
                            role="group"
                            aria-label="GPA system"
                            className="mt-4 inline-flex rounded-xl border border-white/10 bg-[#111720] p-1"
                        >
                            {Object.entries(GPA_SYSTEMS).map(([key, sys]) => (
                                <button
                                    key={key}
                                    type="button"
                                    aria-pressed={key === systemKey}
                                    onClick={() => handleSystemChange(key)}
                                    className={`h-9 rounded-lg px-5 text-xs font-semibold transition ${
                                        key === systemKey
                                            ? 'bg-violet-500 text-white'
                                            : 'text-slate-400 hover:text-white'
                                    }`}
                                >
                                    {sys.label}
                                </button>
                            ))}
                        </div>
                    </section>

                    <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <h2 className="text-sm font-semibold text-white">Courses</h2>
                            <button
                                type="button"
                                onClick={clearAll}
                                className="h-9 rounded-lg border border-white/[0.09] px-3 text-xs font-medium text-slate-400 transition hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300"
                            >
                                Clear all
                            </button>
                        </div>

                        {ignoredCount > 0 && (
                            <div className="mt-4">
                                <Alert
                                    message={`${ignoredCount} course${
                                        ignoredCount === 1 ? ' has' : 's have'
                                    } an invalid mark (0 – ${MAX_MARK}) or invalid credit hours (above 0, up to ${MAX_CREDITS_PER_COURSE}) and ${
                                        ignoredCount === 1 ? 'is' : 'are'
                                    } not counted.`}
                                />
                            </div>
                        )}

                        <div
                            className={`mt-5 hidden gap-2 px-0.5 text-xs font-medium text-slate-500 sm:grid ${HEADER_GRID}`}
                        >
                            <span>Course (optional)</span>
                            <span>Credit hours</span>
                            <span>Mark</span>
                            <span>Grade · GPA</span>
                            <span />
                        </div>

                        <ul className="mt-2 space-y-3 sm:space-y-2">
                            {courses.map((course, index) => {
                                const grade = markToGrade(course.mark, system);
                                const markInvalid = course.mark !== '' && !isValidMark(course.mark);
                                const creditsInvalid =
                                    !isValidCredits(course.credits) &&
                                    (course.credits !== '' || course.mark !== '');

                                return (
                                    <li key={course.id} className={ROW_GRID}>
                                        <input
                                            type="text"
                                            value={course.name}
                                            maxLength={60}
                                            aria-label={`Course ${index + 1} name`}
                                            placeholder={`Course ${index + 1}`}
                                            onChange={(e) => updateCourse(course.id, { name: e.target.value })}
                                            className={`${INPUT_BASE} ${inputTone(false)} col-span-4 sm:col-span-1`}
                                        />

                                        <input
                                            type="number"
                                            inputMode="decimal"
                                            min="0.5"
                                            max={MAX_CREDITS_PER_COURSE}
                                            step="0.5"
                                            value={course.credits}
                                            aria-label={`Course ${index + 1} credit hours`}
                                            aria-invalid={creditsInvalid}
                                            placeholder="Hours"
                                            onChange={(e) => updateCourse(course.id, { credits: e.target.value })}
                                            className={`${INPUT_BASE} ${inputTone(creditsInvalid)}`}
                                        />

                                        <input
                                            type="number"
                                            inputMode="decimal"
                                            min="0"
                                            max={MAX_MARK}
                                            step="0.5"
                                            value={course.mark}
                                            aria-label={`Course ${index + 1} mark`}
                                            aria-invalid={markInvalid}
                                            placeholder={`0–${MAX_MARK}`}
                                            onChange={(e) => updateCourse(course.id, { mark: e.target.value })}
                                            className={`${INPUT_BASE} ${inputTone(markInvalid)}`}
                                        />

                                        <div
                                            aria-live="polite"
                                            className={`flex h-10 items-center justify-center rounded-lg border px-2 text-xs font-semibold ${
                                                grade
                                                    ? 'border-violet-400/20 bg-violet-500/10 text-violet-200'
                                                    : 'border-white/[0.06] text-slate-600'
                                            }`}
                                        >
                                            {grade ? `${grade.letter} · ${grade.points.toFixed(2)}` : '—'}
                                        </div>

                                        <button
                                            type="button"
                                            aria-label={`Remove course ${index + 1}`}
                                            disabled={courses.length <= 1}
                                            onClick={() => removeCourse(course.id)}
                                            className="flex size-10 items-center justify-center rounded-lg border border-white/[0.09] text-slate-500 transition hover:border-red-500/30 hover:bg-red-500/[0.06] hover:text-red-300 disabled:cursor-not-allowed disabled:opacity-40"
                                        >
                                            <Icon name="trash" className="size-4" />
                                        </button>
                                    </li>
                                );
                            })}
                        </ul>

                        <button
                            type="button"
                            onClick={addCourse}
                            disabled={courses.length >= MAX_COURSES}
                            className="mt-4 flex h-10 items-center gap-2 rounded-lg bg-violet-500 px-4 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-60"
                        >
                            <Icon name="plus" className="size-4" />
                            Add course
                        </button>
                        {courses.length >= MAX_COURSES && (
                            <p className="mt-2 text-xs text-slate-500">Maximum {MAX_COURSES} courses.</p>
                        )}
                    </section>

                    <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                        <label className="flex cursor-pointer items-center gap-3">
                            <input
                                type="checkbox"
                                checked={useCumulative}
                                onChange={(e) => setUseCumulativeOverride(e.target.checked)}
                                className="size-4 accent-violet-500"
                            />
                            <span className="text-sm font-semibold text-white">
                                Include my previous GPA (cumulative)
                            </span>
                        </label>

                        {useCumulative && (
                            <div className="mt-5 grid gap-4 sm:grid-cols-2">
                                <div>
                                    <label
                                        htmlFor="previous-gpa"
                                        className="mb-2 block text-[13px] font-medium text-slate-300"
                                    >
                                        Previous GPA
                                    </label>
                                    <input
                                        id="previous-gpa"
                                        type="number"
                                        inputMode="decimal"
                                        min="0"
                                        max={system.max}
                                        step="0.01"
                                        value={previousGpa}
                                        placeholder={`0 – ${system.max}`}
                                        onChange={(e) => updateGpaDraft({ gpa: e.target.value })}
                                        className={`${INPUT_BASE} ${inputTone(cumulative?.status === 'invalid')}`}
                                    />
                                </div>
                                <div>
                                    <label
                                        htmlFor="previous-credits"
                                        className="mb-2 block text-[13px] font-medium text-slate-300"
                                    >
                                        Previous credit hours
                                    </label>
                                    <input
                                        id="previous-credits"
                                        type="number"
                                        inputMode="decimal"
                                        min="0"
                                        step="0.5"
                                        value={previousCredits}
                                        placeholder="e.g. 60"
                                        onChange={(e) => updateGpaDraft({ credits: e.target.value })}
                                        className={`${INPUT_BASE} ${inputTone(cumulative?.status === 'invalid')}`}
                                    />
                                </div>
                            </div>
                        )}

                        {cumulative?.status === 'invalid' && (
                            <div className="mt-4">
                                <Alert message={cumulative.message} />
                            </div>
                        )}

                        <div className="mt-5 flex flex-wrap items-center gap-3">
                            <button
                                type="button"
                                onClick={saveGpa}
                                disabled={profileLoading || gpaSaveState.status === 'saving' || cumulative?.status === 'invalid' || cumulative?.status === 'empty'}
                                className="h-10 rounded-lg bg-violet-500 px-4 text-xs font-semibold text-white transition hover:bg-violet-400 disabled:cursor-not-allowed disabled:opacity-50"
                            >
                                {gpaSaveState.status === 'saving'
                                    ? 'Saving…'
                                    : profile?.academicGpa
                                      ? 'Save GPA changes'
                                      : 'Save GPA'}
                            </button>
                            {gpaSaveState.message && (
                                <p className={`text-xs ${gpaSaveState.status === 'error' ? 'text-red-300' : 'text-emerald-300'}`} role="status">
                                    {gpaSaveState.message}
                                </p>
                            )}
                            {!profile?.academicGpa && !gpaSaveState.message && (
                                <p className="text-xs text-slate-500">Save your GPA and credit hours to reuse them later.</p>
                            )}
                        </div>
                    </section>

                    <details className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                        <summary className="cursor-pointer text-sm font-semibold text-white">
                            Grade scale used ({system.label})
                        </summary>
                        <table className="mt-4 w-full text-left text-sm">
                            <thead>
                            <tr className="border-b border-white/[0.08] text-xs text-slate-500">
                                <th className="py-2 font-medium">Grade</th>
                                <th className="py-2 font-medium">Marks</th>
                                <th className="py-2 font-medium">GPA points</th>
                            </tr>
                            </thead>
                            <tbody>
                            {system.bands.map((band) => (
                                <tr
                                    key={band.letter}
                                    className="border-b border-white/[0.06] last:border-b-0"
                                >
                                    <td className="py-2 font-medium text-white">{band.letter}</td>
                                    <td className="py-2 text-slate-400">
                                        {band.min} – {band.max}
                                    </td>
                                    <td className="py-2 text-slate-300">{formatPointsRange(band)}</td>
                                </tr>
                            ))}
                            </tbody>
                        </table>
                        <p className="mt-4 text-xs text-slate-500">{system.note}</p>
                    </details>
                </div>

                {/* ---------- Right: results ---------- */}
                <aside className="space-y-4 lg:sticky lg:top-24">
                    <section className="rounded-2xl border border-violet-400/20 bg-violet-500/[0.08] p-6">
                        <p className="text-xs font-medium uppercase tracking-[0.14em] text-violet-300">
                            Semester GPA
                        </p>
                        <p className="mt-3 text-5xl font-semibold tracking-[-0.04em] text-white">
                            {formatGpa(semester.gpa)}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">out of {system.max.toFixed(1)}</p>

                        {semester.gpa === null ? (
                            <p className="mt-5 text-sm text-slate-400">
                                Enter a mark for at least one course to see your GPA.
                            </p>
                        ) : (
                            <dl className="mt-5 space-y-2 text-sm">
                                <div className="flex justify-between">
                                    <dt className="text-slate-400">Courses counted</dt>
                                    <dd className="font-medium text-white">{semester.counted}</dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt className="text-slate-400">Credit hours</dt>
                                    <dd className="font-medium text-white">{semester.totalCredits}</dd>
                                </div>
                                <div className="flex justify-between">
                                    <dt className="text-slate-400">Quality points</dt>
                                    <dd className="font-medium text-white">{semester.totalPoints.toFixed(2)}</dd>
                                </div>
                            </dl>
                        )}
                    </section>

                    {useCumulative && (
                        <section className="rounded-2xl border border-white/[0.08] bg-[#11161f]/90 p-6">
                            <p className="text-xs font-medium uppercase tracking-[0.14em] text-slate-500">
                                Cumulative GPA
                            </p>
                            <p className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-white">
                                {cumulative?.status === 'ok' ? formatGpa(cumulative.gpa) : '—'}
                            </p>
                            {cumulative?.status === 'ok' && (
                                <p className="mt-3 text-sm text-slate-400">
                                    over {cumulative.credits} total credit hours
                                </p>
                            )}
                            {cumulative?.status === 'empty' && (
                                <p className="mt-3 text-sm text-slate-500">
                                    Enter your previous GPA and credit hours.
                                </p>
                            )}
                            {cumulative?.status === 'waiting' && (
                                <p className="mt-3 text-sm text-slate-500">
                                    Add this semester&apos;s marks to see the result.
                                </p>
                            )}
                        </section>
                    )}
                </aside>
            </div>
        </AppLayout>
    );
}
