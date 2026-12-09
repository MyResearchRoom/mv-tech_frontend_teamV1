import { useEffect, useState } from 'react';
import { Navigate, useLocation, useNavigate } from 'react-router-dom';
import { useDispatch } from 'react-redux';
import { AlertCircle, ChevronDown, ChevronRight, Eye, EyeOff, Info, Lock, Mail, ShieldCheck, UserCog } from 'lucide-react';
import logo from '../../assets/common/logo1.png';
import { ROUTES } from '@/constants/routePaths';
import { loginSuccess } from '@/store/slices/authSlice';
import useAuth from '@/hooks/useAuth';
import { cn } from '@/utils/helpers';
import AuthService from "@/services/authService";
import RoleService from "@/services/roleService";
import { notifyError } from '../../utils/viewDocument';

const BRAND_NAME = 'MV Techproducts';
const BRAND_PRODUCT = 'Fire safety ERP';
const JOURNEY = ['Client', 'Design', 'Execution', 'Closure'];

const gridBackground = {
  backgroundImage:
    'linear-gradient(rgba(255,255,255,0.035) 1px, transparent 1px), linear-gradient(90deg, rgba(255,255,255,0.035) 1px, transparent 1px)',
  backgroundSize: '48px 48px',
};

function BrandLogo({ size = 40, className }) {
  return (
    <span
      className={cn('flex shrink-0 items-center justify-center rounded-xl bg-white shadow-lg shadow-black/10', className)}
      style={{ width: size, height: size }}
    >
      <img src={logo} alt="MV Techproducts logo" className="h-[70%] w-[70%] object-contain" draggable="false" />
    </span>
  );
}

