import { Link } from 'react-router-dom';
import { Lock } from 'lucide-react';
import { ROUTES } from '@/constants/routePaths';
import { SIDEBAR_MENU, SIDEBAR_SETTINGS } from '@/constants/sidebarMenu';

export default function NoAccessPage({ moduleKey }) {
  const screen = [...SIDEBAR_MENU, SIDEBAR_SETTINGS].find((item) => item.key === moduleKey);

  return (
    <div className="flex h-full min-h-[60vh] flex-col items-center justify-center px-4 text-center">
      <span className="flex h-14 w-14 items-center justify-center rounded-full bg-red-50 text-red-500">
        <Lock size={26} />
      </span>
      <h1 className="mt-4 text-lg font-semibold text-slate-800">Access denied</h1>
      <p className="mt-1 max-w-md text-sm text-slate-500">
        You do not have access to the {screen?.label || 'requested'} screen. Please contact your
        administrator if you need it.
      </p>
      <Link
        to={ROUTES.DASHBOARD}
        className="mt-5 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700"
      >
        Back to dashboard
      </Link>
    </div>
  );
}
