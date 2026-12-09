import { Outlet } from 'react-router-dom';
import useAuth from '@/hooks/useAuth';
import NoAccessPage from '@/pages/NoAccessPage';

// Renders the child routes only when the user has this sidebar screen.
// Without access the page is never mounted, so none of its APIs (or inner tabs) are called.
export default function RequireModule({ moduleKey }) {
  const { accessLoaded, hasAccess } = useAuth();

  // old saved session: wait for GET /access/me (MainLayout) instead of flashing "no access"
  if (!accessLoaded) {
    return (
      <div className="flex min-h-[40vh] items-center justify-center text-sm text-slate-400">
        Checking access...
      </div>
    );
  }

  if (!hasAccess(moduleKey)) {
    return <NoAccessPage moduleKey={moduleKey} />;
  }

  return <Outlet />;
}
