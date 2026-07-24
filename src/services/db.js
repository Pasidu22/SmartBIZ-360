import PouchDB from 'pouchdb';
import PouchDBFind from 'pouchdb-find';
import PouchDBUpsert from 'pouchdb-upsert';
import { getDeviceId } from './nativeService';

PouchDB.plugin(PouchDBFind);
PouchDB.plugin(PouchDBUpsert);

const db = new PouchDB('smartbiz_local');

let syncHandler = null;

export const setupRemoteSync = async (remoteUrl, onUpdate = null) => {
    try {
        if (syncHandler) {
            syncHandler.cancel();
            syncHandler = null;
        }

        if (!remoteUrl) return false;

        const remoteDB = new PouchDB(remoteUrl);
        
        syncHandler = db.sync(remoteDB, {
            live: true,
            retry: true
        }).on('change', function (info) {
            if (onUpdate) onUpdate('change', info);
        }).on('paused', function (err) {
            if (onUpdate) onUpdate('paused', err);
        }).on('active', function () {
            if (onUpdate) onUpdate('active');
        }).on('denied', function (err) {
            if (onUpdate) onUpdate('denied', err);
        }).on('error', function (err) {
            if (onUpdate) onUpdate('error', err);
        });

        // Save URL so it starts automatically next time
        await db.upsert('config_syncUrl', (doc) => ({ ...doc, value: remoteUrl }));
        
        return true;
    } catch (e) {
        console.error("Sync setup failed", e);
        return false;
    }
};

// Auto-start sync if configured
db.get('config_syncUrl').then(doc => {
    if (doc.value) {
        setupRemoteSync(doc.value);
    }
}).catch(() => {});

// Initialize indexes
db.createIndex({
    index: {
        fields: ['type', 'timestamp']
    }
}).catch(err => console.error("Index creation failed", err));

db.createIndex({
    index: {
        fields: ['type']
    }
}).catch(err => console.error("Index creation failed", err));

// Global change listener for local updates
db.changes({
    since: 'now',
    live: true,
    include_docs: true
}).on('change', (change) => {
    // Only broadcast if it's a local change (sync changes are handled in syncManager)
    if (!change.doc._id.startsWith('_design/')) {
        window.dispatchEvent(new CustomEvent('db-change', { detail: change }));
    }
});

// Helper for bulk mapping types
const mapType = (docs, type) => docs.filter(d => d.type === type);

// ==========================================
// Product Functions
// ==========================================

export const getProducts = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'product_',
            endkey: 'product_\uffff'
        });
        return result.rows.map(r => r.doc);
    } catch (e) {
        console.error("getProducts failed", e);
        return [];
    }
};

export const addProduct = async (product) => {
    const id = Date.now().toString();
    const doc = {
        _id: `product_${id}`,
        type: 'product',
        ...product,
        id, // Keep original ID field for compatibility
        trackStock: product.trackStock ? 1 : 0
    };
    return await db.put(doc);
};

export const bulkAddProducts = async (productsList) => {
    const docs = productsList.map((product, index) => {
        const id = (Date.now() + index).toString();
        return {
            _id: `product_${id}`,
            type: 'product',
            ...product,
            id,
            trackStock: product.trackStock ? 1 : 0
        };
    });
    return await db.bulkDocs(docs);
};

export const updateProduct = async (product) => {
    return await db.upsert(`product_${product.id}`, (doc) => {
        return { ...doc, ...product, trackStock: product.trackStock ? 1 : 0 };
    });
};

export const deleteProduct = async (id) => {
    const doc = await db.get(`product_${id}`);
    return await db.remove(doc);
};

// ==========================================
// Sales Functions
// ==========================================

export const addSale = async (sale) => {
    if (window.api) {
        return await window.api.addSale(sale);
    }
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 7);
    const doc = {
        _id: `sale_${id}`,
        type: 'sale',
        ...sale,
        id,
        timestamp: sale.timestamp || new Date().toISOString()
    };
    return await db.put(doc);
};

export const getSales = async () => {
    if (window.api) {
        return await window.api.getSales();
    }
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'sale_',
            endkey: 'sale_\uffff'
        });
        return result.rows
            .map(r => r.doc)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } catch (e) {
        console.error("getSales failed", e);
        return [];
    }
};

// ==========================================
// Expense Functions
// ==========================================

export const getExpenses = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'expense_',
            endkey: 'expense_\uffff'
        });
        return result.rows
            .map(r => r.doc)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } catch (e) {
        console.error("getExpenses failed", e);
        return [];
    }
};

export const addExpense = async (expense) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 7);
    const doc = {
        _id: `expense_${id}`,
        type: 'expense',
        ...expense,
        id,
        timestamp: expense.timestamp || new Date().toISOString()
    };
    return await db.put(doc);
};

export const updateExpense = async (id, expense) => {
    return await db.upsert(`expense_${id}`, (doc) => {
        return { ...doc, ...expense };
    });
};

export const deleteExpense = async (id) => {
    const doc = await db.get(`expense_${id}`);
    return await db.remove(doc);
};

export const bulkAddSales = async (sales) => {
    const docs = sales.map(s => {
        const id = 'IMP-' + Date.now().toString() + Math.random().toString(36).substring(2, 9);
        return {
            _id: `sale_${id}`,
            type: 'sale',
            ...s,
            id,
            timestamp: s.timestamp || new Date().toISOString()
        };
    });
    return await db.bulkDocs(docs);
};

