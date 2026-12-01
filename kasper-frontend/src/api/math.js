import api from './axios';

// Keep these in sync with the backend (math-service.js). Sending less also saves free-plan tokens.
const MAX_HISTORY = 6;
const MAX_ASSISTANT_CHARS = 2500;

// messages: [{ role: 'user' | 'assistant', content }]. Returns { reply, truncated }
export const askMath = async (messages) => {
    const history = messages.slice(-MAX_HISTORY).map(({ role, content }) => ({
        role,
        content: role === 'assistant' ? content.slice(0, MAX_ASSISTANT_CHARS) : content,
    }));

    // The backend may try two providers in a row (35s each), so wait longer than the axios default
    const res = await api.post('/math/chat', { messages: history }, { timeout: 80 * 1000 });
    return res.data.data;
};