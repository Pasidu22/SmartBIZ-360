const fs = require('fs');
const path = require('path');
const { app } = require('electron');
const Database = require('better-sqlite3');

let db;

function initDB() {
    const userDataPath = app.getPath('userData');
    const dbPath = path.join(userDataPath, 'db.sqlite');

    // Ensure directory exists
    if (!fs.existsSync(userDataPath)) {
        fs.mkdirSync(userDataPath, { recursive: true });
    }

    // Connect to SQLite
    db = new Database(dbPath);
    // Enable WAL mode for better concurrency/performance
    db.pragma('journal_mode = WAL');

    console.log('SQLite Database connected at:', dbPath);

    // Create Tables
    createTables();

    // Perform Migration if needed
    migrateFromJSON(userDataPath);

    // Security: Clear active session on startup to force login
    clearActiveSession();
}

function clearActiveSession() {
    try {
        db.prepare('DELETE FROM app_state WHERE key = ?').run('activeUser');
        console.log('Security: Active session cleared on startup.');
    } catch (err) {
        console.error('Failed to clear session:', err);
    }
}

function createTables() {
    const schema = `
        CREATE TABLE IF NOT EXISTS products (
            id TEXT PRIMARY KEY,
            name TEXT,
            price REAL,
            cost REAL DEFAULT 0,
            stock INTEGER,
            trackStock INTEGER DEFAULT 1,
            category TEXT,
            barcode TEXT,
            image TEXT,
            expireDate TEXT,
            active INTEGER DEFAULT 1
        );

        CREATE TABLE IF NOT EXISTS sales (
            id TEXT PRIMARY KEY,
            total REAL,
            subtotal REAL,
            discount REAL,
            taxAmount REAL DEFAULT 0,
            taxRate REAL DEFAULT 0,
            billDiscountPercentage REAL DEFAULT 0,
            deliveryFee REAL DEFAULT 0,
            timestamp TEXT,
            date TEXT,
            items TEXT,
            customerInfo TEXT,
            paymentMethod TEXT,
            status TEXT DEFAULT 'completed',
            voidReason TEXT
        );

        CREATE TABLE IF NOT EXISTS users (
            id TEXT PRIMARY KEY,
            username TEXT,
            email TEXT,
            password TEXT,
            businessName TEXT,
            businessAddress TEXT,
            businessPhone TEXT,
            role TEXT,
            createdAt TEXT
        );

        CREATE TABLE IF NOT EXISTS app_state (
            key TEXT PRIMARY KEY,
            value TEXT
        );
    `;
    db.exec(schema);

    // Migration: Add 'cost' and 'trackStock' columns if they don't exist
    try {
        const tableInfo = db.pragma('table_info(products)');

        const hasCost = tableInfo.some(col => col.name === 'cost');
        if (!hasCost) {
            db.exec('ALTER TABLE products ADD COLUMN cost REAL DEFAULT 0');
            console.log('Migrated: Added cost column to products table.');
        }

        const hasTrackStock = tableInfo.some(col => col.name === 'trackStock');
        if (!hasTrackStock) {
            db.exec('ALTER TABLE products ADD COLUMN trackStock INTEGER DEFAULT 1');
            console.log('Migrated: Added trackStock column to products table.');
        }
    } catch (err) {
        console.error('Error checking/migrating products table:', err);
    }

    // Migration: Add Online Order columns to SALES table
    try {
        const tableInfo = db.pragma('table_info(sales)');
        const hasDelivery = tableInfo.some(col => col.name === 'deliveryFee');
        const hasCustomer = tableInfo.some(col => col.name === 'customerInfo');
        const hasPayment = tableInfo.some(col => col.name === 'paymentMethod');
        const hasSubtotal = tableInfo.some(col => col.name === 'subtotal'); // Ensure subtotal exists

        if (!hasDelivery) db.exec('ALTER TABLE sales ADD COLUMN deliveryFee REAL DEFAULT 0');
        if (!hasCustomer) db.exec('ALTER TABLE sales ADD COLUMN customerInfo TEXT');
        if (!hasPayment) db.exec('ALTER TABLE sales ADD COLUMN paymentMethod TEXT');
        if (!hasSubtotal) db.exec('ALTER TABLE sales ADD COLUMN subtotal REAL DEFAULT 0');

        // Check for discount column too as it might be missing in very old versions
        const hasDiscount = tableInfo.some(col => col.name === 'discount');
        if (!hasDiscount) db.exec('ALTER TABLE sales ADD COLUMN discount REAL DEFAULT 0');

        const rowInfo = db.pragma('table_info(sales)');
        const hasTaxAmount = rowInfo.some(col => col.name === 'taxAmount');
        const hasTaxRate = rowInfo.some(col => col.name === 'taxRate');
        const hasBillDiscPerc = rowInfo.some(col => col.name === 'billDiscountPercentage');

        if (!hasTaxAmount) db.exec('ALTER TABLE sales ADD COLUMN taxAmount REAL DEFAULT 0');
        if (!hasTaxRate) db.exec('ALTER TABLE sales ADD COLUMN taxRate REAL DEFAULT 0');
        if (!hasBillDiscPerc) db.exec('ALTER TABLE sales ADD COLUMN billDiscountPercentage REAL DEFAULT 0');

        const hasStatus = rowInfo.some(col => col.name === 'status');
        if (!hasStatus) {
            db.exec("ALTER TABLE sales ADD COLUMN status TEXT DEFAULT 'completed'");
            console.log('Migrated: Added status column to sales table.');
        }

        const hasReason = rowInfo.some(col => col.name === 'voidReason');
        if (!hasReason) {
            db.exec("ALTER TABLE sales ADD COLUMN voidReason TEXT");
            console.log('Migrated: Added voidReason column to sales table.');
        }

        console.log('Migrated: Added Tax and Discount columns to sales table.');
    } catch (err) {
        console.error('Error checking/migrating sales table:', err);
    }
}

