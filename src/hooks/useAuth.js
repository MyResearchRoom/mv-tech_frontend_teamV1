import { useCallback } from 'react';
import { useSelector } from 'react-redux';
import { ALWAYS_ALLOWED_MODULES } from '@/constants/accessControl';

// "DESIGN_HEAD" / "DESIGN HEAD" -> "Design Head"
const formatRoleLabel = (name = '') =>
  name
    .replace(/[_\s]+/g, ' ')
    .trim()
    .toLowerCase()
    .replace(/\b\w/g, (letter) => letter.toUpperCase());

export default function useAuth() {
  const { isAuthenticated, user, isAdmin: adminFlag, moduleKeys } = useSelector((s) => s.auth);

  // role.id is the role name in capitals with underscores, e.g. "ADMIN", "SITE_ENGINEER"
  const roleName = typeof user?.role === 'string' ? user.role : '';
  const role = roleName
    ? {
        id: roleName.trim().replace(/[\s_]+/g, '_').toUpperCase(),
        roleId: user?.roleId ?? null,
        label: formatRoleLabel(roleName),
      }
    : null;

  const isAdmin = Boolean(adminFlag) || role?.id === 'ADMIN';

  // false only while the screens of an old saved session are being loaded
  const accessLoaded = isAdmin || Array.isArray(moduleKeys);

  // can the user open this sidebar screen? (key = sidebar key, e.g. "prospects")
  const hasAccess = useCallback(
    (moduleKey) =>
      !moduleKey ||
      isAdmin ||
      ALWAYS_ALLOWED_MODULES.includes(moduleKey) ||
      (Array.isArray(moduleKeys) && moduleKeys.includes(moduleKey)),
    [isAdmin, moduleKeys]
  );

  return { isAuthenticated, user, role, isAdmin, moduleKeys, accessLoaded, hasAccess };
}