export default function LoginPage() {
  const dispatch = useDispatch();
  const navigate = useNavigate();
  const location = useLocation();
  const { isAuthenticated } = useAuth();

  const [workEmail, setWorkEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState("");
  const [forgotPasswordMessage, setForgotPasswordMessage] = useState(false);
  const [isLoading, setIsLoading] = useState(false);
  const [selectedRoleId, setSelectedRoleId] = useState("");
  const [roles, setRoles] = useState([]);
  const [rolesLoading, setRolesLoading] = useState(true);

  // Roles come from the roles table (public endpoint, no login needed)
  useEffect(() => {
    if (isAuthenticated) return undefined;

    let active = true;
    RoleService.getLoginRoles()
      .then((result) => {
        if (active) setRoles(Array.isArray(result?.data) ? result.data : []);
      })
      .catch(() => {
        if (active) setError("Unable to load roles. Check that the backend is running.");
      })
      .finally(() => {
        if (active) setRolesLoading(false);
      });

    return () => {
      active = false;
    };
  }, [isAuthenticated]);

  // "SITE_ENGINEER" -> "Site Engineer"
  const formatRoleLabel = (name = "") =>
    name
      .replace(/[_\s]+/g, " ")
      .trim()
      .toLowerCase()
      .replace(/\b\w/g, (letter) => letter.toUpperCase());

  if (isAuthenticated) return <Navigate to={ROUTES.DASHBOARD} replace />;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError("");
    setForgotPasswordMessage(false);

    const cleanWorkEmail = workEmail.trim().toLowerCase();

    if (!selectedRoleId) {
      setError("Please select role.");
      notifyError(dispatch, "Please select role.");
      return;
    }

    if (!cleanWorkEmail || !password) {
      setError("Enter your work email and password.");
      notifyError(dispatch, "Enter your work email and password.");
      return;
    }



    try {
      setIsLoading(true);

      const response = await AuthService.login({
        email: cleanWorkEmail,
        password,
        roleId: Number(selectedRoleId),
      });

      if (!response.success) {
        setError(response.message || "Login failed.");
        return;
      }

      const loginData = response.data;

      dispatch(loginSuccess(loginData));

      navigate(
        location.state?.from?.pathname || ROUTES.DASHBOARD,
        { replace: true }
      );
    } catch (err) {
      const responseData = err.response?.data;
      const responseMessage =
        typeof responseData === 'string'
          ? responseData
          : responseData?.message || responseData?.error?.message;

      if (responseMessage) {
        setError(responseMessage);
      } else if (err.response) {
        setError(`Login failed (HTTP ${err.response.status}).`);
      } else if (err.request) {
        setError('Unable to connect to the login service. Check that the backend is running and VITE_API_BASE_URL is correct.');
      } else {
        setError(err.message || 'Something went wrong during login.');
      }
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <div className="flex min-h-full bg-white">
      <aside className="relative hidden w-[46%] max-w-[760px] shrink-0 overflow-hidden bg-gradient-to-br from-navy-950 via-navy-900 to-navy-800 text-white lg:flex lg:flex-col lg:justify-between lg:p-12 xl:p-16">
        <div className="pointer-events-none absolute inset-0" style={gridBackground} aria-hidden="true" />
        <img
          src={logo}
          alt=""
          aria-hidden="true"
          className="pointer-events-none absolute -bottom-16 -right-24 w-[520px] select-none opacity-[0.1]"
        />

        <div className="relative flex items-center gap-3">
          <BrandLogo size={52} />
          <div className="leading-tight">
            <p className="text-lg font-semibold tracking-tight">{BRAND_NAME}</p>
            <p className="text-sm text-sky-300/80">{BRAND_PRODUCT}</p>
          </div>
        </div>

        <div className="relative">
          <h1 className="text-5xl font-semibold leading-[1.08] tracking-tight xl:text-6xl">
            Every project.
            <br />
            Fully controlled.
          </h1>
          <p className="mt-6 max-w-md text-base leading-relaxed text-slate-300">
            One connected workspace from client onboarding and technical design through installation, final accounts and closure.
          </p>
        </div>

        <div className="relative space-y-4">
          <div className="rounded-2xl border border-white/10 bg-white/5 p-5 backdrop-blur-sm">
            <p className="flex items-center gap-2 text-sm font-semibold">
              <ShieldCheck size={18} className="text-sky-400" /> Complete project traceability
            </p>
            <ol className="mt-4 flex items-center gap-2 text-sm text-slate-300">
              {JOURNEY.map((step, i) => (
                <li key={step} className="flex items-center gap-2">
                  {i > 0 && <ChevronRight size={14} className="text-slate-500" aria-hidden="true" />}
                  {step}
                </li>
              ))}
            </ol>
          </div>
          <p className="text-xs text-slate-400">Role-based access and audit-ready approvals. Demo environment.</p>
        </div>
      </aside>

      <main className="flex flex-1 items-center justify-center overflow-y-auto px-5 py-10 sm:px-10">
        <div className="w-full max-w-[520px]">
          {/* Brand header shown when the side panel is hidden */}
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <BrandLogo size={44} className="border border-slate-200 shadow-sm" />
            <div className="leading-tight">
              <p className="text-base font-semibold text-slate-900">{BRAND_NAME}</p>
              <p className="text-xs text-slate-500">{BRAND_PRODUCT}</p>
            </div>
          </div>

          <h2 className="text-3xl font-semibold tracking-tight text-slate-900">Welcome back</h2>
          <p className="mt-2 text-sm text-slate-700">Sign in to your project operations workspace.</p>

          <form
            onSubmit={handleSubmit}
            noValidate
            className="mt-7 space-y-5 rounded-2xl border border-slate-200 bg-slate-50/70 p-5 shadow-sm sm:p-6"
          >
            <div>
              <label htmlFor="role" className="mb-1.5 block text-sm font-medium text-slate-700">
                Sign in as
              </label>
              <div className="relative">
                <UserCog size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <select
                  id="role"
                  value={selectedRoleId}
                  onChange={(e) => {
                    setSelectedRoleId(e.target.value);
                    setError("");
                  }}
                  disabled={rolesLoading}
                  className={cn(
                    'h-12 w-full appearance-none rounded-xl border border-slate-300 bg-white pl-10 pr-10 text-sm shadow-sm transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-slate-100',
                    selectedRoleId ? 'text-slate-900' : 'text-slate-400'
                  )}
                >
                  <option value="" disabled>
                    {rolesLoading ? 'Loading roles...' : roles.length ? 'Select your role' : 'No roles available'}
                  </option>
                  {roles.map((role) => (
                    <option key={role.id} value={role.id} className="text-slate-900">
                      {formatRoleLabel(role.name)}
                    </option>
                  ))}
                </select>
                <ChevronDown size={17} className="pointer-events-none absolute right-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
              </div>
            </div>

            <div>
              <label htmlFor="email" className="mb-1.5 block text-sm font-medium text-slate-700">
                Work email
              </label>
              <div className="relative">
                <Mail size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  id="email"
                  type="email"
                  autoComplete="username"
                  value={workEmail}
                  onChange={(e) => setWorkEmail(e.target.value)}
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-4 text-sm text-slate-900 shadow-sm transition placeholder:text-slate-400 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
                  placeholder="you@mvtech.in"
                />
              </div>
            </div>

            <div>
              <div className="mb-1.5 flex items-center justify-between">
                <label htmlFor="password" className="text-sm font-medium text-slate-700">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => setForgotPasswordMessage((shown) => !shown)}
                  aria-expanded={forgotPasswordMessage}
                  className="text-xs font-semibold text-brand-700 transition hover:text-brand-800 hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="relative">
                <Lock size={17} className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400" aria-hidden="true" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  className="h-12 w-full rounded-xl border border-slate-300 bg-white pl-10 pr-12 text-sm text-slate-900 shadow-sm transition focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Hide password' : 'Show password'}
                  className="absolute right-2 top-1/2 -translate-y-1/2 rounded-lg p-2 text-slate-400 hover:bg-slate-100 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                </button>
              </div>
            </div>

            {forgotPasswordMessage && (
              <p
                role="status"
                className="flex items-start gap-2 rounded-xl border border-blue-200 bg-blue-50 px-3.5 py-3 text-xs leading-5 text-blue-800"
              >
                <Info size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
                Please contact your administrator to reset your password.
              </p>
            )}

            <div aria-live="polite">
              {error && (
                <p className="flex items-center gap-2 rounded-lg border border-red-200 bg-red-50 px-3 py-2.5 text-sm text-red-700">
                  <AlertCircle size={16} className="shrink-0" aria-hidden="true" />
                  {error}
                </p>
              )}
            </div>

            <button
              type="submit"
              disabled={isLoading}
              className="flex h-12 w-full items-center justify-center rounded-xl bg-brand-600 text-sm font-semibold text-white shadow-lg shadow-brand-600/25 transition-colors hover:bg-brand-700 focus:outline-none focus:ring-4 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {isLoading ? "Signing in..." : "Sign in to ERP"}
            </button>
          </form>

          <p className="mt-5 flex items-center justify-center gap-2 text-center text-xs text-slate-400">
            <Info size={13} aria-hidden="true" />
            Sign in with your assigned work email and password.
          </p>
        </div>
      </main>
    </div>
  );
}