export const bulkAddExpenses = async (expenses) => {
    const docs = expenses.map(e => {
        const id = 'IMP-' + Date.now().toString() + Math.random().toString(36).substring(2, 9);
        return {
            _id: `expense_${id}`,
            type: 'expense',
            ...e,
            id,
            timestamp: e.timestamp || new Date().toISOString()
        };
    });
    return await db.bulkDocs(docs);
};

// ==========================================
// Recurring Expense Functions
// ==========================================

export const getRecurringExpenses = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'recurring_expense_',
            endkey: 'recurring_expense_\uffff'
        });
        return result.rows.map(r => r.doc);
    } catch (e) {
        console.error("getRecurringExpenses failed", e);
        return [];
    }
};

export const addRecurringExpense = async (recurring) => {
    const id = Date.now().toString();
    const doc = {
        _id: `recurring_expense_${id}`,
        type: 'recurring_expense',
        ...recurring,
        id
    };
    return await db.put(doc);
};

export const updateRecurringExpense = async (id, recurring) => {
    return await db.upsert(`recurring_expense_${id}`, (doc) => {
        return { ...doc, ...recurring };
    });
};

export const deleteRecurringExpense = async (id) => {
    const doc = await db.get(`recurring_expense_${id}`);
    return await db.remove(doc);
};


// ==========================================
// Entity (Vendor/Employee) Functions
// ==========================================

export const getEntities = async (type) => {
    try {
        const result = await db.find({
            selector: { type: type }
        });
        return result.docs;
    } catch (e) {
        console.error(`getEntities failed for ${type}`, e);
        return [];
    }
};

export const addEntity = async (type, name) => {
    const id = Date.now().toString();
    const doc = {
        _id: `${type}_${id}`,
        type: type,
        name: name,
        id,
        timestamp: new Date().toISOString()
    };
    return await db.put(doc);
};

export const deleteEntity = async (id) => {
    const doc = await db.get(id);
    return await db.remove(doc);
};
// ==========================================
// Customer Management Functions
// ==========================================

export const getCustomers = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'customer_',
            endkey: 'customer_\uffff'
        });
        return result.rows.map(r => r.doc);
    } catch (e) {
        console.error("getCustomers failed", e);
        return [];
    }
};

export const addCustomer = async (customer) => {
    const id = Date.now().toString();
    const doc = {
        _id: `customer_${id}`,
        type: 'customer',
        ...customer,
        id,
        creditBalance: customer.creditBalance || 0,
        timestamp: new Date().toISOString()
    };
    return await db.put(doc);
};

export const updateCustomer = async (customer) => {
    return await db.upsert(`customer_${customer.id}`, (doc) => {
        return { ...doc, ...customer };
    });
};

export const deleteCustomer = async (id) => {
    const doc = await db.get(`customer_${id}`);
    return await db.remove(doc);
};

// ==========================================
// Credit Transaction Functions (Payments/Returns)
// ==========================================

export const addCreditPayment = async (customerId, payment) => {
    const id = Date.now().toString();
    const doc = {
        _id: `credit_txn_${id}`,
        type: 'credit_txn',
        customerId,
        ...payment,
        id,
        timestamp: payment.timestamp || new Date().toISOString()
    };

    // Update customer balance
    await db.upsert(`customer_${customerId}`, (custDoc) => {
        const currentBalance = parseFloat(custDoc.creditBalance || 0);
        const paymentAmount = parseFloat(payment.amount || 0);
        return { ...custDoc, creditBalance: currentBalance - paymentAmount };
    });

    return await db.put(doc);
};

export const addCreditSale = async (customerId, saleData) => {
    // 1. Add the sale normally
    const saleResult = await addSale(saleData);
    
    // 2. Record the credit transaction (Debt)
    const id = Date.now().toString();
    const saleId = (saleResult && saleResult.id) ? saleResult.id : (saleData.id || id);
    const txnDoc = {
        _id: `credit_txn_${id}`,
        type: 'credit_txn',
        customerId,
        amount: -parseFloat(saleData.total || 0), // Negative internally to distinguish from payment in some systems, but let's keep it simple
        note: `Sale #${saleId.slice(-6)}`,
        id,
        saleId: saleId,
        timestamp: saleData.timestamp || new Date().toISOString()
    };
    
    // Update customer balance (Increase debt)
    await db.upsert(`customer_${customerId}`, (custDoc) => {
        const currentBalance = parseFloat(custDoc.creditBalance || 0);
        const saleAmount = parseFloat(saleData.total || 0);
        return { ...custDoc, creditBalance: currentBalance + saleAmount };
    });

    return await db.put(txnDoc);
};

export const getCreditTransactions = async (customerId) => {
    try {
        const result = await db.find({
            selector: {
                type: 'credit_txn',
                customerId: customerId
            }
        });
        return result.docs.sort((a,b) => new Date(b.timestamp) - new Date(a.timestamp));
    } catch (e) {
        console.error("getCreditTransactions failed", e);
        return [];
    }
};

// ==========================================
// Auth & User Functions
// ==========================================

export const getUser = async () => {
    try {
        const doc = await db.get('config_activeUser');
        return doc.value;
    } catch (e) {
        return null;
    }
};

export const loginUser = async (identifier, password) => {
    const result = await db.find({
        selector: {
            type: 'user',
            $or: [
                { email: identifier },
                { username: identifier }
            ],
            password: password
        }
    });

    if (result.docs.length > 0) {
        const user = result.docs[0];
        await db.upsert('config_activeUser', (doc) => {
            return { ...doc, value: user };
        });
        return user;
    }
    return null;
};

