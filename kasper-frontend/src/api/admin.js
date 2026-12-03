import api from './axios';

const get = async (url, params) => (await api.get(url, { params })).data.data;

export const getStats = async () => (await get('/admin/stats')).stats;

export const listUsers = ({ search, page }) =>
    get('/admin/users', { search: search || undefined, page, limit: 20 });

export const getUser = (id) => get(`/admin/users/${id}`);
export const getUserFolders = async (id) => (await get(`/admin/users/${id}/folders`)).folders;
export const getUserFiles = (id, folderId) => get(`/admin/users/${id}/folders/${folderId}/files`);
export const getUserTasks = async (id) => (await get(`/admin/users/${id}/tasks`)).tasks;
export const getUserSchedule = async (id) => (await get(`/admin/users/${id}/schedule`)).schedule;
export const getUserReviews = async (id) => (await get(`/admin/users/${id}/reviews`)).reviews;

export const setUserActive = async (id, isActive) =>
    (await api.patch(`/admin/users/${id}/status`, { isActive })).data.data.user;