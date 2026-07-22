import PouchDB from 'pouchdb';
import db from './db';

let syncHandler = null;

export const startSync = (remoteHost, username, password) => {
    if (syncHandler) {
        syncHandler.cancel();
    }

    const remoteDB = new PouchDB(`${remoteHost}/smartbiz_remote`, {
        auth: {
            username: username,
            password: password
        }
    });

    syncHandler = db.sync(remoteDB, {
        live: true,
        retry: true,
        continuous: true
    }).on('change', (info) => {
        console.log('Sync Change:', info);
        // Broadcast change event for UI reactivity
        window.dispatchEvent(new CustomEvent('db-change', { detail: info }));
    }).on('paused', (err) => {
        console.log('Sync Paused', err ? `(error: ${err})` : '(up to date)');
    }).on('active', () => {
        console.log('Sync Resumed');
    }).on('error', (err) => {
        console.error('Sync Error:', err);
    });

    return syncHandler;
};

export const stopSync = () => {
    if (syncHandler) {
        syncHandler.cancel();
        syncHandler = null;
    }
};

export const getSyncStatus = () => {
    return syncHandler ? 'running' : 'stopped';
};
