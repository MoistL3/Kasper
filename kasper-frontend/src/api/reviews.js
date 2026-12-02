import api from './axios';

// Submit a new review
export const createReview = async (payload) => {
    const res = await api.post('/reviews', payload);
    return res.data.data.review;
};

// Get the current user's reviews
export const getMyReviews = async () => {
    const res = await api.get('/reviews');
    return res.data.data.reviews;
};