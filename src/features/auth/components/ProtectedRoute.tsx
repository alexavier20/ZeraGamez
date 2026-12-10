import { useEffect, useState, type ReactNode } from 'react';
import { Navigate, Outlet, useLocation } from 'react-router';

import { useAuth } from '@/features/auth/context/AuthProvider';
import { savePendingAuthIntent } from '@/features/auth/model/pending-auth-intent';
import { headerRoutes } from '@/shared/components/header/header.config';
import { ProtectedPageLoading } from '@/shared/components/LoadingSkeletons';

interface ProtectedRouteProps {
  readonly children?: ReactNode;
}

const protectedReturnPaths = [
  '/',
  '/lancamentos',
  '/minhas-listas',
  '/minhas-listas/nova',
  '/perfil',
] as const;

type ProtectedReturnPath = (typeof protectedReturnPaths)[number] | typeof headerRoutes.tierLists;

function getProtectedReturnPath(pathname: string): ProtectedReturnPath | null {
  const exactPath = protectedReturnPaths.find((path) => path === pathname);
  if (exactPath !== undefined) return exactPath;

  if (
    pathname === headerRoutes.tierLists ||
    pathname.startsWith(`${headerRoutes.tierLists}/`)
  ) {
    return headerRoutes.tierLists;
  }

  return null;
}

export function ProtectedRoute({ children }: ProtectedRouteProps) {
  const { logoutNavigationPending, state } = useAuth();
  const { pathname } = useLocation();
  const [canRedirect, setCanRedirect] = useState(false);

  const needsAuthentication = state.status === 'anonymous' || state.status === 'unavailable';

  useEffect(() => {
    let active = true;
    const canRedirectAfterAuthCheck = needsAuthentication && !logoutNavigationPending;
    const returnTo = canRedirectAfterAuthCheck ? getProtectedReturnPath(pathname) : null;
    if (returnTo !== null) {
      savePendingAuthIntent(sessionStorage, {
        version: 1,
        type: 'navigate',
        returnTo,
      });
    }
    queueMicrotask(() => {
      if (active) setCanRedirect(canRedirectAfterAuthCheck);
    });
    return () => {
      active = false;
    };
  }, [logoutNavigationPending, needsAuthentication, pathname]);

  if (state.status === 'authenticated') return children ?? <Outlet />;

  if (needsAuthentication && canRedirect && !logoutNavigationPending) {
    return <Navigate replace to="/entrar" />;
  }

  return <ProtectedPageLoading pathname={pathname} />;
}
