import { useEffect, useRef } from 'react';
import { Outlet } from 'react-router-dom';
import { useDispatch, useSelector } from 'react-redux';
import Sidebar from './Sidebar';
import Header from './Header';
import AddCompanyModal from '@/models/settings/AddCompanyModal';
import { SearchProvider } from '@/context/SearchContext';
import AccessService from '@/services/accessService';
import { accessLoadFailed, setAccess } from '@/store/slices/authSlice';
import { showToast } from '@/store/slices/uiSlice';
import { NO_SCREEN_ACCESS_EVENT } from '@/constants/accessControl';

export default function MainLayout() {
  const dispatch = useDispatch();
  const editingCompanyId = useSelector((state) => state.ui.editingCompanyId);
  const lastDeniedAt = useRef(0);

  // Screen access: load it on app start (the admin may have changed it since login)
  // and again when the backend refuses a screen (403 NO_SCREEN_ACCESS)
  useEffect(() => {
    let active = true;

    const loadAccess = async () => {
      try {
        const response = await AccessService.getMyAccess();
        if (!active) return;
        if (response?.success) dispatch(setAccess(response.data));
        else dispatch(accessLoadFailed());
      } catch (error) {
        console.error('Get My Access Error:', error?.response?.data || error);
        if (active) dispatch(accessLoadFailed());
      }
    };

    const handleNoAccess = (event) => {
      // one toast + one reload for a burst of refused requests
      const now = Date.now();
      if (now - lastDeniedAt.current < 3000) return;
      lastDeniedAt.current = now;

      dispatch(
        showToast({
          type: 'error',
          message: event.detail?.message || 'You do not have access to this screen.',
        })
      );
      loadAccess();
    };

    loadAccess();
    window.addEventListener(NO_SCREEN_ACCESS_EVENT, handleNoAccess);

    return () => {
      active = false;
      window.removeEventListener(NO_SCREEN_ACCESS_EVENT, handleNoAccess);
    };
  }, [dispatch]);

  return (
    <SearchProvider>
      <div className="flex h-full overflow-hidden bg-slate-50">
        <Sidebar />
        <div className="flex min-w-0 flex-1 flex-col">
          <Header />
          <main className="flex-1 overflow-y-auto p-3">
            <Outlet />
          </main>
        </div>

        {/* <Link
        to={ROUTES.PROSPECT_NEW}
        className="fixed bottom-6 right-6 z-20 flex items-center gap-2 rounded-full bg-brand-600 px-5 py-3 text-sm font-semibold text-white shadow-lg shadow-brand-600/30 hover:bg-brand-700"
      >
        <Plus size={18} /> Onboard New Client
      </Link> */}
        <AddCompanyModal companyId={editingCompanyId} />
      </div>
    </SearchProvider>
  );
}
