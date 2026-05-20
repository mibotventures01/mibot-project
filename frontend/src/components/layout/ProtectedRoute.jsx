import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext';

export default function ProtectedRoute({ children }) {
    const { user, loading } = useAuth();
    const location = useLocation();

    if (loading) {
        return (
            <div className="h-screen w-screen flex items-center justify-center bg-slate-950 text-white">
                <div className="flex flex-col items-center gap-4">
                    <div className="w-12 h-12 border-4 border-blue-600 border-t-transparent rounded-full animate-spin" />
                    <p className="font-black tracking-widest text-[10px] uppercase">Initializing MiBOT System</p>
                </div>
            </div>
        );
    }

    if (!user) return <Navigate to="/login" replace />;

    // Client users can ONLY access /safety — redirect everything else
    if (user.role === 'client' && location.pathname !== '/safety') {
        return <Navigate to="/safety" replace />;
    }

    // Admin/operator users hitting /safety → send to control room
    if (user.role !== 'client' && location.pathname === '/safety') {
        return <Navigate to="/" replace />;
    }

    return children;
}