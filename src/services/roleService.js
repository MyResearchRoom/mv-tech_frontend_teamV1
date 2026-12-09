import API from "./api";

const RoleService = {
  // Returns [{ id, name, createdAt, updatedAt }]
  // Public (no login needed): [{ id, name }] for the login page dropdown
  getLoginRoles: async () => {
    const response = await API.get("/roles/loginRoles");
    return response.data;
  },

  getAllRoles: async (params = {}) => {
    const response = await API.get("/roles/getAllRoles", {
      params: { limit: "all", ...params },
    });
    return response.data;
  },

  getRoleById: async (id) => {
    const response = await API.get(`/roles/getRoleById/${id}`);
    return response.data;
  },

  // Backend saves the name in capitals with underscores: "site engineer" -> "SITE_ENGINEER"
  addRole: async (name) => {
    const response = await API.post("/roles/add", { name });
    return response.data;
  },

  // PUT /roles/editRole/:id → { data: { id, name } }. Built-in roles (ADMIN, ...) can't be renamed (403).
  updateRole: async (id, name) => {
    const response = await API.put(`/roles/editRole/${id}`, { name });
    return response.data;
  },

  deleteRole: async (id) => {
    const response = await API.delete(`/roles/deleteRole/${id}`);
    return response.data;
  },
};

export default RoleService;