export const logoutUser = async () => {
    try {
        // Clear active user
        try {
            const userDoc = await db.get('config_activeUser');
            await db.remove(userDoc);
        } catch (e) { }

        // Clear session preference
        try {
            const sessionDoc = await db.get('config_session');
            await db.remove(sessionDoc);
        } catch (e) { }

        return true;
    } catch (e) {
        return false;
    }
};

export const resetUserPassword = async (newPassword) => {
    try {
        const result = await db.find({
            selector: { type: 'user' }
        });

        if (result.docs.length > 0) {
            const user = result.docs[0]; // Assuming single user for offline POS
            user.password = newPassword;
            await db.put(user);
            return true;
        }
        return false;
    } catch (error) {
        console.error("Password reset failed:", error);
        return false;
    }
};

export const getAllUsers = async () => {
    try {
        const result = await db.find({ selector: { type: 'user' } });
        return result.docs;
    } catch (e) {
        return [];
    }
};

export const addUser = async (userData) => {
    const id = Date.now().toString();
    const doc = {
        _id: `user_${id}`,
        type: 'user',
        ...userData,
        id,
        timestamp: new Date().toISOString()
    };
    await db.put(doc);
    return doc;
};

export const updateUser = async (user) => {
    return await db.upsert(`user_${user.id}`, (doc) => {
        return { ...doc, ...user };
    });
};

export const deleteUser = async (id) => {
    try {
        const doc = await db.get(`user_${id}`);
        // Cannot delete admin if they are the only admin
        if (doc.role === 'Admin') {
            const allUsers = await getAllUsers();
            const admins = allUsers.filter(u => u.role === 'Admin');
            if (admins.length <= 1) throw new Error("Cannot delete the last admin.");
        }
        return await db.remove(doc);
    } catch (e) {
        throw e;
    }
};


// ==========================================
// Settings & Configuration
// ==========================================

export const getSettings = async (key) => {
    try {
        const doc = await db.get(`config_${key}`);
        return doc.value;
    } catch (e) {
        return null;
    }
};

export const saveSettings = async (key, value) => {
    return await db.upsert(`config_${key}`, (doc) => {
        return { ...doc, value };
    });
};

// ==========================================
// AI Usage & Billing Functions
// ==========================================

export const logAiUsage = async (action, details = {}) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 7);
    const doc = {
        _id: `ai_usage_${id}`,
        type: 'ai_usage',
        action, // 'image_gen' or 'text_gen'
        model: details.model || 'unknown',
        timestamp: new Date().toISOString(),
        ...details
    };
    return await db.put(doc);
};

export const getAiUsageSummary = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'ai_usage_',
            endkey: 'ai_usage_\uffff'
        });
        
        const logs = result.rows.map(r => r.doc);
        const counts = {
            image_gen: logs.filter(l => l.action === 'image_gen').length,
            text_gen: logs.filter(l => l.action === 'text_gen').length
        };

        // Pricing logic (Reseller Model: Base Cost + 200% Markup)
        const pricing = {
            image_price: 45, // (Base 15 + 30 markup)
            text_price: 3    // (Base 1 + 2 markup)
        };

        return {
            counts,
            totalBill: (counts.image_gen * pricing.image_price) + (counts.text_gen * pricing.text_price),
            pricing
        };
    } catch (e) {
        console.error("getAiUsageSummary failed", e);
        return { counts: { image_gen: 0, text_gen: 0 }, totalBill: 0 };
    }
};

export const resetAiUsage = async () => {
    try {
        const result = await db.allDocs({
            startkey: 'ai_usage_',
            endkey: 'ai_usage_\uffff'
        });
        
        const docsToDelete = result.rows.map(r => ({
            _id: r.id,
            _rev: r.value.rev,
            _deleted: true
        }));
        
        return await db.bulkDocs(docsToDelete);
    } catch (e) {
        console.error("resetAiUsage failed", e);
    }
};

// ==========================================
// ==========================================
// Licensing (Mobile & PC Unified)
// ==========================================
import * as security from './securityService';

export const checkLicense = async () => {
    // 1. Prioritize Electron (PC) Bridge
    if (window.api) return await window.api.checkLicense();

    // 2. Mobile/Browser Logic (PouchDB-based)
    try {
        const data = await getSettings('license');
        if (!data) return { authorized: false };

        const { systemId: currentSystemId } = await getSystemID();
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
                await saveSettings('license', data);
                return { authorized: false, isTrial: true, tampered: true };
            }

            // Update lastChecked to current time
            data.lastChecked = now.toISOString();
            await saveSettings('license', data);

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
        console.error("License check failed", e);
    }
    return { authorized: false };
};

export const getSystemID = async () => {
    if (window.api) return await window.api.getSystemID();

    // For Mobile: Use Device ID hashed into our 16-char format
    const rawId = await getDeviceId();
    const systemId = await security.formatSystemId(rawId);
    return { systemId };
};

export const activateLicense = async (inputKey) => {
    if (window.api) return await window.api.activateLicense(inputKey);

    const { systemId } = await getSystemID();
    const expectedKey = await security.generateLicenseKey(systemId);

    if (inputKey === expectedKey) {
        await saveSettings('license', {
            authorized: true,
            systemId,
            key: inputKey
        });
        return { success: true };
    } else {
        return { success: false, error: 'Invalid License Key' };
    }
};

