import api from './axios';

const dataOf = (response) => response.data.data;

export const getAdminStats = async () => dataOf(await api.get('/admin/stats')).stats;

export const getAdminUsers = async ({ search = '', page = 1, limit = 20 } = {}) =>
    dataOf(await api.get('/admin/users', { params: { search, page, limit } }));

export const getAdminUserDetail = async (userId) =>
    dataOf(await api.get(`/admin/users/${userId}`));

export const setAdminUserStatus = async (userId, isActive) =>
    dataOf(await api.patch(`/admin/users/${userId}/status`, { isActive })).user;

export const getAdminUserFolders = async (userId) =>
    dataOf(await api.get(`/admin/users/${userId}/folders`)).folders;

export const getAdminUserFiles = async (userId, folderId) =>
    dataOf(await api.get(`/admin/users/${userId}/folders/${folderId}/files`));

export const getAdminUserTasks = async (userId) =>
    dataOf(await api.get(`/admin/users/${userId}/tasks`)).tasks;

export const getAdminUserSchedule = async (userId) =>
    dataOf(await api.get(`/admin/users/${userId}/schedule`)).schedule;

export const getAdminUserReviews = async (userId) =>
    dataOf(await api.get(`/admin/users/${userId}/reviews`)).reviews;

export const getAdminAuditLog = async () =>
    dataOf(await api.get('/admin/audit-log')).entries;