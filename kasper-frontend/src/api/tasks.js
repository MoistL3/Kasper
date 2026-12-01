import api from './axios';

export const getMyTasks = async () => {
    const res = await api.get('/tasks');
    return res.data.data.tasks;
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