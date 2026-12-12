import { Navigate, useLocation } from "react-router-dom";
import { useAuth } from "../lib/AuthContext";
import type { RoleCode } from "../lib/types";
import { LoadingSpinner } from "./UiStates";

export function ProtectedRoute({
  children,
  roles,
}: {
  children: React.ReactNode;
  roles?: RoleCode[];
}) {
  const { user, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return <LoadingSpinner label="Перевірка сесії..." />;
  }
  if (!user) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }
  if (roles && !roles.includes(user.role)) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}
