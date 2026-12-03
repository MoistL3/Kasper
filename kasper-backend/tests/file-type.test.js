
const { detect_image_type } = require('../src/utils/image-type');
const { detect_study_file } = require('../src/utils/file-type');

const PNG = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0]);
const JPEG = Buffer.from([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x10, 0x4a, 0x46, 0x49, 0x46, 0x00, 0x01]);
const WEBP = Buffer.from('RIFF0000WEBPxxxx', 'ascii');
const PDF = Buffer.from('%PDF-1.7\n');
const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04, 0, 0, 0, 0]);
const OLE = Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1, 0, 0, 0, 0]);

describe('detect_image_type', () => {
    it.each([
        ['JPEG', JPEG, 'image/jpeg'],
        ['PNG', PNG, 'image/png'],
        ['WebP', WEBP, 'image/webp'],
    ])('recognises %s from its signature', (_label, buffer, expected) => {
        expect(detect_image_type(buffer)).toBe(expected);
    });

    it.each([
        ['text', Buffer.from('this is not an image at all')],
        ['a buffer shorter than 12 bytes', Buffer.from([0xff, 0xd8, 0xff])],
        ['a RIFF container that is not WebP (WAV)', Buffer.from('RIFF0000WAVEfmt ', 'ascii')],
        ['a GIF', Buffer.from('GIF89a000000000000')],
        ['a PNG with a broken signature', Buffer.from([0x89, 0x50, 0x4e, 0x47, 0, 0, 0, 0, 0, 0, 0, 0])],
    ])('returns null for %s', (_label, buffer) => {
        expect(detect_image_type(buffer)).toBeNull();
    });

    it.each([['a string', 'hello'], ['null', null], ['undefined', undefined], ['an array', [1, 2, 3]]])(
        'returns null for %s (not a Buffer)',
        (_label, value) => {
            expect(detect_image_type(value)).toBeNull();
        }
    );
});

describe('detect_study_file', () => {
    it('recognises a PDF by its bytes and ignores a misleading file name', () => {
        expect(detect_study_file(PDF, 'lecture.pdf')).toEqual({ mimetype: 'application/pdf', ext: 'pdf' });
        expect(detect_study_file(PDF, 'renamed.exe')).toEqual({ mimetype: 'application/pdf', ext: 'pdf' });
    });

    it('takes the image type from the bytes, not from the extension', () => {
        expect(detect_study_file(PNG, 'photo.jpg')).toEqual({ mimetype: 'image/png', ext: 'png' });
        expect(detect_study_file(JPEG, 'x.png')).toEqual({ mimetype: 'image/jpeg', ext: 'jpg' });
        expect(detect_study_file(WEBP, 'x.bin')).toEqual({ mimetype: 'image/webp', ext: 'webp' });
    });

    describe('Office Open XML (ZIP containers)', () => {
        it.each([
            ['docx', /wordprocessingml/],
            ['pptx', /presentationml/],
            ['xlsx', /spreadsheetml/],
        ])('uses the extension to tell %s apart', (ext, pattern) => {
            const result = detect_study_file(ZIP, `file.${ext}`);
            expect(result.ext).toBe(ext);
            expect(result.mimetype).toMatch(pattern);
        });

        it('is case-insensitive about the extension', () => {
            expect(detect_study_file(ZIP, 'REPORT.DOCX').ext).toBe('docx');
        });

        it.each(['archive.zip', 'archive.rar', 'noextension', 'weird.', 'a.docx.zip'])(
            'rejects a ZIP named "%s"',
            (name) => {
                expect(detect_study_file(ZIP, name)).toBeNull();
            }
        );

        it.each(['a.constructor', 'a.__proto__', 'a.toString', 'a.hasOwnProperty'])(
            'does not crash or match prototype keys for "%s"',
            (name) => {
                expect(detect_study_file(ZIP, name)).toBeNull();
            }
        );
    });

    describe('legacy Office (OLE2 containers)', () => {
        it.each([
            ['doc', 'application/msword'],
            ['ppt', 'application/vnd.ms-powerpoint'],
            ['xls', 'application/vnd.ms-excel'],
        ])('accepts .%s', (ext, mimetype) => {
            expect(detect_study_file(OLE, `old.${ext}`)).toEqual({ mimetype, ext });
        });

        it('rejects an OLE file with an unrelated extension', () => {
            expect(detect_study_file(OLE, 'old.docx')).toBeNull();
            expect(detect_study_file(OLE, 'old.exe')).toBeNull();
        });
    });

    describe('plain text', () => {
        it.each(['notes.txt', 'README.md', 'NOTES.TXT'])('accepts "%s"', (name) => {
            const result = detect_study_file(Buffer.from('hello world'), name);
            expect(result.mimetype).toMatch(/^text\/plain/);
        });

        it('accepts UTF-8 (Arabic) text', () => {
            expect(detect_study_file(Buffer.from('مرحبا بالعالم'), 'notes.txt')).not.toBeNull();
        });

        it('rejects binary content (NUL bytes) even with a .txt name', () => {
            expect(detect_study_file(Buffer.from([0x68, 0x69, 0x00, 0x21]), 'notes.txt')).toBeNull();
        });

        it.each(['script.js', 'page.html', 'data.json', 'noextension'])('rejects text named "%s"', (name) => {
            expect(detect_study_file(Buffer.from('hello world'), name)).toBeNull();
        });
    });

    it('rejects an executable pretending to be a document', () => {
        const exe = Buffer.from('MZ\x90\x00\x03\x00\x00\x00 fake executable');
        expect(detect_study_file(exe, 'report.pdf')).toBeNull();
        expect(detect_study_file(exe, 'report.docx')).toBeNull();
    });

    it.each([
        ['an empty buffer', Buffer.alloc(0)],
        ['a string', 'hello'],
        ['null', null],
        ['undefined', undefined],
    ])('returns null for %s', (_label, value) => {
        expect(detect_study_file(value, 'notes.txt')).toBeNull();
    });

    it('works without a file name', () => {
        expect(detect_study_file(PDF)).toEqual({ mimetype: 'application/pdf', ext: 'pdf' });
        expect(detect_study_file(Buffer.from('hello'))).toBeNull();
    });
});