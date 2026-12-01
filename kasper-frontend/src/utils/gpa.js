// Pure functions only (no React), so they are easy to test and reuse.

export const MAX_MARK = 100;
export const MAX_CREDITS_PER_COURSE = 10;
export const MAX_PREVIOUS_CREDITS = 400;

export const toNumber = (value) => {
    if (typeof value === 'number') return value;
    if (typeof value !== 'string' || value.trim() === '') return NaN;
    return Number(value);
};

export const isValidCredits = (value) => {
    const n = toNumber(value);
    return Number.isFinite(n) && n > 0 && n <= MAX_CREDITS_PER_COURSE;
};

export const isValidMark = (value) => {
    const n = toNumber(value);
    return Number.isFinite(n) && n >= 0 && n <= MAX_MARK;
};

// Removes floating point noise (e.g. 3.5 + 14 * 0.1 = 4.8999999 -> 4.9)
const clean = (n) => Math.round(n * 1e6) / 1e6;

export const formatGpa = (value) => (Number.isFinite(value) ? value.toFixed(2) : '—');

// mark (0-100) -> { letter, points } for the given system, or null if the mark is empty/invalid
export function markToGrade(mark, system) {
    if (!isValidMark(mark)) return null;
    const n = toNumber(mark);

    const band = system.bands.find((b) => n >= b.min);
    if (!band) return null;

    const base = band.base ?? band.min;
    const raw = band.from + (n - base) * (band.step ?? 0);
    const points = clean(Math.min(band.to, Math.max(band.from, raw)));

    return { letter: band.letter, points };
}

// Courses without a valid mark, or with invalid credit hours, are ignored.
export function calculateSemester(courses, system) {
    let totalPoints = 0;
    let totalCredits = 0;
    let counted = 0;

    for (const course of courses) {
        const grade = markToGrade(course.mark, system);
        if (!grade || !isValidCredits(course.credits)) continue;

        const credits = toNumber(course.credits);
        totalPoints += grade.points * credits;
        totalCredits += credits;
        counted += 1;
    }

    totalPoints = clean(totalPoints);
    totalCredits = clean(totalCredits);

    return {
        totalPoints,
        totalCredits,
        counted,
        gpa: totalCredits > 0 ? totalPoints / totalCredits : null,
    };
}

// status: 'empty' | 'invalid' | 'waiting' | 'ok'
export function calculateCumulative({ semester, previousGpa, previousCredits, maxGpa }) {
    if (previousGpa === '' && previousCredits === '') return { status: 'empty' };

    if (previousGpa === '' || previousCredits === '') {
        return { status: 'invalid', message: 'Enter both your previous GPA and previous credit hours.' };
    }

    const prevGpa = toNumber(previousGpa);
    const prevCredits = toNumber(previousCredits);

    if (!Number.isFinite(prevGpa) || prevGpa < 0 || prevGpa > maxGpa) {
        return { status: 'invalid', message: `Previous GPA must be between 0 and ${maxGpa}.` };
    }
    if (!Number.isFinite(prevCredits) || prevCredits < 0 || prevCredits > MAX_PREVIOUS_CREDITS) {
        return {
            status: 'invalid',
            message: `Previous credit hours must be between 0 and ${MAX_PREVIOUS_CREDITS}.`,
        };
    }
    if (semester.totalCredits === 0) return { status: 'waiting' };

    const credits = prevCredits + semester.totalCredits;
    const points = clean(prevGpa * prevCredits + semester.totalPoints);

    return { status: 'ok', gpa: points / credits, credits };
}