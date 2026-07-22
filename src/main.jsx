import React from 'react'
import ReactDOM from 'react-dom/client'
import App from './App.jsx'
import './index.css'

// Global focus fix override for Electron Native Dialogs Focus Lock
if (typeof window !== 'undefined') {
    const originalAlert = window.alert;
    window.alert = function () {
        originalAlert.apply(window, arguments);
        if (window.api && typeof window.api.focusFix === 'function') {
            window.api.focusFix();
        }
    };

    const originalConfirm = window.confirm;
    window.confirm = function () {
        const result = originalConfirm.apply(window, arguments);
        if (window.api && typeof window.api.focusFix === 'function') {
            window.api.focusFix();
        }
        return result;
    };
}

ReactDOM.createRoot(document.getElementById('root')).render(
    <React.StrictMode>
        <App />
    </React.StrictMode>,
)
