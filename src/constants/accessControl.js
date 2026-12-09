// Screen keys are the `key` values of SIDEBAR_MENU / SIDEBAR_SETTINGS (sidebarMenu.js).
// The backend uses the same keys (modules.key, checkAccess("<key>")).

// Screens every logged-in user has (not assignable in Access Control)
export const ALWAYS_ALLOWED_MODULES = ['dashboard'];

// Settings tabs only an admin can see
export const ADMIN_ONLY_SETTINGS_TABS = ['employee', 'control'];

// Fired by services/api.js when the backend answers 403 NO_SCREEN_ACCESS
export const NO_SCREEN_ACCESS_EVENT = 'mv-erp:no-screen-access';
