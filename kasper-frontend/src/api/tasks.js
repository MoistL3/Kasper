import api from './axios';

export const getMyTasks = async (page = 1, limit = 20) => {
    const res = await api.get('/tasks', { params: { page, limit } });
    return res.data.data;
};

export const createTask = async ({ title, deadline, priority }) => {
    const res = await api.post('/tasks', { title, deadline, priority });
    return res.data.data.task;
};

export const updateTask = async (id, payload) => {
    const res = await api.patch(`/tasks/${id}`, payload);
    return res.data.data.task;
};

export const deleteTask = async (id) => {
    await api.delete(`/tasks/${id}`);
};