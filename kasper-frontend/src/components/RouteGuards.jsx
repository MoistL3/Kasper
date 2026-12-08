import { Navigate } from 'react-router-dom';
import { useAuth } from '../context/auth-context';

function LoadingScreen() {
    return (
        <div className="flex min-h-screen items-center justify-center bg-[#0c1017] text-slate-400">
            <div
                role="status"
                aria-label="Loading"
                className="size-8 animate-spin rounded-full border-2 border-violet-500 border-t-transparent"
            />
        </div>
    );
}

export function ProtectedRoute({ children }) {
    const { user, loading } = useAuth();

    if (loading) return <LoadingScreen />;
    if (!user) return <Navigate to="/login" replace />;

    return children;
}

export function PublicRoute({ children }) {
    const { user, loading } = useAuth();

    if (loading) return <LoadingScreen />;
    if (user) return <Navigate to="/" replace />;

    return children;
}

export function AdminRoute({ children }) {
    const { user, loading } = useAuth();

    if (loading) return <LoadingScreen />;
    if (!user) return <Navigate to="/login" replace />;
    if (user.role !== 'admin') return <Navigate to="/" replace />;

    return children;
}

export function StudentRoute({ children }) {
    const { user, loading } = useAuth();

    if (loading) return <LoadingScreen />;
    if (!user) return <Navigate to="/login" replace />;
    if (user.role === 'admin') return <Navigate to="/admin" replace />;

    return children;
}