export const startTrial = async () => {
    if (window.api) return await window.api.startTrial();

    try {
        const existing = await getSettings('license');
        if (existing && existing.authorized) return { success: false, error: 'Already authorized' };

        const { systemId } = await getSystemID();
        const trialData = {
            trialStarted: true,
            startDate: new Date().toISOString(),
            systemId
        };

        await saveSettings('license', trialData);
        return { success: true };
    } catch (e) {
        return { success: false, error: e.message };
    }
};

// ==========================================
// Void Sale
// ==========================================

export const voidSale = async (saleId, autoRestore, type, reason) => {
    try {
        const saleDoc = await db.get(`sale_${saleId}`);
        const missingItems = [];
        const updateTasks = [];
        let stockRestored = false;

        // 1. Check product existence and prepare updates
        for (const item of saleDoc.items) {
            try {
                const productDoc = await db.get(`product_${item.id}`);
                // Restore stock if tracking is enabled
                if (!!productDoc.trackStock) {
                    updateTasks.push({
                        id: `product_${item.id}`,
                        update: (doc) => ({ ...doc, stock: (doc.stock || 0) + item.quantity })
                    });
                    stockRestored = true;
                }
            } catch (e) {
                if (e.status === 404) {
                    missingItems.push(item.name);
                    if (autoRestore) {
                        // Recreate the product if autoRestore is true
                        updateTasks.push({
                            id: `product_${item.id}`,
                            isNew: true,
                            data: {
                                _id: `product_${item.id}`,
                                type: 'product',
                                id: item.id,
                                name: item.name,
                                price: item.price,
                                cost: item.cost || 0,
                                stock: item.quantity,
                                category: 'Restored',
                                trackStock: 1
                            }
                        });
                        stockRestored = true;
                    }
                } else {
                    throw e;
                }
            }
        }

        // 2. If not auto-restoring and items are missing, stop and report
        if (!autoRestore && missingItems.length > 0) {
            return { success: false, error: 'missing_products', missingItems };
        }

        // 3. Perform all updates
        for (const task of updateTasks) {
            if (task.isNew) {
                await db.put(task.data);
            } else {
                await db.upsert(task.id, task.update);
            }
        }

        // 4. Update the sale status
        await db.upsert(`sale_${saleId}`, (doc) => {
            return {
                ...doc,
                status: type === 'credit' ? 'credit_note' : 'voided',
                voidReason: reason,
                voidedAt: new Date().toISOString()
            };
        });

        return { success: true, stockRestored };
    } catch (e) {
        console.error("voidSale failed", e);
        return { success: false, error: e.message };
    }
};

// ==========================================
// Backup & Restore Logic
// ==========================================

export const exportData = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            attachments: true
        });

        // Filter out design documents and return raw docs
        const docs = result.rows
            .map(r => r.doc)
            .filter(doc => !doc._id.startsWith('_design/'));

        return {
            success: true,
            data: JSON.stringify({
                version: "1.0.0",
                timestamp: new Date().toISOString(),
                documents: docs
            }, null, 2)
        };
    } catch (e) {
        console.error("Export failed", e);
        return { success: false, error: e.message };
    }
};

export const importData = async (jsonData) => {
    try {
        const backup = JSON.parse(jsonData);
        if (!backup.documents || !Array.isArray(backup.documents)) {
            throw new Error("Invalid backup format");
        }

        // For each doc, strip _rev to allow overwriting/clean import
        const docsToImport = backup.documents.map(doc => {
            const { _rev, ...cleanDoc } = doc;
            return cleanDoc;
        });

        // Bulk docs with new_edits: true will overwrite or create
        const result = await db.bulkDocs(docsToImport);

        // Re-run indexes just in case
        await db.createIndex({ index: { fields: ['type', 'timestamp'] } });
        await db.createIndex({ index: { fields: ['type'] } });

        // Trigger UI refresh
        window.dispatchEvent(new CustomEvent('db-change', { detail: { type: 'restore' } }));

        return { success: true, count: result.length };
    } catch (e) {
        console.error("Import failed", e);
        return { success: false, error: e.message };
    }
};

// ==========================================
// Manufacturing (BOM & Production Runs)
// ==========================================

export const getBOMs = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'bom_',
            endkey: 'bom_\uffff'
        });
        return result.rows.map(r => r.doc);
    } catch (e) {
        console.error("getBOMs failed", e);
        return [];
    }
};

export const addBOM = async (bom) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 7);
    const doc = {
        _id: `bom_${id}`,
        type: 'bom',
        ...bom,
        id,
        timestamp: new Date().toISOString()
    };
    return await db.put(doc);
};

export const updateBOM = async (id, bomData) => {
    return await db.upsert(`bom_${id}`, (doc) => {
        return { ...doc, ...bomData };
    });
};

export const deleteBOM = async (id) => {
    const doc = await db.get(`bom_${id}`);
    return await db.remove(doc);
};

export const getAiChatSession = async (dateStr) => {
    try {
        return await db.get(`ai_chat_session_${dateStr}`);
    } catch (e) {
        return null;
    }
};

export const saveAiChatSession = async (dateStr, messages) => {
    try {
        return await db.upsert(`ai_chat_session_${dateStr}`, (doc) => {
            return {
                ...doc,
                type: 'ai_chat_session',
                date: dateStr,
                messages: messages,
                timestamp: new Date().toISOString()
            };
        });
    } catch (e) {
        console.error("saveAiChatSession failed", e);
        return null;
    }
};

