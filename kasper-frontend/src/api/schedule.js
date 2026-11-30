import api from './axios';

export const getMySchedule = async () => {
    const res = await api.get('/schedule/me');
    return res.data.data.schedule;
};

export const updateMyNotes = async (notes) => {
    const res = await api.patch('/schedule/me', { notes });
    return res.data.data.schedule;
};

export const uploadScheduleImage = async (file) => {
    const form = new FormData();
    form.append('image', file); // must match schedule_upload = upload.single('image')
    const res = await api.put('/schedule/me/image', form);
    return res.data.data.schedule;
};

export const removeScheduleImage = async () => {
    const res = await api.delete('/schedule/me/image');
    return res.data.data.schedule;
};