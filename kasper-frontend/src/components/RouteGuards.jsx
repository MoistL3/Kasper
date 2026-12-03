import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute({ children }) {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#0c1017] text-slate-400">
                <div className="size-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
            </div>
        );
    }

    if (!user) {
        return <Navigate to="/login" replace />;
    }

    return children;
}

export function PublicRoute({ children }) {
    const { user, loading } = useAuth();

    if (loading) {
        return (
            <div className="flex min-h-screen items-center justify-center bg-[#0c1017] text-slate-400">
                <div className="size-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent" />
            </div>
        );
    }

   if (user) {
    return <Navigate to="/" replace />;
}

    return children;
}

export function AdminRoute({ children }) {
    const { user } = useAuth();
    // ProtectedRoute handles "loading" and "not signed in" first
    return (
        <ProtectedRoute>
            {user?.role === 'admin' ? children : <Navigate to="/" replace />}
        </ProtectedRoute>
    );
}