export const getAiChatSessionsList = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'ai_chat_session_',
            endkey: 'ai_chat_session_\uffff'
        });
        return result.rows
            .map(r => r.doc)
            .sort((a, b) => new Date(b.date) - new Date(a.date));
    } catch (e) {
        console.error("getAiChatSessionsList failed", e);
        return [];
    }
};

export const getProductionRuns = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'production_run_',
            endkey: 'production_run_\uffff'
        });
        return result.rows
            .map(r => r.doc)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } catch (e) {
        console.error("getProductionRuns failed", e);
        return [];
    }
};

export const executeProductionRun = async (bomId, quantityToProduce, status = 'completed') => {
    try {
        const bomDoc = await db.get(`bom_${bomId}`);
        const updateTasks = [];

        // Calculate needed quantities with wastage
        const materialDetails = bomDoc.materials.map(m => {
            const wastageMultiplier = 1 + (parseFloat(m.wastagePercent || 0) / 100);
            return {
                ...m,
                qtyNeeded: m.qty * quantityToProduce * wastageMultiplier
            };
        });

        // 1. If completed or planned, check and perform stock changes
        if (status === 'completed') {
            // Deduct raw materials and add finished good
            for (const material of materialDetails) {
                try {
                    const productDoc = await db.get(`product_${material.id}`);
                    if (!!productDoc.trackStock) {
                        updateTasks.push({
                            id: `product_${material.id}`,
                            update: (doc) => ({ 
                                ...doc, 
                                stock: (doc.stock || 0) - material.qtyNeeded 
                            })
                        });
                    }
                } catch (e) {
                    console.warn(`Material product_${material.id} not found during production.`);
                }
            }

            try {
                const finishedGoodDoc = await db.get(`product_${bomDoc.productId}`);
                if (!!finishedGoodDoc.trackStock) {
                    updateTasks.push({
                        id: `product_${bomDoc.productId}`,
                        update: (doc) => {
                            const currentStock = parseFloat(doc.stock || 0);
                            const currentCost = parseFloat(doc.cost || 0);
                            const newQty = parseFloat(quantityToProduce);
                            const newUnitCost = parseFloat(bomDoc.totalCost || 0);
                            
                            let calculatedCost = newUnitCost;
                            if (currentStock > 0) {
                                calculatedCost = ((currentStock * currentCost) + (newQty * newUnitCost)) / (currentStock + newQty);
                            }
                            
                            return { 
                                ...doc, 
                                stock: currentStock + newQty,
                                cost: parseFloat(calculatedCost.toFixed(2))
                            };
                        }
                    });
                }
            } catch (e) {
                console.warn(`Finished good product_${bomDoc.productId} not found.`);
            }
        } else if (status === 'planned') {
            // Reserve raw materials stock
            for (const material of materialDetails) {
                try {
                    const productDoc = await db.get(`product_${material.id}`);
                    if (!!productDoc.trackStock) {
                        updateTasks.push({
                            id: `product_${material.id}`,
                            update: (doc) => ({ 
                                ...doc, 
                                reservedStock: (doc.reservedStock || 0) + material.qtyNeeded 
                            })
                        });
                    }
                } catch (e) {
                    console.warn(`Material product_${material.id} not found during planning.`);
                }
            }
        }

        // Execute all product stock updates
        for (const task of updateTasks) {
            await db.upsert(task.id, task.update);
        }

        // 2. Save production run record
        const runId = Date.now().toString() + Math.random().toString(36).substring(2, 7);
        const runDoc = {
            _id: `production_run_${runId}`,
            type: 'production_run',
            id: runId,
            bomId: bomId,
            bomName: bomDoc.name || 'Unknown BOM',
            productId: bomDoc.productId,
            productName: bomDoc.productName,
            quantityProduced: quantityToProduce,
            totalCost: (bomDoc.totalCost || 0) * quantityToProduce,
            status: status.toUpperCase(), // 'PLANNED' or 'COMPLETED'
            timestamp: new Date().toISOString(),
            materialsUsed: materialDetails.map(m => ({ id: m.id, name: m.name, qty: m.qtyNeeded }))
        };
        await db.put(runDoc);

        return { success: true, runId };
    } catch (e) {
        console.error("executeProductionRun failed", e);
        return { success: false, error: e.message };
    }
};

