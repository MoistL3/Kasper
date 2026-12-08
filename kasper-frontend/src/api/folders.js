import api from './axios';

export const getFolders = async (page = 1, limit = 20) => {
    const res = await api.get('/folders', { params: { page, limit } });
    return res.data.data;
};

export const createFolder = async (name) => {
    const res = await api.post('/folders', { name });
    return res.data.data.folder;
};

export const renameFolder = async (id, name) => {
    const res = await api.patch(`/folders/${id}`, { name });
    return res.data.data.folder;
};

export const deleteFolder = async (id) => {
    await api.delete(`/folders/${id}`);
};

// Returns { folder, files }
export const getFolderFiles = async (id, page = 1, limit = 20) => {
    const res = await api.get(`/folders/${id}/files`, { params: { page, limit } });
    return res.data.data;
};

const uploadToS3 = (url, file, contentType, onProgress) =>
    new Promise((resolve, reject) => {
        const xhr = new XMLHttpRequest();
        xhr.open('PUT', url);
        xhr.setRequestHeader('Content-Type', contentType);
        xhr.upload.onprogress = (event) => {
            if (event.lengthComputable) {
                onProgress?.(Math.round((event.loaded / event.total) * 100));
            }
        };
        xhr.onload = () => {
            if (xhr.status >= 200 && xhr.status < 300) {
                resolve();
            } else {
                reject(new Error(`Storage upload failed (${xhr.status})`));
            }
        };
        xhr.onerror = () => reject(new Error('Could not connect to file storage'));
        xhr.onabort = () => reject(new Error('Upload was cancelled'));
        xhr.send(file);
    });

export const uploadFile = async (id, file, onProgress) => {
    const metadata = {
        fileName: file.name,
        fileType: file.type,
        fileSize: file.size,
        folderId: id,
    };
    const presignRes = await api.post('/folders/files/presign', metadata);
    const { uploadUrl, s3Key, contentType } = presignRes.data.data;

    await uploadToS3(uploadUrl, file, contentType, onProgress);

    const confirmRes = await api.post('/folders/files/confirm', {
        ...metadata,
        s3Key,
    });
    return confirmRes.data.data;
};

export const deleteFile = async (id, fileId) => {
    await api.delete(`/folders/${id}/files/${fileId}`);
};