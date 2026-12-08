import { createContext, useContext, useEffect, useState } from 'react';
import api, { AUTH_UNAUTHORIZED_EVENT } from '../api/axios';

const AuthContext = createContext(null);

const removeStoredToken = () => {
    try {
        localStorage.removeItem('kasper_token');
    } catch {
        // Keep the in-memory session consistent even if browser storage is unavailable.
    }
};

const storeToken = (token) => {
    try {
        localStorage.setItem('kasper_token', token);
    } catch {
        throw new Error('Your browser is blocking local storage. Enable it to keep your session signed in.');
    }
};

export function AuthProvider({ children }) {
    const [user, setUser] = useState(null);
    const [loading, setLoading] = useState(true);

    useEffect(() => {
        let cancelled = false;

        const clearSession = () => {
            removeStoredToken();
            if (!cancelled) {
                setUser(null);
                setLoading(false);
            }
        };

        window.addEventListener(AUTH_UNAUTHORIZED_EVENT, clearSession);

        const verifySession = async () => {
            let token = null;
            try {
                token = localStorage.getItem('kasper_token');
            } catch {
                // Treat inaccessible storage as a signed-out state.
            }

            if (!token) {
                if (!cancelled) setLoading(false);
                return;
            }

            try {
                const res = await api.get('/auth/me');
                if (!cancelled) setUser(res.data.data.user);
            } catch {
                removeStoredToken();
                if (!cancelled) setUser(null);
            } finally {
                if (!cancelled) setLoading(false);
            }
        };

        verifySession();
        return () => {
            cancelled = true;
            window.removeEventListener(AUTH_UNAUTHORIZED_EVENT, clearSession);
        };
    }, []);

    const login = async (email, password, accountType) => {
        const res = await api.post('/auth/login', { email, password });
        const { user: loggedUser, token } = res.data.data;
        if ((accountType === 'admin') !== (loggedUser.role === 'admin')) {
            throw new Error(
                accountType === 'admin'
                    ? 'This account does not have admin access.'
                    : 'This is an admin account. Please use the admin sign-in option.'
            );
        }
        storeToken(token);
        setUser(loggedUser);
        return loggedUser;
    };

    // Registration does not create a session; the user signs in after email verification.
    const register = async ({ name, email, password, college, department, accountType }) => {
        const res = await api.post('/auth/register', {
            name,
            email,
            password,
            college,
            department,
            accountType,
        });
        return res.data.data.email;
    };

    const verifyEmail = async (email, code) => {
        const res = await api.post('/auth/verify-email', { email, code });
        const { user: verifiedUser, token } = res.data.data;
        storeToken(token);
        setUser(verifiedUser);
        return verifiedUser;
    };

    const resendCode = async (email) => {
        await api.post('/auth/resend-code', { email });
    };

    const logout = () => {
        removeStoredToken();
        setUser(null);
    };

    const changePassword = async (currentPassword, newPassword) => {
        const res = await api.patch('/auth/password', { currentPassword, newPassword });
        return res.data.data.message;
    };

    const deleteAccount = async (password) => {
        const res = await api.delete('/auth/account', { data: { password } });
        removeStoredToken();
        setUser(null);
        return res.data.data.message;
    };

    return (
        <AuthContext.Provider
            value={{
                user,
                loading,
                login,
                register,
                verifyEmail,
                resendCode,
                logout,
                changePassword,
                deleteAccount,
            }}
        >
            {children}
        </AuthContext.Provider>
    );
}

export function useAuth() {
    const context = useContext(AuthContext);
    if (!context) {
        throw new Error('useAuth must be used inside an AuthProvider');
    }
    return context;
}