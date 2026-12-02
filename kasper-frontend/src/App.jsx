import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';
import { ProfileProvider } from './context/ProfileContext';

import { ProtectedRoute, PublicRoute } from './components/RouteGuards';

import Login from './pages/Login';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';

import Home from './pages/Home';
import Profile from './pages/Profile';
import Schedule from './pages/Schedule';
import Tasks from './pages/Tasks';
import Folders from './pages/Folders';
import FolderDetail from './pages/FolderDetail';
import GpaCalculator from './pages/GpaCalculator';
import MathAssistant from './pages/MathAssistant';
import Review from './pages/Review';

export default function App() {
    return (
        <AuthProvider>
            <ProfileProvider>
                <BrowserRouter>
                    <Routes>
                        {/* Public Routes */}
                        <Route
                            path="/login"
                            element={<PublicRoute><Login /></PublicRoute>}
                        />

                        <Route
                            path="/register"
                            element={<PublicRoute><Register /></PublicRoute>}
                        />

                        <Route
                            path="/verify-email"
                            element={<PublicRoute><VerifyEmail /></PublicRoute>}
                        />

                        {/* Home */}
                        <Route
                            path="/"
                            element={<ProtectedRoute><Home /></ProtectedRoute>}
                        />

                        {/* Protected Routes */}
                        <Route
                            path="/profile"
                            element={<ProtectedRoute><Profile /></ProtectedRoute>}
                        />
                        <Route
                            path="/review"
                            element={<ProtectedRoute><Review /></ProtectedRoute>}
                        />

                        <Route
                            path="/schedule"
                            element={<ProtectedRoute><Schedule /></ProtectedRoute>}
                        />

                        <Route
                            path="/tasks"
                            element={<ProtectedRoute><Tasks /></ProtectedRoute>}
                        />

                        <Route
                            path="/gpa"
                            element={<ProtectedRoute><GpaCalculator /></ProtectedRoute>}
                        />

                        <Route
                            path="/math"
                            element={<ProtectedRoute><MathAssistant /></ProtectedRoute>}
                        />

                        <Route
                            path="/folders"
                            element={<ProtectedRoute><Folders /></ProtectedRoute>}
                        />

                        <Route
                            path="/folders/:id"
                            element={<ProtectedRoute><FolderDetail /></ProtectedRoute>}
                        />

                        {/* Unknown Routes */}
                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </BrowserRouter>
            </ProfileProvider>
        </AuthProvider>
    );
}