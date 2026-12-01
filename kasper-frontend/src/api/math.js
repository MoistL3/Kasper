import api from './axios';

// Keep these in sync with the backend (math-service.js). Sending less also saves free-plan tokens.
const MAX_HISTORY = 6;
const MAX_ASSISTANT_CHARS = 2500;

// messages: [{ role: 'user' | 'assistant', content, images?: [dataUrl] }]. Returns { reply, truncated }
export const askMath = async (messages) => {
    const history = messages.slice(-MAX_HISTORY);
    const lastIndex = history.length - 1;

    const payload = history.map(({ role, content, images }, index) => {
        const hasImages = role === 'user' && Array.isArray(images) && images.length > 0;

        // Only the latest question carries its pictures: re-sending old ones would waste tokens
        if (hasImages && index === lastIndex) return { role, content, images };

        return {
            role,
            content:
                role === 'assistant'
                    ? content.slice(0, MAX_ASSISTANT_CHARS)
                    : content || (hasImages ? '[An image was attached here]' : ''),
        };
    });

    // The backend may try two providers in a row (35s each), so wait longer than the axios default
    const res = await api.post('/math/chat', { messages: payload }, { timeout: 80 * 1000 });
    return res.data.data;
};