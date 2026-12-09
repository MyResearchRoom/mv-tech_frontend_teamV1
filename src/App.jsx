import { Navigate, Route, Routes } from 'react-router-dom';
import { ROUTES } from '@/constants/routePaths';
import Toast from '@/components/common/Toast';

import ProtectedRoute from '@/routes/ProtectedRoute';
import RequireModule from '@/routes/RequireModule';
import MainLayout from '@/components/layouts/MainLayout';

import LoginPage from '@/pages/auth/LoginPage';
import DashboardPage from '@/pages/dashboard/DashboardPage';
import ProspectsPage from '@/pages/prospects/ProspectsPage';
import OnboardClientPage from '@/pages/prospects/OnboardClientPage';
import ClientsPage from '@/pages/clients/ClientsPage';
import ProjectsPage from '@/pages/projects/ProjectsPage';
import DesignDrawingsPage from '@/pages/design-drawings/DesignDrawingsPage';
import BoqEstimationPage from '@/pages/boq-estimation/BoqEstimationPage';
import QuotationsPoPage from '@/pages/quotations-po/QuotationsPoPage';
import ProcurementPage from '@/pages/procurement/ProcurementPage';
import InventoryGrnPage from '@/pages/inventory-grn/InventoryGrnPage';
import ExecutionPage from '@/pages/execution/ExecutionPage';
import FinanceAccountsPage from '@/pages/finance-accounts/FinanceAccountsPage';
import ApprovalsPage from '@/pages/approvals/ApprovalsPage';
import ReportsPage from '@/pages/reports/ReportsPage';
import SettingsPage from '@/pages/settings/SettingsPage';
import NotFoundPage from '@/pages/NotFoundPage';
import ProspectDetailsPage from './pages/prospects/ProspectDetailsPage';
import EmployeeDetailsPage from './pages/settings/EmployeeDetailsPage';
import ClientDetailsPage from '@/pages/clients/ClientDetailsPage';
import ProjectDetailsPage from './pages/projects/ProjectDetailsPage';
export default function App() {
  return (
    <>
      <Routes>
        {/* Public */}
        <Route path={ROUTES.LOGIN} element={<LoginPage />} />

        {/* Signed-in area */}
        <Route element={<ProtectedRoute />}>
          <Route element={<MainLayout />}>
            <Route path="/" element={<Navigate to={ROUTES.DASHBOARD} replace />} />
            <Route path={ROUTES.DASHBOARD} element={<DashboardPage />} />

            {/* Each screen opens only when it is assigned to the user (Settings > Access Control).
                moduleKey = the sidebar key in constants/sidebarMenu.js */}
            <Route element={<RequireModule moduleKey="prospects" />}>
              <Route path={ROUTES.PROSPECTS} element={<ProspectsPage />} />
              <Route path={ROUTES.PROSPECTSDETAILS} element={<ProspectDetailsPage />} />
              <Route path={ROUTES.PROSPECT_NEW} element={<OnboardClientPage />} />
            </Route>
            <Route element={<RequireModule moduleKey="clients" />}>
              <Route path={ROUTES.CLIENTS} element={<ClientsPage />} />
              <Route path={ROUTES.CLIENT_DETAILS} element={<ClientDetailsPage />} />
            </Route>
            <Route element={<RequireModule moduleKey="projects" />}>
              <Route path={ROUTES.PROJECTS} element={<ProjectsPage />} />
              <Route path={ROUTES.PROJECT_DETAILS} element={<ProjectDetailsPage />} />
            </Route>

            <Route element={<RequireModule moduleKey="design-drawings" />}>
              <Route path={ROUTES.DESIGN_DRAWINGS} element={<DesignDrawingsPage />} />
            </Route>
            <Route element={<RequireModule moduleKey="boq-estimation" />}>
              <Route path={ROUTES.BOQ_ESTIMATION} element={<BoqEstimationPage />} />
            </Route>
            <Route element={<RequireModule moduleKey="quotations-po" />}>
              <Route path={ROUTES.QUOTATIONS_PO} element={<QuotationsPoPage />} />
            </Route>

            <Route element={<RequireModule moduleKey="procurement" />}>
              <Route path={ROUTES.PROCUREMENT} element={<ProcurementPage />} />
            </Route>
            <Route element={<RequireModule moduleKey="inventory-grn" />}>
              <Route path={ROUTES.INVENTORY_GRN} element={<InventoryGrnPage />} />
            </Route>
            <Route element={<RequireModule moduleKey="execution" />}>
              <Route path={ROUTES.EXECUTION} element={<ExecutionPage />} />
            </Route>
            <Route element={<RequireModule moduleKey="finance-accounts" />}>
              <Route path={ROUTES.FINANCE_ACCOUNTS} element={<FinanceAccountsPage />} />
            </Route>

            <Route element={<RequireModule moduleKey="approvals" />}>
              <Route path={ROUTES.APPROVALS} element={<ApprovalsPage />} />
            </Route>
            <Route element={<RequireModule moduleKey="reports" />}>
              <Route path={ROUTES.REPORTS} element={<ReportsPage />} />
            </Route>
            <Route element={<RequireModule moduleKey="settings" />}>
              <Route path={ROUTES.SETTINGS} element={<SettingsPage />} />
              <Route path={ROUTES.EMPLOYEE_DETAILS} element={<EmployeeDetailsPage />} />
            </Route>

            <Route path="*" element={<NotFoundPage />} />
          </Route>
        </Route>
      </Routes>
      <Toast />
    </>
  );
}
