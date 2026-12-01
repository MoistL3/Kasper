// Browser-only helper: shrinks a photo before it is sent to the AI (smaller upload, fewer tokens).
const MAX_SIDE = 1600;
const QUALITY = 0.85;

// Returns a "data:image/jpeg;base64,..." string. Throws if the browser cannot decode the file (e.g. HEIC).
export async function fileToDataUrl(file) {
    const bitmap = await createImageBitmap(file); // respects the EXIF rotation of phone photos
    try {
        const scale = Math.min(1, MAX_SIDE / Math.max(bitmap.width, bitmap.height));
        const width = Math.max(1, Math.round(bitmap.width * scale));
        const height = Math.max(1, Math.round(bitmap.height * scale));

        const canvas = document.createElement('canvas');
        canvas.width = width;
        canvas.height = height;

        const ctx = canvas.getContext('2d');
        ctx.fillStyle = '#ffffff'; // transparent PNGs would turn black as JPEG
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(bitmap, 0, 0, width, height);

        return canvas.toDataURL('image/jpeg', QUALITY);
    } finally {
        bitmap.close?.();
    }
}