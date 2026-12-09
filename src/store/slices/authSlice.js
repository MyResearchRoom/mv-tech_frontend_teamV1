import { createSlice } from '@reduxjs/toolkit';
import { STORAGE_KEYS } from '@/constants/storageKeys';

const loadAuth = () => {
  try {
    const raw = localStorage.getItem(STORAGE_KEYS.AUTH);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
};

const saveAuth = (state) => {
  localStorage.setItem(
    STORAGE_KEYS.AUTH,
    JSON.stringify({
      user: state.user,
      token: state.token,
      isAdmin: state.isAdmin,
      moduleKeys: state.moduleKeys,
    })
  );
};

const saved = loadAuth();

const initialState = {
  isAuthenticated: Boolean(saved?.user),
  user: saved?.user || null,
  token: saved?.token || null,
  // screen access: moduleKeys = null until it is known (old saved sessions), then an array
  isAdmin: Boolean(saved?.isAdmin),
  moduleKeys: Array.isArray(saved?.moduleKeys) ? saved.moduleKeys : null,
};

const authSlice = createSlice({
  name: 'auth',
  initialState,
  reducers: {
    loginSuccess(state, action) {
      const loginData = action.payload || {};
      // access fields are kept apart from the user object
      // eslint-disable-next-line no-unused-vars
      const { isAdmin, moduleKeys, modules, ...user } = loginData.user || loginData;
      const roleId = user.roleId || user.role;

      state.isAuthenticated = true;
      state.user = { ...user, ...(roleId ? { roleId } : {}) };
      state.token = loginData.token || loginData.accessToken || loginData.access_token || null;
      state.isAdmin = Boolean(isAdmin);
      state.moduleKeys = Array.isArray(moduleKeys) ? moduleKeys : null;
      saveAuth(state);
    },
    // fresh access from GET /access/me
    setAccess(state, action) {
      const { isAdmin, moduleKeys } = action.payload || {};
      state.isAdmin = Boolean(isAdmin);
      state.moduleKeys = Array.isArray(moduleKeys) ? moduleKeys : [];
      if (state.isAuthenticated) saveAuth(state);
    },
    // /access/me failed: stop waiting, keep what is known
    accessLoadFailed(state) {
      if (!Array.isArray(state.moduleKeys)) state.moduleKeys = [];
    },
    logout(state) {
      state.isAuthenticated = false;
      state.user = null;
      state.token = null;
      state.isAdmin = false;
      state.moduleKeys = null;
      localStorage.removeItem(STORAGE_KEYS.AUTH);
    },
  },
});

export const { loginSuccess, setAccess, accessLoadFailed, logout } = authSlice.actions;
export default authSlice.reducer;
