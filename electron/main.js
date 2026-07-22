const { app, BrowserWindow, ipcMain, dialog } = require('electron')
const path = require('path')
const db = require('./db')
const os = require('os')
const crypto = require('crypto')
const fs = require('fs').promises
const { shell } = require('electron')

function createWindow() {
    const win = new BrowserWindow({
        width: 1200,
        height: 800,
        title: "SmartBIZ 360",
        icon: path.join(__dirname, '../assets/app_icon.png'),
        backgroundColor: '#0a0f1c', // Match app theme to prevent white flicker
        show: false, // Don't show until ready
        webPreferences: {
            nodeIntegration: false,
            contextIsolation: true,
            preload: path.join(__dirname, 'preload.js')
        }
    })

    win.once('ready-to-show', () => {
        win.show();
        win.focus();
        win.maximize();
    });

    // Ensure webContents receives focus whenever Electron window gains focus
    win.on('focus', () => {
        if (win && !win.isDestroyed()) {
            win.webContents.focus();
        }
    });

    const isDev = !app.isPackaged;

    if (process.platform === 'win32') {
        app.setAppUserModelId("com.smartbiz.pos");
    }

    if (isDev) {
        win.loadURL('http://localhost:5173');
        win.webContents.openDevTools();
    } else {
        win.loadFile(path.join(__dirname, '../dist/index.html'));
    }
}

