import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider } from './context/AuthContext';
import { ProfileProvider } from './context/ProfileContext';
import { ProtectedRoute, PublicRoute } from './components/RouteGuards';
import Login from './pages/Login';
import Register from './pages/Register';
import VerifyEmail from './pages/VerifyEmail';
import Profile from './pages/Profile';
import Schedule from './pages/Schedule';
import ComingSoon from './pages/ComingSoon';

export default function App() {
    return (
        <AuthProvider>
            <ProfileProvider>
                <BrowserRouter>
                    <Routes>
                        <Route path="/login" element={<PublicRoute><Login /></PublicRoute>} />
                        <Route path="/register" element={<PublicRoute><Register /></PublicRoute>} />
                        <Route path="/verify-email" element={<PublicRoute><VerifyEmail /></PublicRoute>} />

                        <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                        <Route path="/schedule" element={<ProtectedRoute><Schedule /></ProtectedRoute>} />
                        <Route
                            path="/folders"
                            element={
                                <ProtectedRoute>
                                    <ComingSoon
                                        title="Folders"
                                        icon="folder"
                                        description="Organise your study material by course. This page is coming soon."
                                    />
                                </ProtectedRoute>
                            }
                        />
                        <Route
                            path="/tasks"
                            element={
                                <ProtectedRoute>
                                    <ComingSoon
                                        title="Tasks"
                                        icon="tasks"
                                        description="Track assignments and deadlines. This page is coming soon."
                                    />
                                </ProtectedRoute>
                            }
                        />

                        {/* Any other path: signed-in users land on the profile, others go to /login */}
                        <Route path="*" element={<Navigate to="/profile" replace />} />
                    </Routes>
                </BrowserRouter>
            </ProfileProvider>
        </AuthProvider>
    );
}