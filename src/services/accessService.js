import API from './api';

const ACCESS_API = '/access';

// Screen (sidebar tab) access control
const AccessService = {
  // logged-in user's screens: { isAdmin, modules: [{ key, name, path }], moduleKeys: [] }
  getMyAccess: async () => {
    const response = await API.get(`${ACCESS_API}/me`);
    return response.data;
  },

  // admin: every assignable screen
  getModules: async () => {
    const response = await API.get(`${ACCESS_API}/modules`);
    return response.data;
  },

  // admin: one employee's checklist: { user, isAdmin, modules: [{ ...module, assigned }], moduleKeys }
  getUserAccess: async (userId) => {
    const response = await API.get(`${ACCESS_API}/user/${encodeURIComponent(userId)}`);
    return response.data;
  },

  // admin: save the ticked screens (replaces the old ones)
  saveUserAccess: async (userId, moduleKeys) => {
    const response = await API.put(`${ACCESS_API}/user/${encodeURIComponent(userId)}`, {
      moduleKeys,
    });
    return response.data;
  },
};

export default AccessService;
