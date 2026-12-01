import api from './axios';

// Get the latest recent activities
export const getRecentActivities = async () => {
    const res = await api.get('/recent');
    return res.data.data.activities;
};

// Record a new activity
export const recordRecentActivity = async (payload) => {
    const res = await api.post('/recent', payload);
    return res.data.data.activity;
};