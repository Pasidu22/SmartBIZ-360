const { contextBridge, ipcRenderer } = require('electron')

contextBridge.exposeInMainWorld('api', {
    // Products
    getProducts: () => ipcRenderer.invoke('get-products'),
    addProduct: (product) => ipcRenderer.invoke('add-product', product),
    updateProduct: (product) => ipcRenderer.invoke('update-product', product),
    deleteProduct: (id) => ipcRenderer.invoke('delete-product', id),

    // Sales
    addSale: (sale) => ipcRenderer.invoke('add-sale', sale),
    getSales: () => ipcRenderer.invoke('get-sales'),
    getExpenses: () => ipcRenderer.invoke('get-expenses'),
    addExpense: (expense) => ipcRenderer.invoke('add-expense', expense),
    updateExpense: (id, expense) => ipcRenderer.invoke('update-expense', id, expense),
    deleteExpense: (id) => ipcRenderer.invoke('delete-expense', id),
    printSilent: () => ipcRenderer.invoke('print-silent'),

    // Auth
    getUser: () => ipcRenderer.invoke('get-user'),
    checkUsersExist: () => ipcRenderer.invoke('check-users-exist'), // New API
    registerUser: (user) => ipcRenderer.invoke('register-user', user),
    loginUser: (credentials) => ipcRenderer.invoke('login-user', credentials),
    logoutUser: () => ipcRenderer.invoke('logout-user'),
    voidSale: (saleId, autoRestore, type, reason) => ipcRenderer.invoke('void-sale', saleId, autoRestore, type, reason),

    // Licensing
    getSystemID: () => ipcRenderer.invoke('get-system-id'),
    activateLicense: (key) => ipcRenderer.invoke('activate-license', key),
    checkLicense: () => ipcRenderer.invoke('check-license'),
    startTrial: () => ipcRenderer.invoke('start-trial'),
    // System Maintenance
    backupData: () => ipcRenderer.invoke('backup-data'),
    restoreData: () => ipcRenderer.invoke('restore-data'),

    // Attachments
    saveAttachment: (path) => ipcRenderer.invoke('save-attachment', path),
    openAttachment: (fileName) => ipcRenderer.invoke('open-attachment', fileName),
    selectFile: () => ipcRenderer.invoke('select-file'),
    saveFile: (options) => ipcRenderer.invoke('save-file', options),
    copyToClipboard: (options) => ipcRenderer.invoke('copy-to-clipboard', options),
    openExternal: (url) => ipcRenderer.invoke('open-external', url),
    focusFix: () => ipcRenderer.invoke('focus-fix'),
})
