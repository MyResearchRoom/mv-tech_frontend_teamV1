import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useDispatch } from 'react-redux';
import { Check, LayoutGrid, Loader2, RotateCcw, Save, Search, ShieldCheck, UserRound } from 'lucide-react';

import AuthService from '@/services/authService';
import AccessService from '@/services/accessService';
import { SIDEBAR_MENU, SIDEBAR_SETTINGS } from '@/constants/sidebarMenu';
import { showToast } from '@/store/slices/uiSlice';
import useDebounce from '@/hooks/useDebounceHook';
import { cn } from '@/utils/helpers';
import { EmptyState } from './settingsHelpers';

// sidebar icon of each screen key
const SCREEN_ICONS = Object.fromEntries(
  [...SIDEBAR_MENU, SIDEBAR_SETTINGS].map((item) => [item.key, item.icon])
);

const getErrorMessage = (error, fallback) =>
  error?.response?.data?.message || error?.message || fallback;

const sameKeys = (a, b) => a.size === b.size && [...a].every((key) => b.has(key));

// Admin assigns sidebar screens to an employee:
// pick the employee -> tick the screens -> Save (PUT /access/user/:id)
export default function AccessControlTab() {
  const dispatch = useDispatch();

  /* ---------------- employees ---------------- */
  const [search, setSearch] = useState('');
  const debouncedSearch = useDebounce(search, 400);
  const [employees, setEmployees] = useState([]);
  const [loadingEmployees, setLoadingEmployees] = useState(true);

  useEffect(() => {
    let active = true;

    const fetchEmployees = async () => {
      try {
        setLoadingEmployees(true);
        // admin users are not returned by this API
        const response = await AuthService.getAllEmployees({
          limit: 'all',
          searchTerm: debouncedSearch.trim(),
        });
        if (active) setEmployees(response?.success ? response.data || [] : []);
      } catch (error) {
        console.error('Get Employees Error:', error?.response?.data || error);
        if (active) {
          setEmployees([]);
          dispatch(showToast({ type: 'error', message: getErrorMessage(error, 'Failed to load employees.') }));
        }
      } finally {
        if (active) setLoadingEmployees(false);
      }
    };

    fetchEmployees();
    return () => {
      active = false;
    };
  }, [debouncedSearch, dispatch]);

  /* ---------------- selected employee's screens ---------------- */
  const [selectedEmployee, setSelectedEmployee] = useState(null);
  const [modules, setModules] = useState([]);
  const [isTargetAdmin, setIsTargetAdmin] = useState(false);
  const [savedKeys, setSavedKeys] = useState(() => new Set());
  const [checkedKeys, setCheckedKeys] = useState(() => new Set());
  const [loadingAccess, setLoadingAccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const requestRef = useRef(0);

  const isDirty = !sameKeys(savedKeys, checkedKeys);

  const loadAccess = useCallback(
    async (employee) => {
      const requestId = ++requestRef.current;
      setLoadingAccess(true);

      try {
        const response = await AccessService.getUserAccess(employee.id);
        if (requestId !== requestRef.current) return; // another employee was picked meanwhile

        const data = response?.data || {};
        const keys = new Set(data.moduleKeys || []);
        setModules(data.modules || []);
        setIsTargetAdmin(Boolean(data.isAdmin));
        setSavedKeys(keys);
        setCheckedKeys(new Set(keys));
      } catch (error) {
        if (requestId !== requestRef.current) return;
        console.error('Get User Access Error:', error?.response?.data || error);
        setModules([]);
        setSavedKeys(new Set());
        setCheckedKeys(new Set());
        dispatch(showToast({ type: 'error', message: getErrorMessage(error, 'Failed to load screen access.') }));
      } finally {
        if (requestId === requestRef.current) setLoadingAccess(false);
      }
    },
    [dispatch]
  );

  const handleSelectEmployee = (employee) => {
    if (employee.id === selectedEmployee?.id) return;
    if (isDirty && !window.confirm('You have unsaved changes. Discard them?')) return;

    setSelectedEmployee(employee);
    loadAccess(employee);
  };

  const toggleKey = (key) => {
    setCheckedKeys((current) => {
      const next = new Set(current);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });
  };

  const allChecked = modules.length > 0 && modules.every((module) => checkedKeys.has(module.key));

  const toggleAll = () => {
    setCheckedKeys(allChecked ? new Set() : new Set(modules.map((module) => module.key)));
  };

  const handleSave = async () => {
    if (!selectedEmployee || saving) return;

    try {
      setSaving(true);
      // keep sidebar order
      const moduleKeys = modules.map((module) => module.key).filter((key) => checkedKeys.has(key));
      const response = await AccessService.saveUserAccess(selectedEmployee.id, moduleKeys);

      const keys = new Set(response?.data?.moduleKeys || moduleKeys);
      setSavedKeys(keys);
      setCheckedKeys(new Set(keys));
      dispatch(showToast({ type: 'success', message: response?.message || 'Screen access updated.' }));
    } catch (error) {
      console.error('Save User Access Error:', error?.response?.data || error);
      dispatch(showToast({ type: 'error', message: getErrorMessage(error, 'Failed to save screen access.') }));
    } finally {
      setSaving(false);
    }
  };

  const assignedCount = useMemo(
    () => modules.filter((module) => checkedKeys.has(module.key)).length,
    [modules, checkedKeys]
  );

  /* ---------------- render ---------------- */
  return (
    <div className="grid gap-4 lg:grid-cols-[320px_minmax(0,1fr)]">
      {/* Employees */}
      <section className="flex max-h-[70vh] min-h-[320px] flex-col overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-200 bg-slate-100 px-4 py-3.5">
          <h3 className="text-sm font-semibold text-slate-800">Employees</h3>
          <p className="mt-1 text-[11px] text-slate-500">Select an employee to manage their screens</p>
        </div>

        <div className="border-b border-slate-100 p-3">
          <label className="relative block">
            <Search size={15} className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Search by name or email"
              className="w-full rounded-lg border border-slate-200 bg-white py-2 pl-9 pr-3 text-sm text-slate-700 outline-none focus:border-brand-600 focus:ring-2 focus:ring-brand-100"
            />
          </label>
        </div>

        <div className="thin-scroll min-h-0 flex-1 overflow-y-auto p-2">
          {loadingEmployees ? (
            <div className="flex items-center justify-center gap-2 py-10 text-sm text-slate-400">
              <Loader2 size={16} className="animate-spin" /> Loading employees...
            </div>
          ) : employees.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">No employees found.</p>
          ) : (
            <ul className="space-y-1">
              {employees.map((employee) => {
                const isSelected = employee.id === selectedEmployee?.id;
                return (
                  <li key={employee.id}>
                    <button
                      type="button"
                      onClick={() => handleSelectEmployee(employee)}
                      className={cn(
                        'flex w-full items-center gap-3 rounded-lg border px-3 py-2.5 text-left transition-colors',
                        isSelected
                          ? 'border-blue-200 bg-blue-50 ring-1 ring-blue-100'
                          : 'border-transparent hover:border-slate-200 hover:bg-slate-50'
                      )}
                    >
                      <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-bold uppercase text-slate-600">
                        {employee.name?.slice(0, 2) || <UserRound size={15} />}
                      </span>
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-slate-800">
                          {employee.name}
                        </span>
                        <span className="block truncate text-[11px] text-slate-500">
                          {employee.role || 'No role'} · {employee.workEmail || employee.email}
                        </span>
                      </span>
                      {employee.active === false && (
                        <span className="shrink-0 rounded-full bg-slate-100 px-2 py-0.5 text-[10px] font-semibold text-slate-500">
                          Inactive
                        </span>
                      )}
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </section>

      {/* Screens checklist */}
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        {!selectedEmployee ? (
          <div className="p-4">
            <EmptyState
              title="No employee selected"
              description="Pick an employee from the list to assign sidebar screens."
            />
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-3 border-b border-slate-200 bg-slate-100 px-4 py-3.5 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <h3 className="truncate text-sm font-semibold text-slate-800">
                  Screen access · {selectedEmployee.name}
                </h3>
                <p className="mt-1 text-[11px] text-slate-500">
                  {selectedEmployee.role || 'No role'} · {assignedCount} of {modules.length} screens assigned.
                  Dashboard is always available.
                </p>
              </div>

              {!isTargetAdmin && modules.length > 0 && (
                <button
                  type="button"
                  onClick={toggleAll}
                  disabled={loadingAccess || saving}
                  className="inline-flex shrink-0 items-center gap-2 self-start rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50 sm:self-auto"
                >
                  <LayoutGrid size={14} />
                  {allChecked ? 'Clear all' : 'Select all'}
                </button>
              )}
            </div>

            <div className="p-4">
              {loadingAccess ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-slate-400">
                  <Loader2 size={16} className="animate-spin" /> Loading screens...
                </div>
              ) : isTargetAdmin ? (
                <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-800">
                  <ShieldCheck size={18} className="shrink-0" />
                  This user is an admin and has access to every screen.
                </div>
              ) : modules.length === 0 ? (
                <p className="py-12 text-center text-sm text-slate-400">No screens are available to assign.</p>
              ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {modules.map((module) => {
                    const Icon = SCREEN_ICONS[module.key] || LayoutGrid;
                    const checked = checkedKeys.has(module.key);
                    return (
                      <label
                        key={module.key}
                        className={cn(
                          'flex cursor-pointer items-center gap-3 rounded-xl border px-3.5 py-3 transition',
                          checked
                            ? 'border-blue-200 bg-brand-50/60 ring-1 ring-brand-100'
                            : 'border-slate-200 bg-slate-50/60 hover:border-slate-300 hover:bg-white',
                          saving && 'pointer-events-none opacity-60'
                        )}
                      >
                        <input
                          type="checkbox"
                          className="sr-only"
                          checked={checked}
                          onChange={() => toggleKey(module.key)}
                        />
                        <span
                          className={cn(
                            'flex h-5 w-5 shrink-0 items-center justify-center rounded border',
                            checked ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-300 bg-white'
                          )}
                          aria-hidden="true"
                        >
                          {checked && <Check size={13} strokeWidth={3} />}
                        </span>
                        <Icon size={17} className={checked ? 'text-brand-600' : 'text-slate-400'} />
                        <span className="min-w-0 flex-1 truncate text-sm font-semibold text-slate-700">
                          {module.name}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {!isTargetAdmin && !loadingAccess && modules.length > 0 && (
              <div className="flex items-center justify-end gap-2 border-t border-slate-200 px-4 py-3">
                <button
                  type="button"
                  onClick={() => setCheckedKeys(new Set(savedKeys))}
                  disabled={!isDirty || saving}
                  className="inline-flex items-center gap-2 rounded-lg border border-slate-200 bg-white px-4 py-2 text-sm font-semibold text-slate-600 hover:bg-slate-50 disabled:opacity-50"
                >
                  <RotateCcw size={15} /> Reset
                </button>
                <button
                  type="button"
                  onClick={handleSave}
                  disabled={!isDirty || saving}
                  className="inline-flex items-center gap-2 rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white shadow-sm hover:bg-brand-700 disabled:opacity-50"
                >
                  {saving ? <Loader2 size={15} className="animate-spin" /> : <Save size={15} />}
                  {saving ? 'Saving...' : 'Save access'}
                </button>
              </div>
            )}
          </>
        )}
      </section>
    </div>
  );
}
