const { S3Client } = require('@aws-sdk/client-s3');

const customEndpoint = process.env.S3_ENDPOINT || process.env.AWS_S3_ENDPOINT || undefined;
const region = process.env.AWS_REGION || process.env.S3_REGION || 'us-east-1';
const accessKeyId = process.env.AWS_ACCESS_KEY_ID;
const secretAccessKey = process.env.AWS_SECRET_ACCESS_KEY;

const s3Options = { region };
if (customEndpoint) {
    s3Options.endpoint = customEndpoint;
    s3Options.forcePathStyle = true;
}
if (accessKeyId && secretAccessKey) {
    s3Options.credentials = { accessKeyId, secretAccessKey };
}

const s3 = new S3Client(s3Options);

const getBucket = () =>
    process.env.AWS_S3_BUCKET ||
    process.env.S3_BUCKET ||
    'kasper-avatars';

module.exports = { s3, getBucket };