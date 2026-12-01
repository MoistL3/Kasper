//Grade bands for each GPA system. Edit the numbers here to match your faculty's bylaws.
//
// How a mark (0-100) becomes GPA points:
//   1) the band is the first one (top to bottom) whose `min` is <= the mark
//   2) points = from + (mark - base) * step, clamped between `from` and `to`
//      - `base` defaults to `min`
//      - step = 0  -> fixed points for the whole band (4.0 system)
//      - step = 0.1 -> each mark point adds 0.1 GPA (5.0 system)
// `max` is display-only.

export const GPA_SYSTEMS = {
    4: {
        label: '4.0 system',
        max: 4,
        note: 'Common default table. Grading scales differ between universities, so check your faculty bylaws.',
        bands: [
            { letter: 'A+', min: 97, max: 100, from: 4.0, to: 4.0, step: 0 },
            { letter: 'A', min: 93, max: 96, from: 4.0, to: 4.0, step: 0 },
            { letter: 'A-', min: 89, max: 92, from: 3.7, to: 3.7, step: 0 },
            { letter: 'B+', min: 84, max: 88, from: 3.3, to: 3.3, step: 0 },
            { letter: 'B', min: 80, max: 83, from: 3.0, to: 3.0, step: 0 },
            { letter: 'B-', min: 76, max: 79, from: 2.7, to: 2.7, step: 0 },
            { letter: 'C+', min: 73, max: 75, from: 2.3, to: 2.3, step: 0 },
            { letter: 'C', min: 70, max: 72, from: 2.0, to: 2.0, step: 0 },
            { letter: 'C-', min: 67, max: 69, from: 1.7, to: 1.7, step: 0 },
            { letter: 'D+', min: 64, max: 66, from: 1.3, to: 1.3, step: 0 },
            { letter: 'D', min: 60, max: 63, from: 1.0, to: 1.0, step: 0 },
            { letter: 'F', min: 0, max: 59, from: 0.0, to: 0.0, step: 0 },
        ],
    },
    5: {
        label: '5.0 system',
        max: 5,
        note: 'Inside each grade, every mark point adds 0.1 GPA. In F, marks below 50 give 0.',
        bands: [
            { letter: 'A', min: 85, max: 100, from: 3.5, to: 5.0, step: 0.1 },
            { letter: 'B', min: 75, max: 84, from: 2.5, to: 3.4, step: 0.1 },
            { letter: 'C', min: 65, max: 74, from: 1.5, to: 2.4, step: 0.1 },
            { letter: 'D', min: 60, max: 64, from: 1.0, to: 1.4, step: 0.1 },
            // base: 50 -> a mark of 50 gives 0.0, 59 gives 0.9, anything below 50 stays at 0
            { letter: 'F', min: 0, max: 59, base: 50, from: 0.0, to: 0.9, step: 0.1 },
        ],
    },
};

export const DEFAULT_SYSTEM = '5';