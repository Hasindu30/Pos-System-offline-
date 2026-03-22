const { contextBridge, ipcRenderer } = require('electron');

contextBridge.exposeInMainWorld('electronAPI', {
  getProducts: () => ipcRenderer.invoke('get-products'),
  addProduct: (product) => ipcRenderer.invoke('add-product', product),
  login: (credentials) => ipcRenderer.invoke('login', credentials),
  completeSale: (saleData) => ipcRenderer.invoke('complete-sale', saleData),
  getStats: () => ipcRenderer.invoke('get-stats'),
  updateProduct: (productData) => ipcRenderer.invoke('update-product', productData),
  deleteProduct: (id) => ipcRenderer.invoke('delete-product', id),
  getTransactions: () => ipcRenderer.invoke('get-transactions'),
  getSettings: () => ipcRenderer.invoke('get-settings'),
  updateSettings: (settingsData) => ipcRenderer.invoke('update-settings', settingsData),
  updateCredentials: (data) => ipcRenderer.invoke('update-credentials', data),
});