function migrateFromJSON(userDataPath) {
    const jsonDbPath = path.join(userDataPath, 'db.json');
    const jsonUsersPath = path.join(userDataPath, 'users.json');

    // Migrate Products & Sales
    if (fs.existsSync(jsonDbPath)) {
        try {
            const rawData = fs.readFileSync(jsonDbPath, 'utf-8');
            const data = JSON.parse(rawData);

            const insertProduct = db.prepare('INSERT OR IGNORE INTO products (id, name, price, cost, stock, category, barcode, image) VALUES (@id, @name, @price, @cost, @stock, @category, @barcode, @image)');
            const insertSale = db.prepare('INSERT OR IGNORE INTO sales (id, total, subtotal, discount, taxAmount, taxRate, billDiscountPercentage, deliveryFee, timestamp, date, items, customerInfo, paymentMethod) VALUES (@id, @total, @subtotal, @discount, @taxAmount, @taxRate, @billDiscountPercentage, @deliveryFee, @timestamp, @date, @items, @customerInfo, @paymentMethod)');

            const transaction = db.transaction(() => {
                if (data.products) {
                    for (const p of data.products) {
                        insertProduct.run({
                            id: p.id,
                            name: p.name,
                            price: p.price,
                            cost: p.cost || 0, // Default cost
                            stock: p.stock,
                            category: p.category || '',
                            barcode: p.barcode || '',
                            image: p.image || ''
                        });
                    }
                }
                if (data.sales) {
                    for (const s of data.sales) {
                        insertSale.run({
                            id: s.id,
                            total: s.total,
                            subtotal: s.subtotal || s.total,
                            discount: s.discount || 0,
                            taxAmount: s.taxAmount || 0,
                            taxRate: s.taxRate || 0,
                            billDiscountPercentage: s.billDiscountPercentage || 0,
                            deliveryFee: 0,
                            timestamp: s.timestamp,
                            date: s.date || new Date(s.timestamp).toISOString(),
                            items: JSON.stringify(s.items),
                            customerInfo: null,
                            paymentMethod: 'cash'
                        });
                    }
                }
            });

            transaction();
            console.log('Migrated data from db.json');
            fs.renameSync(jsonDbPath, path.join(userDataPath, 'db.json.bak'));
        } catch (error) {
            console.error('Migration failed for db.json:', error);
        }
    }

    // Migrate Users
    if (fs.existsSync(jsonUsersPath)) {
        try {
            const rawData = fs.readFileSync(jsonUsersPath, 'utf-8');
            const data = JSON.parse(rawData);

            const insertUser = db.prepare('INSERT OR IGNORE INTO users (id, username, email, password, businessName, businessAddress, businessPhone, role, createdAt) VALUES (@id, @username, @email, @password, @businessName, @businessAddress, @businessPhone, @role, @createdAt)');

            const transaction = db.transaction(() => {
                if (data.users) {
                    for (const u of data.users) {
                        insertUser.run({
                            id: u.id,
                            username: u.username || '',
                            email: u.email,
                            password: u.password,
                            businessName: u.businessName || '',
                            businessAddress: u.businessAddress || '',
                            businessPhone: u.businessPhone || '',
                            role: 'admin', // Default role
                            createdAt: u.createdAt || new Date().toISOString()
                        });
                    }
                }
                // Migrate Active User Session
                if (data.activeUser) {
                    const stmt = db.prepare('INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)');
                    stmt.run('activeUser', JSON.stringify(data.activeUser));
                }
            });

            transaction();
            console.log('Migrated data from users.json');
            fs.renameSync(jsonUsersPath, path.join(userDataPath, 'users.json.bak'));
        } catch (error) {
            console.error('Migration failed for users.json:', error);
        }
    }
}

