import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "@/contexts/AuthContext";

const ADMIN_EMAIL = "rajkumar.prajapati00077@gmail.com";

export const RequireAdmin = ({ children }: { children: JSX.Element }) => {
  const { user, loading } = useAuth();
  const location = useLocation();

  if (loading) {
    return <div className="min-h-screen grid place-items-center text-muted-foreground text-sm">Loading…</div>;
  }

  if (!user) {
    return <Navigate to="/auth" state={{ from: location }} replace />;
  }

  if (user.email?.toLowerCase() !== ADMIN_EMAIL) {
    return <Navigate to="/dashboard" replace />;
  }

  return children;
};

export const isAdminEmail = (email?: string | null) =>
  email?.toLowerCase() === ADMIN_EMAIL;
