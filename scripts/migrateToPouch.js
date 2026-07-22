const Database = require('better-sqlite3');
const PouchDB = require('pouchdb');
const path = require('path');
const fs = require('fs');

async function migrate() {
    // This script is intended to be run within the Electron environment 
    // to access the local SQLite file and populate PouchDB.
    
    const dbPath = path.join(process.env.APPDATA, 'smartbiz-pos-system', 'db.sqlite');
    if (!fs.existsSync(dbPath)) {
        console.error('SQLite database not found at:', dbPath);
        return;
    }

    const sqliteDB = new Database(dbPath);
    const pouchDB = new PouchDB('smartbiz_local');

    const tables = ['products', 'sales', 'expenses', 'users', 'app_state'];
    
    for (const table of tables) {
        console.log(`Migrating ${table}...`);
        const rows = sqliteDB.prepare(`SELECT * FROM ${table}`).all();
        
        const docs = rows.map(row => ({
            _id: `${table}_${row.id || row.key || Date.now()}`,
            type: table.replace('s', ''), // product, sale, expense
            ...row,
            // Handle JSON strings in SQLite
            items: row.items ? JSON.parse(row.items) : undefined,
            customerInfo: row.customerInfo ? JSON.parse(row.customerInfo) : undefined
        }));

        await pouchDB.bulkDocs(docs);
        console.log(`Migrated ${docs.length} documents from ${table}`);
    }

    console.log('Migration complete!');
}

migrate().catch(console.error);