export const updateProductionRunStatus = async (runId, newStatus) => {
    try {
        const runDoc = await db.get(`production_run_${runId}`);
        if (runDoc.status === newStatus.toUpperCase()) {
            return { success: true }; // No change
        }

        const bomDoc = await db.get(`bom_${runDoc.bomId}`);
        const updateTasks = [];

        // Calculate needed quantities with wastage
        const materialDetails = bomDoc.materials.map(m => {
            const wastageMultiplier = 1 + (parseFloat(m.wastagePercent || 0) / 100);
            return {
                ...m,
                qtyNeeded: m.qty * runDoc.quantityProduced * wastageMultiplier
            };
        });

        if (runDoc.status === 'PLANNED') {
            if (newStatus.toUpperCase() === 'COMPLETED') {
                // Deduct stock and release reserved stock
                for (const material of materialDetails) {
                    try {
                        const productDoc = await db.get(`product_${material.id}`);
                        if (!!productDoc.trackStock) {
                            updateTasks.push({
                                id: `product_${material.id}`,
                                update: (doc) => ({
                                    ...doc,
                                    stock: (doc.stock || 0) - material.qtyNeeded,
                                    reservedStock: Math.max(0, (doc.reservedStock || 0) - material.qtyNeeded)
                                })
                            });
                        }
                    } catch (e) {
                        console.warn(`Material product_${material.id} not found during completion.`);
                    }
                }

                // Add finished good
                try {
                    const finishedGoodDoc = await db.get(`product_${bomDoc.productId}`);
                    if (!!finishedGoodDoc.trackStock) {
                        updateTasks.push({
                            id: `product_${bomDoc.productId}`,
                            update: (doc) => {
                                const currentStock = parseFloat(doc.stock || 0);
                                const currentCost = parseFloat(doc.cost || 0);
                                const newQty = parseFloat(runDoc.quantityProduced);
                                const newUnitCost = parseFloat(bomDoc.totalCost || 0);
                                
                                let calculatedCost = newUnitCost;
                                if (currentStock > 0) {
                                    calculatedCost = ((currentStock * currentCost) + (newQty * newUnitCost)) / (currentStock + newQty);
                                }
                                
                                return { 
                                    ...doc, 
                                    stock: currentStock + newQty,
                                    cost: parseFloat(calculatedCost.toFixed(2))
                                };
                            }
                        });
                    }
                } catch (e) {
                    console.warn(`Finished good product_${bomDoc.productId} not found.`);
                }
            } else if (newStatus.toUpperCase() === 'CANCELLED') {
                // Release reserved stock without deducting actual stock
                for (const material of materialDetails) {
                    try {
                        const productDoc = await db.get(`product_${material.id}`);
                        if (!!productDoc.trackStock) {
                            updateTasks.push({
                                id: `product_${material.id}`,
                                update: (doc) => ({
                                    ...doc,
                                    reservedStock: Math.max(0, (doc.reservedStock || 0) - material.qtyNeeded)
                                })
                            });
                        }
                    } catch (e) {
                        console.warn(`Material product_${material.id} not found during cancellation.`);
                    }
                }
            }
        }

        // Execute all product stock updates
        for (const task of updateTasks) {
            await db.upsert(task.id, task.update);
        }

        // Update run doc status
        runDoc.status = newStatus.toUpperCase();
        runDoc.updatedAt = new Date().toISOString();
        await db.put(runDoc);

        return { success: true };
    } catch (e) {
        console.error("updateProductionRunStatus failed", e);
        return { success: false, error: e.message };
    }
};
// ==========================================
// Procurement (Suppliers & Purchase Orders)
// ==========================================

export const getSuppliers = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'supplier_',
            endkey: 'supplier_\uffff'
        });
        return result.rows.map(r => r.doc).filter(doc => doc.type === 'supplier');
    } catch (e) {
        console.error("getSuppliers failed", e);
        return [];
    }
};

export const addSupplier = async (supplier) => {
    const id = Date.now().toString();
    const doc = {
        _id: `supplier_${id}`,
        type: 'supplier',
        ...supplier,
        id
    };
    return await db.put(doc);
};

export const updateSupplier = async (supplier) => {
    const id = supplier.id || (supplier._id ? supplier._id.replace('supplier_', '') : '');
    return await db.upsert(`supplier_${id}`, (doc) => {
        return { ...doc, ...supplier, id };
    });
};

export const deleteSupplier = async (id) => {
    const docId = id.startsWith('supplier_') ? id : `supplier_${id}`;
    const doc = await db.get(docId);
    return await db.remove(doc);
};

export const getPurchaseOrders = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'po_',
            endkey: 'po_\uffff'
        });
        return result.rows
            .map(r => r.doc)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } catch (e) {
        console.error("getPurchaseOrders failed", e);
        return [];
    }
};

export const addPurchaseOrder = async (po) => {
    const id = Date.now().toString() + Math.random().toString(36).substring(2, 7);
    const doc = {
        _id: `po_${id}`,
        type: 'purchase_order',
        ...po,
        id,
        status: po.status || 'Pending', // Pending, Received, Cancelled
        timestamp: po.timestamp || new Date().toISOString()
    };
    return await db.put(doc);
};

export const updatePurchaseOrder = async (po) => {
    return await db.upsert(`po_${po.id}`, (doc) => {
        return { ...doc, ...po };
    });
};

export const deletePurchaseOrder = async (poId) => {
    try {
        const doc = await db.get(`po_${poId}`);
        return await db.remove(doc);
    } catch (e) {
        console.error("deletePurchaseOrder failed", e);
        throw e;
    }
};

