import API from './api';

const INVENTORY_API = "/inventory";

export const inventoryService = {
  addInventoryItem: (data) =>
    API.post(`${INVENTORY_API}/add`, data),

  getAllInventoryItems: (params = {}) =>
    API.get(`${INVENTORY_API}/getAllInventoryItems`, { params }),

  getInventoryItemById: (id) =>
    API.get(`${INVENTORY_API}/getInventoryItemById/${id}`),

  updateInventoryItem: (id, data) =>
    API.put(`${INVENTORY_API}/edit/${id}`, data),

  changeInventoryItemStatus: (id) =>
    API.patch(`${INVENTORY_API}/changeInventoryItemStatus/${id}`),

  deleteInventoryItem: (id) =>
    API.delete(`${INVENTORY_API}/deleteInventoryItem/${id}`),

  addInventoryStock: (data) =>
    API.post(`${INVENTORY_API}/addInventoryStock`, data),

  getLatestInventoryStock: (params = {}) =>
    API.get(`${INVENTORY_API}/getLatestInventoryStock`, { params }),

  getInventoryStockByItemId: (id, params = {}) =>
    API.get(`${INVENTORY_API}/getInventoryStockByItemId/${id}`, { params }),

  deleteInventoryStockEntry: (id) =>
    API.delete(`${INVENTORY_API}/deleteInventryStockEntry/${id}`),

  deleteInventoryItemPhoto: (photoId) =>
    API.delete(`${INVENTORY_API}/deleteInventoryItemPhoto/${photoId}`),
};

// Pass filters and pagination as params, 
// for example getAllInventoryItems({ page: 1, limit: 10, searchTerm: "bolt" }). 