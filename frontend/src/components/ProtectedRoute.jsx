import { Navigate } from "react-router-dom";
import { useAuth } from "../context/AuthContext.jsx";

export default function ProtectedRoute({ children }) {
  const { authenticated, loading } = useAuth();
  if (loading) {
    return <div className="p-6 text-sm text-slate-400">Checking authentication…</div>;
  }
  if (!authenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}