// ==========================================
// Product & Sales Functions
// ==========================================

const getProducts = () => {
    const stmt = db.prepare('SELECT * FROM products');
    // Map trackStock (integer 1/0) to boolean true/false for frontend
    const rows = stmt.all();
    return rows.map(p => ({
        ...p,
        trackStock: p.trackStock === 1 // Explicitly 1 for true, 0 or null for false
    }));
}

function addProduct(product) {
    const stmt = db.prepare('INSERT INTO products (id, name, price, cost, stock, category, barcode, image, trackStock) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const id = Date.now().toString();
    const result = stmt.run(id, product.name, product.price, product.cost || 0, product.stock, product.category || '', product.barcode || '', product.image || '', product.trackStock ? 1 : 0);
    return result.changes > 0;
}

function updateProduct(product) {
    const stmt = db.prepare('UPDATE products SET name = ?, price = ?, cost = ?, stock = ?, category = ?, barcode = ?, image = ?, trackStock = ? WHERE id = ?');
    const result = stmt.run(product.name, product.price, product.cost || 0, product.stock, product.category || '', product.barcode || '', product.image || '', product.trackStock ? 1 : 0, product.id);
    return result.changes > 0;
}

function deleteProduct(id) {
    const stmt = db.prepare('DELETE FROM products WHERE id = ?');
    const result = stmt.run(id);
    return result.changes > 0;
}

function addSale(sale) {
    const stmt = db.prepare('INSERT INTO sales (id, total, subtotal, discount, taxAmount, taxRate, billDiscountPercentage, deliveryFee, timestamp, date, items, customerInfo, paymentMethod, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const id = Date.now().toString();
    const date = new Date().toISOString();
    // Ensure items is a string
    const itemsStr = JSON.stringify(sale.items);
    // Ensure customerInfo is a string if present
    const customerInfoStr = sale.customerInfo ? JSON.stringify(sale.customerInfo) : null;

    const result = stmt.run(
        id,
        sale.total,
        sale.subtotal || sale.total,
        sale.discount || 0,
        sale.taxAmount || 0,
        sale.taxRate || 0,
        sale.billDiscountPercentage || 0,
        sale.deliveryFee || 0,
        sale.timestamp || date,
        date,
        itemsStr,
        customerInfoStr,
        sale.paymentMethod || 'cash',
        'completed'
    );
    return result.changes > 0;
}

function getSales() {
    const stmt = db.prepare('SELECT * FROM sales ORDER BY timestamp DESC');
    const rows = stmt.all();
    // Parse items JSON back to object
    return rows.map(row => ({
        ...row,
        items: JSON.parse(row.items),
        customerInfo: row.customerInfo ? JSON.parse(row.customerInfo) : null
    }));
}

function voidSale(saleId, autoRestore = false, type = 'void', reason = null) {
    console.log('db.voidSale called with:', { saleId, autoRestore, type, reason });
    saleId = String(saleId);
    const getSaleStmt = db.prepare('SELECT items FROM sales WHERE id = ?');
    const updateSaleStatusStmt = db.prepare('UPDATE sales SET status = ?, voidReason = ? WHERE id = ?');
    const updateStockStmt = db.prepare('UPDATE products SET stock = stock + ? WHERE id = ? AND trackStock = 1');

    const sale = getSaleStmt.get(saleId);
    console.log('Voiding sale ID:', saleId, 'Found:', !!sale);
    if (!sale) {
        const sample = db.prepare('SELECT id FROM sales LIMIT 5').all();
        console.log('Sale not found. Existing sample IDs:', sample.map(s => s.id));
        return { success: false, error: 'sale_not_found' };
    }

    let items;
    try {
        items = JSON.parse(sale.items);
        console.log('Parsed items for void:', items.length);
    } catch (e) {
        console.error('Failed to parse sale items:', sale.items);
        return { success: false, error: 'malformed_items' };
    }

    // NEW: Check if all products exist before proceeding
    const missingProducts = [];
    const checkProductStmt = db.prepare('SELECT id, name FROM products WHERE id = ?');

    for (const item of items) {
        const prod = checkProductStmt.get(item.id);
        if (!prod) {
            missingProducts.push(item.name || item.id);
        }
    }

    if (missingProducts.length > 0) {
        if (autoRestore) {
            console.log('Auto-restoring missing products:', missingProducts);
            const insertProductStmt = db.prepare('INSERT INTO products (id, name, price, cost, stock, trackStock, category) VALUES (?, ?, ?, ?, ?, ?, ?)');
            for (const item of items) {
                const prod = checkProductStmt.get(item.id);
                if (!prod) {
                    // Re-add product from sale item data
                    // Initial stock is 0, will be updated by the void transaction
                    insertProductStmt.run(item.id, item.name, item.price || 0, item.cost || 0, 0, 1, 'Restored');
                }
            }
        } else {
            console.log('Void cancelled: Missing products:', missingProducts);
            return { success: false, error: 'missing_products', missingItems: missingProducts };
        }
    }

    const transaction = db.transaction(() => {
        // Restore stock for each item
        for (const item of items) {
            console.log(`Restoring stock for product ${item.id}: +${item.quantity}`);
            updateStockStmt.run(item.quantity, item.id);
        }
        // Update the sale status instead of deleting
        const newStatus = type === 'credit' ? 'credit_note' : 'voided';
        updateSaleStatusStmt.run(newStatus, reason, saleId);
    });

    try {
        transaction();
        console.log('Transaction successful for voiding sale:', saleId);
        return { success: true };
    } catch (err) {
        console.error('Transaction failed for voiding sale:', saleId, err);
        return { success: false, error: 'transaction_failed', details: err.message };
    }
}

// ==========================================
// Auth Functions
// ==========================================

function registerUser(user) {
    // Check if any user exists (Single User Mode)
    const countStmt = db.prepare('SELECT COUNT(*) as count FROM users');
    const { count } = countStmt.get();

    if (count > 0) {
        throw new Error('Max users reached. Single user mode only.');
    }

    const stmt = db.prepare('INSERT INTO users (id, username, email, password, businessName, businessAddress, businessPhone, role, createdAt) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)');
    const id = Date.now().toString();
    const createdAt = new Date().toISOString();

    try {
        const result = stmt.run(
            id,
            user.username || '',
            user.email,
            user.password,
            user.businessName || '',
            user.businessAddress || '',
            user.businessPhone || '',
            'admin',
            createdAt
        );
        return result.changes > 0;
    } catch (err) {
        console.error('Register failed:', err);
        return false;
    }
}

function loginUser(identifier, password) {
    const stmt = db.prepare('SELECT * FROM users WHERE (email = ? OR username = ?) AND password = ?');
    const user = stmt.get(identifier, identifier, password);

    if (user) {
        // Set active user in app_state
        const sessionStmt = db.prepare('INSERT OR REPLACE INTO app_state (key, value) VALUES (?, ?)');
        sessionStmt.run('activeUser', JSON.stringify(user));
        return user;
    }
    return null;
}

function getUser() {
    const stmt = db.prepare('SELECT value FROM app_state WHERE key = ?');
    const row = stmt.get('activeUser');
    return row ? JSON.parse(row.value) : null;
}

function logoutUser() {
    const stmt = db.prepare('DELETE FROM app_state WHERE key = ?');
    const result = stmt.run('activeUser');
    return result.changes > 0;
}

function checkUsersExist() {
    const stmt = db.prepare('SELECT COUNT(*) as count FROM users');
    const { count } = stmt.get();
    return count > 0;
}

module.exports = {
    initDB,
    getProducts,
    addProduct,
    updateProduct,
    deleteProduct,
    addSale,
    getSales,
    voidSale,
    registerUser,
    loginUser,
    getUser,
    logoutUser,
    checkUsersExist
};

