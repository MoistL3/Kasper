import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';

import { AuthProvider } from './context/AuthContext';
import { ProfileProvider } from './context/ProfileContext';

import { AdminRoute, ProtectedRoute, PublicRoute, StudentRoute } from './components/RouteGuards';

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
import Admin from './pages/Admin';

export default function App() {
    return (
        <AuthProvider>
            <ProfileProvider>
                <BrowserRouter>
                    <Routes>
                        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
                        <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
                        <Route path="/verify-email" element={<PublicRoute><VerifyEmail /></PublicRoute>} />

                        <Route path="/" element={<StudentRoute><Home /></StudentRoute>} />
                        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                        <Route path="/review" element={<StudentRoute><Review /></StudentRoute>} />
                        <Route path="/schedule" element={<StudentRoute><Schedule /></StudentRoute>} />
                        <Route path="/tasks" element={<StudentRoute><Tasks /></StudentRoute>} />
                        <Route path="/gpa" element={<StudentRoute><GpaCalculator /></StudentRoute>} />
                        <Route path="/math" element={<StudentRoute><MathAssistant /></StudentRoute>} />
                        <Route path="/folders" element={<StudentRoute><Folders /></StudentRoute>} />
                        <Route path="/folders/:id" element={<StudentRoute><FolderDetail /></StudentRoute>} />
                        <Route path="/admin" element={<AdminRoute><Admin /></AdminRoute>} />

                        <Route path="*" element={<Navigate to="/" replace />} />
                    </Routes>
                </BrowserRouter>
            </ProfileProvider>
        </AuthProvider>
    );
}