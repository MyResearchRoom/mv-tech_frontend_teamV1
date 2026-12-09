
import API from "./api";

const AuthService = {
  login: async (credentials) => {
    const response = await API.post("/auth/login", {
      email: credentials.email,
      password: credentials.password,
      roleId: credentials.roleId,
    });

    return response.data;
  },

  refreshToken: async () => {
    const response = await API.post("/auth/refresh-token");
    return response.data;
  },

  logout: async () => {
    const response = await API.post("/auth/logout");
    return response.data;
  },

  employeeRegistration: async (employee) => {
    const formData = new FormData();

    Object.entries(employee).forEach(([key, value]) => {
      if (key === 'profile') {
        if (value instanceof File && value.size > 0) {
          formData.append('profile', value);
        }
        return;
      }

      if (key === 'documents') {
        (Array.isArray(value) ? value : []).forEach((file) => {
          if (file instanceof File && file.size > 0) {
            formData.append('documents', file);
          }
        });
        return;
      }

      if (value !== undefined && value !== null) {
        formData.append(key, String(value));
      }
    });

    const response = await API.post('/auth/emp-register', formData);

    return response.data;
  },

  getAllEmployees: async (params = {}) => {
    const response = await API.get('/auth/getAllEmployee', {
      params,
    });
    return response.data;
  },

  getEmployeeById: async (id) => {
    const response = await API.get(`/auth/getUserById/${id}`);
    return response.data;
  },

  uploadEmployeeDocuments: async (id, files) => {
    const formData = new FormData();
    files.forEach((file) => formData.append('documents', file));

    const response = await API.post(
      `/auth/addEmployeeDocuments/${id}`,
      formData
    );
    return response.data;
  },

  getEmployeeDocumentById: async (id) => {
    const response = await API.get(`/auth/getEmployeeDocumentById/${id}`);
    return response.data.data;
  },

  deleteEmployeeDocument: async (id) => {
    const response = await API.delete(`/auth/deleteEmployeeDocument/${id}`);
    return response.data;
  },

  editEmployee: async (id, employeeData) => {
    const formData = new FormData();

    Object.entries(employeeData).forEach(([key, value]) => {
      if (key === 'profile') {
        if (value instanceof File && value.size > 0) {
          formData.append('profile', value);
        }
      } else if (value !== undefined && value !== null) {
        formData.append(key, value);
      }
    });

    const response = await API.patch(
      `/auth/editUser/${id}`,
      formData
    );

    return response.data;
  },

  changeEmployeeActiveStatus: async (id) => {
    const response = await API.patch(
      `/auth/changeActiveStatus/${id}`
    );

    return response.data;
  },

  resetEmployeePassword: async (id, newPassword) => {
    const response = await API.patch(
      `/auth/resetEmployeePassword/${encodeURIComponent(id)}`,
      { newPassword }
    );

    return response.data;
  },

  deleteEmployee: async (id) => {
    const response = await API.delete(`/auth/deleteUser/${id}`);
    return response.data;
  },


};



export default AuthService;
