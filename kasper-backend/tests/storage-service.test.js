const mockSend = jest.fn();
const mockGetSignedUrl = jest.fn();

jest.mock('@aws-sdk/client-s3', () => {
    class MockCommand {
        constructor(input) {
            this.input = input;
        }
    }

    return {
        S3Client: jest.fn().mockImplementation(() => ({ send: mockSend })),
        PutObjectCommand: class PutObjectCommand extends MockCommand {},
        HeadObjectCommand: class HeadObjectCommand extends MockCommand {},
        DeleteObjectCommand: class DeleteObjectCommand extends MockCommand {},
        GetObjectCommand: class GetObjectCommand extends MockCommand {},
    };
});

jest.mock('@aws-sdk/s3-request-presigner', () => ({
    getSignedUrl: mockGetSignedUrl,
}));

const {
    PutObjectCommand,
    HeadObjectCommand,
    GetObjectCommand,
    DeleteObjectCommand,
} = require('@aws-sdk/client-s3');
const storage = require('../src/services/storage-service');

describe('S3 folder-file operations', () => {
    beforeEach(() => {
        jest.clearAllMocks();
    });

    it('presigns a bounded PutObjectCommand with the declared type and length', async () => {
        mockGetSignedUrl.mockResolvedValue('https://s3.test/upload');

        const url = await storage.get_folder_file_upload_url(
            'folders/user/folder/file.pdf',
            'application/pdf',
            1024
        );

        expect(url).toBe('https://s3.test/upload');
        const [client, command, options] = mockGetSignedUrl.mock.calls[0];
        expect(client.send).toBe(mockSend);
        expect(command).toBeInstanceOf(PutObjectCommand);
        expect(command.input).toMatchObject({
            Bucket: 'kasper-avatars',
            Key: 'folders/user/folder/file.pdf',
            ContentType: 'application/pdf',
            ContentLength: 1024,
        });
        expect(options).toEqual({ expiresIn: 300 });
    });

    it('heads the S3 object to verify stored metadata during confirmation', async () => {
        const metadata = { ContentLength: 1024, ContentType: 'application/pdf' };
        mockSend.mockResolvedValue(metadata);

        await expect(storage.head_object('folders/user/folder/file.pdf')).resolves.toBe(metadata);

        const command = mockSend.mock.calls[0][0];
        expect(command).toBeInstanceOf(HeadObjectCommand);
        expect(command.input).toEqual({
            Bucket: 'kasper-avatars',
            Key: 'folders/user/folder/file.pdf',
        });
    });

    it('signs file GET URLs for seven days with the original download filename', async () => {
        mockGetSignedUrl.mockResolvedValue('https://s3.test/file');

        const url = await storage.get_file_url(
            'folders/user/folder/old-key.pdf',
            'Lecture notes (final).pdf',
            'application/pdf'
        );

        expect(url).toBe('https://s3.test/file');
        const [client, command, options] = mockGetSignedUrl.mock.calls[0];
        expect(client.send).toBe(mockSend);
        expect(command).toBeInstanceOf(GetObjectCommand);
        expect(command.input).toMatchObject({
            Bucket: 'kasper-avatars',
            Key: 'folders/user/folder/old-key.pdf',
            ResponseContentType: 'application/pdf',
            ResponseContentDisposition: expect.stringContaining(
                "filename*=UTF-8''Lecture%20notes%20%28final%29.pdf"
            ),
        });
        expect(options).toEqual({ expiresIn: 604800 });
    });

    it('deletes legacy folder-prefixed object keys unchanged', async () => {
        mockSend.mockResolvedValue({});

        await storage.delete_object('folders/user/folder/old-key.pdf');

        const command = mockSend.mock.calls[0][0];
        expect(command).toBeInstanceOf(DeleteObjectCommand);
        expect(command.input).toEqual({
            Bucket: 'kasper-avatars',
            Key: 'folders/user/folder/old-key.pdf',
        });
    });
});
