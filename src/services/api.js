
import axios from "axios";
import { STORAGE_KEYS } from "@/constants/storageKeys";
import { NO_SCREEN_ACCESS_EVENT } from "@/constants/accessControl";

const BASE_URL =   import.meta.env.VITE_API_BASE_URL;

const API = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
});

const refreshAPI = axios.create({
  baseURL: BASE_URL,
  withCredentials: true,
});

let isRefreshing = false;
let failedQueue = [];

const processQueue = (error) => {
  failedQueue.forEach(({ resolve, reject }) => {
    if (error) {
      reject(error);
    } else {
      resolve();
    }
  });

  failedQueue = [];
};

API.interceptors.response.use(
  (response) => response,

  async (error) => {
    const originalRequest = error.config;

    // Screen not assigned to this user: MainLayout shows the message and reloads the user's screens
    if (
      error.response?.status === 403 &&
      error.response?.data?.code === "NO_SCREEN_ACCESS"
    ) {
      window.dispatchEvent(
        new CustomEvent(NO_SCREEN_ACCESS_EVENT, {
          detail: { message: error.response.data.message },
        })
      );
      return Promise.reject(error);
    }

    if (
      error.response?.status !== 401 ||
      !originalRequest ||
      originalRequest._retry ||
      originalRequest.url?.includes("/auth/login") ||
      originalRequest.url?.includes("/auth/refresh-token")
    ) {
      return Promise.reject(error);
    }

    originalRequest._retry = true;

    if (isRefreshing) {
      return new Promise((resolve, reject) => {
        failedQueue.push({ resolve, reject });
      }).then(() => API(originalRequest));
    }

    isRefreshing = true;

    try {

      await refreshAPI.post("/auth/refresh-token");

      processQueue(null);

      return API(originalRequest);

    } catch (refreshError) {
      processQueue(refreshError);

      localStorage.removeItem(STORAGE_KEYS.AUTH);
      window.location.replace("/login");

      return Promise.reject(refreshError);

    } finally {
      isRefreshing = false;
    }
  }
);

export default API;
