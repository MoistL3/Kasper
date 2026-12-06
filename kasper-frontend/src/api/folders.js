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

export const uploadFile = async (id, file) => {
    const form = new FormData();
    form.append('file', file); // must match folder_file_upload = upload.single('file')
    const res = await api.post(`/folders/${id}/files`, form);
    return res.data.data.file;
};

export const deleteFile = async (id, fileId) => {
    await api.delete(`/folders/${id}/files/${fileId}`);
};