export const receivePurchaseOrder = async (poId, paymentMethod = 'cash', isCredit = false) => {
    try {
        const poDoc = await db.get(`po_${poId}`);
        if (poDoc.status === 'Received') {
            return { success: false, error: 'Already received' };
        }

        // 1. Increment product stocks & update unit cost using Weighted Average Cost (WAC)
        const updateTasks = [];
        for (const item of poDoc.items) {
            try {
                const prod = await db.get(`product_${item.id}`);
                updateTasks.push({
                    id: `product_${item.id}`,
                    update: (doc) => {
                        const currentStock = doc.stock || 0;
                        const currentCost = doc.cost || 0;
                        
                        let newStock = currentStock;
                        if (!!doc.trackStock) {
                            newStock = currentStock + item.qty;
                        }
                        
                        let newCost = item.cost;
                        if (!!doc.trackStock && currentStock > 0) {
                            newCost = ((currentStock * currentCost) + (item.qty * item.cost)) / newStock;
                        }
                        
                        return {
                            ...doc,
                            stock: newStock,
                            cost: parseFloat(newCost.toFixed(2))
                        };
                    }
                });
            } catch (e) {
                console.warn(`Product ${item.id} not found to increment stock and update cost.`);
            }
        }
        
        for (const task of updateTasks) {
            await db.upsert(task.id, task.update);
        }

        // 2. Add an expense record with payment status
        const expenseDoc = {
            _id: `expense_po_${poId}`,
            type: 'expense',
            id: `po_${poId}`,
            amount: poDoc.totalCost,
            category: 'Procurement',
            description: `Purchase Order Received: ${poDoc.supplierName || 'Unknown Supplier'} (PO #${poId})`,
            paymentStatus: isCredit ? 'unpaid' : 'paid',
            paymentMethod: isCredit ? 'credit' : paymentMethod,
            timestamp: new Date().toISOString()
        };
        await db.put(expenseDoc);

        // 3. Handle Supplier Outstanding Credit if applicable
        if (isCredit && poDoc.supplierId) {
            // Update Supplier Balance
            await db.upsert(`supplier_${poDoc.supplierId}`, (doc) => ({
                ...doc,
                outstandingBalance: (doc.outstandingBalance || 0) + poDoc.totalCost
            }));

            // Log Supplier Transaction
            const txId = Date.now().toString() + Math.random().toString(36).substring(2, 7);
            const txDoc = {
                _id: `supplier_tx_${txId}`,
                type: 'supplier_transaction',
                id: txId,
                supplierId: poDoc.supplierId,
                amount: poDoc.totalCost,
                txType: 'purchase',
                poId: poId,
                timestamp: new Date().toISOString()
            };
            await db.put(txDoc);
        }

        // 4. Mark PO as Received
        await db.upsert(`po_${poId}`, (doc) => ({
            ...doc,
            status: 'Received',
            receivedAt: new Date().toISOString(),
            paymentStatus: isCredit ? 'Credit' : 'Paid',
            paymentMethod: isCredit ? 'Credit' : paymentMethod
        }));

        return { success: true };
    } catch (e) {
        console.error("receivePurchaseOrder failed", e);
        return { success: false, error: e.message };
    }
};

export const paySupplierCredit = async (supplierId, amount, paymentMethod) => {
    try {
        const supplier = await db.get(`supplier_${supplierId}`);
        
        // 1. Decrement supplier outstanding balance
        await db.upsert(`supplier_${supplierId}`, (doc) => ({
            ...doc,
            outstandingBalance: Math.max(0, (doc.outstandingBalance || 0) - amount)
        }));

        // 2. Add an expense record for the payment
        const expenseId = Date.now().toString() + Math.random().toString(36).substring(2, 7);
        const expenseDoc = {
            _id: `expense_supplier_pay_${expenseId}`,
            type: 'expense',
            id: expenseId,
            amount: amount,
            category: 'Supplier Payment',
            description: `Paid Supplier: ${supplier.name || 'Unknown Supplier'}`,
            paymentStatus: 'paid',
            paymentMethod: paymentMethod,
            timestamp: new Date().toISOString()
        };
        await db.put(expenseDoc);

        // 3. Log Supplier Transaction
        const txId = Date.now().toString() + Math.random().toString(36).substring(2, 7);
        const txDoc = {
            _id: `supplier_tx_${txId}`,
            type: 'supplier_transaction',
            id: txId,
            supplierId: supplierId,
            amount: amount,
            txType: 'payment',
            paymentMethod: paymentMethod,
            timestamp: new Date().toISOString()
        };
        await db.put(txDoc);

        return { success: true };
    } catch (e) {
        console.error("paySupplierCredit failed", e);
        return { success: false, error: e.message };
    }
};

export const getSupplierTransactions = async (supplierId) => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'supplier_tx_',
            endkey: 'supplier_tx_\uffff'
        });
        return result.rows
            .map(r => r.doc)
            .filter(doc => doc.supplierId === supplierId)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } catch (e) {
        console.error("getSupplierTransactions failed", e);
        return [];
    }
};

// ==========================================
// Human Resources (HR)
// ==========================================

export const getEmployees = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'emp_',
            endkey: 'emp_\uffff'
        });
        return result.rows.map(row => row.doc);
    } catch (e) {
        return [];
    }
};

export const addEmployee = async (emp) => {
    const id = Date.now().toString();
    const doc = {
        _id: `emp_${id}`,
        type: 'employee',
        ...emp,
        id,
        timestamp: new Date().toISOString()
    };
    return await db.put(doc);
};

export const updateEmployee = async (emp) => {
    return await db.upsert(`emp_${emp.id}`, (doc) => {
        return { ...doc, ...emp };
    });
};

export const deleteEmployee = async (id) => {
    try {
        const doc = await db.get(`emp_${id}`);
        return await db.remove(doc);
    } catch (e) {
        return false;
    }
};

export const getPayrollRecords = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'payroll_',
            endkey: 'payroll_\uffff'
        });
        return result.rows.map(row => row.doc);
    } catch (e) {
        return [];
    }
};

export const addPayrollRecord = async (payroll) => {
    const id = Date.now().toString();
    const doc = {
        _id: `payroll_${id}`,
        type: 'payroll',
        ...payroll,
        id,
        timestamp: new Date().toISOString()
    };
    await db.put(doc);

    // Add payroll as an expense automatically
    const expenseDoc = {
        _id: `expense_payroll_${id}`,
        type: 'expense',
        id: `payroll_${id}`,
        amount: payroll.netSalary,
        category: 'Payroll',
        description: `Salary for ${payroll.employeeName} (${payroll.month})`,
        timestamp: new Date().toISOString()
    };
    await db.put(expenseDoc);

    return doc;
};