app.whenReady().then(async () => {
    await db.initDB();

    // IPC Handlers
    ipcMain.handle('get-products', () => db.getProducts());
    ipcMain.handle('add-product', (event, product) => db.addProduct(product));
    ipcMain.handle('update-product', (event, product) => db.updateProduct(product));
    ipcMain.handle('delete-product', (event, id) => db.deleteProduct(id));
    ipcMain.handle('add-sale', (event, sale) => db.addSale(sale));
    ipcMain.handle('get-sales', () => db.getSales());
    ipcMain.handle('get-expenses', () => db.getExpenses());
    ipcMain.handle('add-expense', (event, expense) => db.addExpense(expense));
    ipcMain.handle('update-expense', (event, id, expense) => db.updateExpense(id, expense));
    ipcMain.handle('delete-expense', (event, id) => db.deleteExpense(id));

    // Silent Printing
    ipcMain.handle('print-silent', async (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (win) {
            try {
                // Print silently to default printer
                // Note: 'silent: true' prints to default printer without dialog
                await win.webContents.print({ silent: true, printBackground: true });
                return { success: true };
            } catch (error) {
                console.error('Print failed:', error);
                return { success: false, error: error.message };
            }
        }
    });

    // Focus Fix for Electron/Chromium Native Dialogs Focus Lock
    ipcMain.handle('focus-fix', (event) => {
        const win = BrowserWindow.fromWebContents(event.sender);
        if (win) {
            win.blur();
            win.focus();
        }
    });

    // Auth Handlers
    ipcMain.handle('get-user', () => db.getUser());
    ipcMain.handle('check-users-exist', () => db.checkUsersExist()); // New Handler
    ipcMain.handle('register-user', (event, user) => db.registerUser(user));
    ipcMain.handle('login-user', (event, { email, password }) => db.loginUser(email, password));
    ipcMain.handle('logout-user', () => db.logoutUser());
    ipcMain.handle('void-sale', (event, saleId, autoRestore, type, reason) => db.voidSale(saleId, autoRestore, type, reason));

    // Security: Clear session on quit just in case
    app.on('will-quit', () => {
        db.logoutUser();
    });

    // Backup & Restore Handlers
    const fs = require('fs').promises;

    ipcMain.handle('backup-data', async () => {
        try {
            const { filePath } = await dialog.showSaveDialog({
                title: 'Backup Database',
                defaultPath: `smartbiz_backup_${new Date().toISOString().split('T')[0]}.sqlite`,
                filters: [{ name: 'SQLite Database', extensions: ['sqlite'] }]
            });

            if (filePath) {
                const dbPath = path.join(app.getPath('userData'), 'db.sqlite');
                await fs.copyFile(dbPath, filePath);
                return { success: true, path: filePath };
            }
            return { cancelled: true };
        } catch (error) {
            console.error('Backup failed:', error);
            return { success: false, error: error.message };
        }
    });

    // Backup & Restore Handlers
    // ... (rest of backup/restore)

    // Attachment Handlers
    ipcMain.handle('save-attachment', async (event, sourcePath) => {
        try {
            const userDataPath = app.getPath('userData');
            const attachmentsDir = path.join(userDataPath, 'attachments');

            // Create directory if not exists
            const fs = require('fs');
            if (!fs.existsSync(attachmentsDir)) {
                fs.mkdirSync(attachmentsDir, { recursive: true });
            }

            const fileName = `attach_${Date.now()}${path.extname(sourcePath)}`;
            const destPath = path.join(attachmentsDir, fileName);

            await require('fs').promises.copyFile(sourcePath, destPath);
            return { success: true, fileName };
        } catch (error) {
            console.error('Save attachment failed:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('open-attachment', async (event, fileName) => {
        try {
            const userDataPath = app.getPath('userData');
            const filePath = path.join(userDataPath, 'attachments', fileName);
            const { shell } = require('electron');
            await shell.openPath(filePath);
            return { success: true };
        } catch (error) {
            console.error('Open attachment failed:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('select-file', async () => {
        const { filePaths } = await dialog.showOpenDialog({
            title: 'Select Invoice',
            filters: [
                { name: 'Images', extensions: ['jpg', 'png', 'jpeg'] },
                { name: 'PDF', extensions: ['pdf'] }
            ],
            properties: ['openFile']
        });
        return filePaths[0];
    });

    ipcMain.handle('restore-data', async () => {
        try {
            const { filePaths } = await dialog.showOpenDialog({
                title: 'Select Backup File',
                filters: [{ name: 'SQLite Database', extensions: ['sqlite'] }],
                properties: ['openFile']
            });

            if (filePaths && filePaths.length > 0) {
                const sourcePath = filePaths[0];
                const dbPath = path.join(app.getPath('userData'), 'db.sqlite');

                // Simple validation: check if file exists and is not empty
                const stats = await fs.stat(sourcePath);
                if (stats.size === 0) throw new Error("Invalid backup file (empty)");

                // Overwrite current DB
                await fs.copyFile(sourcePath, dbPath);

                // Relaunch app to reload DB connection
                app.relaunch();
                app.exit(0);
                return { success: true };
            }
            return { cancelled: true };
        } catch (error) {
            console.error('Restore failed:', error);
            return { success: false, error: error.message };
        }
    });

    // --- Offline Licensing System ---
    const SECRET_KEY = "smartbiz-360-offline-secure-key-2024"; // Hardcoded secret

    const getSystemID = () => {
        const data = [
            os.hostname(),
            os.platform(),
            os.arch(),
            os.cpus()[0].model,
            os.userInfo().username
        ].join('|');
        // Create a short 16-char hash
        const hash = crypto.createHash('sha256').update(data).digest('hex').substring(0, 16).toUpperCase();
        // Format as XXXX-XXXX-XXXX-XXXX
        return hash.match(/.{1,4}/g).join('-');
    };

    ipcMain.handle('get-system-id', () => {
        const systemId = getSystemID();
        // DEV ONLY: Log the expected key so the user can test activation
        const expectedKeyRaw = crypto.createHmac('sha256', SECRET_KEY).update(systemId).digest('hex').substring(0, 16).toUpperCase();
        const expectedKey = expectedKeyRaw.match(/.{1,4}/g).join('-');
        console.log('---------------------------------------------------');
        console.log('🔑 SYSTEM ID:', systemId);
        console.log('🔓 EXPECTED LICENSE KEY:', expectedKey);
        console.log('---------------------------------------------------');
        return { systemId };
    });

    ipcMain.handle('activate-license', async (event, inputKey) => {
        const systemId = getSystemID();
        // Expected Key = HMAC(SystemID, Secret)
        const expectedKeyRaw = crypto.createHmac('sha256', SECRET_KEY).update(systemId).digest('hex').substring(0, 16).toUpperCase();
        const expectedKey = expectedKeyRaw.match(/.{1,4}/g).join('-');

        if (inputKey === expectedKey) {
            // Save license (clears any trial status)
            const licensePath = path.join(app.getPath('userData'), 'license.json');
            await fs.writeFile(licensePath, JSON.stringify({ authorized: true, systemId, key: inputKey }));
            return { success: true };
        } else {
            return { success: false, error: 'Invalid License Key' };
        }
    });

    ipcMain.handle('start-trial', async () => {
        try {
            const licensePath = path.join(app.getPath('userData'), 'license.json');
            const systemId = getSystemID();

            // Re-read existing to avoid overwriting a real license
            try {
                const data = JSON.parse(await fs.readFile(licensePath, 'utf8'));
                if (data.authorized) return { success: false, error: 'Already authorized' };
            } catch (e) { }

            const trialData = {
                trialStarted: true,
                startDate: new Date().toISOString(),
                systemId
            };

            await fs.writeFile(licensePath, JSON.stringify(trialData));
            return { success: true };
        } catch (e) {
            return { success: false, error: e.message };
        }
    });

    ipcMain.handle('check-license', async () => {
        try {
            const licensePath = path.join(app.getPath('userData'), 'license.json');
            const data = JSON.parse(await fs.readFile(licensePath, 'utf8'));
            const currentSystemId = getSystemID();

            if (data.systemId !== currentSystemId) return { authorized: false };

            // 0. Check for Tampering
            if (data.tampered) {
                return { authorized: false, isTrial: true, tampered: true };
            }

            // 1. Check Permanent License
            if (data.authorized && data.key) {
                return { authorized: true, isTrial: false };
            }

            // 2. Check Trial License
            if (data.trialStarted && data.startDate) {
                const now = new Date();
                const lastChecked = data.lastChecked ? new Date(data.lastChecked) : new Date(data.startDate);

                // Detection: Clock moved backward
                if (now < lastChecked) {
                    data.tampered = true;
                    await fs.writeFile(licensePath, JSON.stringify(data));
                    return { authorized: false, isTrial: true, tampered: true };
                }

                // Update lastChecked to current time (it only moves forward)
                data.lastChecked = now.toISOString();
                await fs.writeFile(licensePath, JSON.stringify(data));

                const startDate = new Date(data.startDate);
                const expiryDate = new Date(startDate.getTime() + (14 * 24 * 60 * 60 * 1000));
                const remainingMs = expiryDate - now;
                const daysLeft = Math.floor(remainingMs / (1000 * 60 * 60 * 24));

                if (remainingMs > 0) {
                    return { authorized: true, isTrial: true, daysLeft, remainingMs };
                } else {
                    return { authorized: false, isTrial: true, expired: true };
                }
            }
        } catch (e) {
            // No license found or invalid
        }
        return { authorized: false };
    });

    // File Operations
    ipcMain.handle('save-file', async (event, { content, fileName, mimeType }) => {
        try {
            const ext = path.extname(fileName).toLowerCase().slice(1);
            const { filePath } = await dialog.showSaveDialog({
                title: 'Save File',
                defaultPath: fileName,
                filters: [
                    { name: mimeType, extensions: [ext] }
                ]
            });

            if (filePath) {
                // Handle different content types (Buffer for PDF/Binary, String for CSV/JSON)
                if (typeof content === 'string' && content.startsWith('data:')) {
                    const base64Data = content.split(',')[1];
                    await fs.writeFile(filePath, Buffer.from(base64Data, 'base64'));
                } else if (content instanceof Uint8Array || Buffer.isBuffer(content)) {
                    await fs.writeFile(filePath, content);
                } else {
                    await fs.writeFile(filePath, content, 'utf8');
                }
                return { success: true, path: filePath };
            }
            return { cancelled: true };
        } catch (error) {
            console.error('File save failed:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('copy-to-clipboard', async (event, { content, fileName }) => {
        try {
            const fsSync = require('fs');
            const os = require('os');
            // Use system temp dir which is more "public" and accessible to sandboxed apps
            const tempDir = path.join(os.tmpdir(), 'smartbiz_exports');

            if (!fsSync.existsSync(tempDir)) {
                fsSync.mkdirSync(tempDir, { recursive: true });
            }

            // Sanitize filename and ensure .pdf extension
            let safeFileName = fileName.replace(/[#%]/g, '_');
            if (!safeFileName.toLowerCase().endsWith('.pdf')) {
                safeFileName += '.pdf';
            }

            const tempPath = path.resolve(path.join(tempDir, safeFileName));
            const winPath = path.win32.normalize(tempPath); // Ensure backslashes for Windows

            // Use synchronous write to ensure file is strictly on disk
            if (typeof content === 'string' && content.startsWith('data:')) {
                const base64Data = content.split(',')[1];
                fsSync.writeFileSync(winPath, Buffer.from(base64Data, 'base64'));
            } else if (content instanceof Uint8Array || Buffer.isBuffer(content)) {
                fsSync.writeFileSync(winPath, content);
            } else {
                fsSync.writeFileSync(winPath, content, 'utf8');
            }

            const { clipboard } = require('electron');
            const { exec } = require('child_process');

            // CRITICAL: On Windows, use PowerShell to copy the file to the clipboard.
            // This ensures it has the CF_HDROP format which WhatsApp and other apps require.
            if (process.platform === 'win32') {
                const escapedPath = winPath.replace(/'/g, "''");
                const command = `powershell -Command "Set-Clipboard -Path '${escapedPath}'"`;

                return new Promise((resolve) => {
                    exec(command, (error) => {
                        if (error) {
                            console.error('PowerShell clipboard copy failed:', error);
                            // Fallback to standard Electron copy if PowerShell fails
                            clipboard.clear();
                            clipboard.write({ filenames: [winPath] });
                            resolve({ success: true, path: winPath, fallback: true });
                        } else {
                            console.log('PowerShell copy successful:', winPath);
                            resolve({ success: true, path: winPath });
                        }
                    });
                });
            } else {
                // Non-Windows fallback
                clipboard.clear();
                clipboard.write({ filenames: [winPath] });
                return { success: true, path: winPath };
            }
        } catch (error) {
            console.error('Copy to clipboard failed:', error);
            return { success: false, error: error.message };
        }
    });

    ipcMain.handle('open-external', async (event, url) => {
        try {
            await shell.openExternal(url);
            return { success: true };
        } catch (error) {
            console.error('Open external failed:', error);
            return { success: false, error: error.message };
        }
    });

    createWindow()

    app.on('activate', () => {
        if (BrowserWindow.getAllWindows().length === 0) {
            createWindow()
        }
    })
})

app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
        app.quit()
    }
})