// ==========================================
// Asset Management (Fixed Assets)
// ==========================================

export const getAssets = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'asset_',
            endkey: 'asset_\uffff'
        });
        return result.rows.map(row => row.doc);
    } catch (e) {
        return [];
    }
};

export const addAsset = async (asset, linkToExpenses = false) => {
    const id = Date.now().toString();
    const doc = {
        _id: `asset_${id}`,
        type: 'asset',
        ...asset,
        id,
        timestamp: new Date().toISOString()
    };
    await db.put(doc);

    // If linkToExpenses is true, add a capital expense
    if (linkToExpenses) {
        const expenseDoc = {
            _id: `expense_capital_${id}`,
            type: 'expense',
            id: `capital_${id}`,
            amount: asset.purchaseValue,
            category: 'Capital Expense',
            description: `Asset Purchase: ${asset.name}`,
            expenseDate: asset.purchaseDate,
            paymentDate: asset.purchaseDate,
            paymentStatus: 'paid',
            paymentMethod: 'cash',
            timestamp: new Date().toISOString()
        };
        await db.put(expenseDoc);
    }

    return doc;
};

export const updateAsset = async (asset) => {
    return await db.upsert(`asset_${asset.id}`, (doc) => {
        return { ...doc, ...asset };
    });
};

export const deleteAsset = async (id) => {
    try {
        const doc = await db.get(`asset_${id}`);
        return await db.remove(doc);
    } catch (e) {
        return false;
    }
};

export const addStockAdjustment = async (adj) => {
    const id = Date.now().toString();
    const doc = {
        _id: `stock_adj_${id}`,
        type: 'stock_adjustment',
        ...adj,
        id,
        timestamp: new Date().toISOString()
    };
    return await db.put(doc);
};

export const getStockAdjustments = async () => {
    try {
        const result = await db.allDocs({
            include_docs: true,
            startkey: 'stock_adj_',
            endkey: 'stock_adj_\uffff'
        });
        return result.rows
            .map(r => r.doc)
            .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    } catch (e) {
        console.error("getStockAdjustments failed", e);
        return [];
    }
};

export const seedBakeryDemoData = async () => {
    try {
        const demoProducts = [
            // Finished Goods
            { id: 'FG001', name: 'White Bread (450g)', price: 190, cost: 120, stock: 50, category: 'Bread', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            { id: 'FG002', name: 'Brown Bread (450g)', price: 220, cost: 140, stock: 30, category: 'Bread', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            { id: 'FG003', name: 'Chocolate Cake (1kg)', price: 2800, cost: 1800, stock: 5, category: 'Cakes', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            { id: 'FG004', name: 'Vanilla Cake (1kg)', price: 2400, cost: 1500, stock: 8, category: 'Cakes', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            { id: 'FG005', name: 'Fish Bun (Malu Ban)', price: 90, cost: 55, stock: 100, category: 'Buns', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            { id: 'FG006', name: 'Chicken Bun', price: 120, cost: 75, stock: 80, category: 'Buns', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            { id: 'FG007', name: 'Sausage Roll', price: 110, cost: 65, stock: 90, category: 'Savory', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            { id: 'FG008', name: 'Egg Pastry', price: 130, cost: 80, stock: 70, category: 'Savory', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            { id: 'FG009', name: 'Vegetable Roti', price: 80, cost: 45, stock: 120, category: 'Savory', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            { id: 'FG010', name: 'Sweet Donut', price: 100, cost: 60, stock: 60, category: 'Sweets', trackStock: 1, unit: 'pcs', isRawMaterial: false },
            // Raw Materials
            { id: 'RM001', name: 'Bakers Flour', price: 0, cost: 180, stock: 250, category: 'Flour', trackStock: 1, unit: 'kg', isRawMaterial: true },
            { id: 'RM002', name: 'White Sugar', price: 0, cost: 220, stock: 100, category: 'Sweeteners', trackStock: 1, unit: 'kg', isRawMaterial: true },
            { id: 'RM003', name: 'Butter / Margarine', price: 0, cost: 1200, stock: 50, category: 'Fats', trackStock: 1, unit: 'kg', isRawMaterial: true },
            { id: 'RM004', name: 'Fresh Eggs', price: 0, cost: 35, stock: 500, category: 'Poultry', trackStock: 1, unit: 'pcs', isRawMaterial: true },
            { id: 'RM005', name: 'Yeast', price: 0, cost: 1500, stock: 10, category: 'Leavening', trackStock: 1, unit: 'kg', isRawMaterial: true },
            { id: 'RM006', name: 'Chocolate Powder', price: 0, cost: 2500, stock: 15, category: 'Flavors', trackStock: 1, unit: 'kg', isRawMaterial: true },
            { id: 'RM007', name: 'Fresh Milk', price: 0, cost: 280, stock: 80, category: 'Dairy', trackStock: 1, unit: 'L', isRawMaterial: true }
        ];

        for (const p of demoProducts) {
            try {
                await db.get(`product_${p.id}`);
            } catch (err) {
                const doc = {
                    _id: `product_${p.id}`,
                    type: 'product',
                    ...p
                };
                await db.put(doc);
                console.log(`Seeded demo product: ${p.name}`);
            }
        }
        console.log('Bakery demo data seeded successfully in PouchDB!');
    } catch (e) {
        console.error('Failed to seed bakery demo data', e);
    }
};

// Auto seed on startup if database is empty
setTimeout(() => {
    seedBakeryDemoData().catch(err => console.error(err));
}, 1500);

export default db;

