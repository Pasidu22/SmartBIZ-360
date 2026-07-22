import { createHashRouter, RouterProvider } from 'react-router-dom';
import React, { useState, useEffect } from 'react';
import logo from './assets/smartbiz_logo.png';
import { Lock } from 'lucide-react';
import * as db from './services/db';
import { startSync } from './services/syncManager';
import MainLayout from './layout/MainLayout';
import Dashboard from './pages/Dashboard';
import POS from './pages/POS';
import Products from './pages/Products';
import Sales from './pages/Sales';
import Expenses from './pages/Expenses';
import Manufacturing from './pages/Manufacturing';
import Procurement from './pages/Procurement';
import Reports from './pages/Reports';
import Settings from './pages/Settings';
import Login from './pages/Login';
import { LanguageProvider } from './contexts/LanguageContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import Activation from './pages/Activation';
import TrialExpired from './pages/TrialExpired';
import './index.css';

import ErrorBoundary from './components/ErrorBoundary';

const router = createHashRouter([
    {
        path: '/',
        element: <MainLayout />,
        errorElement: <ErrorBoundary />,
        children: [
            { index: true, element: <Dashboard /> },
            { path: 'pos', element: <POS /> },
            { path: 'products', element: <Products /> },
            { path: 'sales', element: <Sales /> },
            { path: 'expenses', element: <Expenses /> },
            { path: 'manufacturing', element: <Manufacturing /> },
            { path: 'procurement', element: <Procurement /> },
            { path: 'reports', element: <Reports /> },
            { path: 'settings', element: <Settings /> },
        ],
    },
]);

const AppContent = () => {
    const { user, loading: authLoading } = useAuth();

    useEffect(() => {
        if (user) {
            const initSync = async () => {
                const syncData = await db.getSettings('sync');
                if (syncData && syncData.enabled && syncData.host) {
                    startSync(syncData.host, syncData.username, syncData.password);
                }
            };
            initSync();
        }
    }, [user]);

    // If auth is still checking, we return null so the parent App 
    // can continue showing the fancy initialization screen.
    if (authLoading) {
        return null;
    }

    if (!user) {
        return <Login />;
    }

    return <RouterProvider router={router} />;
};

const AppWrapper = () => {
    const [authorized, setAuthorized] = useState(false);
    const [tampered, setTampered] = useState(false);
    const [expired, setExpired] = useState(false);
    const [checking, setChecking] = useState(true);
    const { loading: authLoading } = useAuth();

    useEffect(() => {
        const check = async () => {
            const startTime = Date.now();
            try {
                const result = await db.checkLicense();
                if (result?.tampered) {
                    setTampered(true);
                    setAuthorized(false);
                } else if (result?.expired) {
                    setExpired(true);
                    setAuthorized(false);
                } else {
                    setAuthorized(result?.authorized || false);
                }
            } catch (e) {
                setAuthorized(false);
            } finally {
                const elapsed = Date.now() - startTime;
                const remaining = Math.max(0, 2000 - elapsed);
                setTimeout(() => setChecking(false), remaining);
            }
        };
        check();
    }, []);

    // Global Input Focus Fix for Electron/Chromium (Ensures all system text fields, textareas, and selects auto-focus on mousedown/click)
    useEffect(() => {
        const handleGlobalInputFocus = (e) => {
            if (e.target && (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA' || e.target.tagName === 'SELECT')) {
                if (document.activeElement !== e.target) {
                    e.target.focus();
                }
            }
        };
        window.addEventListener('click', handleGlobalInputFocus, true);
        return () => window.removeEventListener('click', handleGlobalInputFocus, true);
    }, []);

    // Combine license checking with authentication loading
    if (checking || authLoading) {
        return (
            <div className="flex flex-col h-screen items-center justify-center bg-[#0a0f1c] text-white overflow-hidden relative">
                <div className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 w-96 h-96 bg-blue-600/20 rounded-full blur-[120px] animate-pulse"></div>
                <div className="absolute top-0 right-0 w-64 h-64 bg-purple-600/10 rounded-full blur-[100px]"></div>
                <div className="relative z-10 flex flex-col items-center gap-8 animate-in fade-in zoom-in duration-1000">
                    <div className="relative">
                        <div className="absolute -inset-4 bg-blue-500/20 rounded-full blur-xl animate-pulse"></div>
                        <img src={logo} alt="SmartBIZ" className="w-32 h-32 object-contain drop-shadow-2xl" />
                    </div>
                    <div className="flex flex-col items-center gap-4">
                        <div className="h-1 w-48 bg-gray-800 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500 animate-[loading-progress_2s_ease-in-out_infinite]"></div>
                        </div>
                        <p className="text-blue-400 font-bold uppercase tracking-[0.3em] text-[10px] animate-pulse">
                            Initializing System
                        </p>
                    </div>
                </div>
                <div className="absolute bottom-12 left-0 right-0 text-center text-gray-500 text-[10px] font-medium tracking-widest uppercase opacity-50 safe-bottom">
                    SmartBIZ 360 &bull; Secure Enterprise Edition
                </div>
                <style>{`
                    @keyframes loading-progress {
                        0% { transform: translateX(-100%); }
                        50% { transform: translateX(0%); }
                        100% { transform: translateX(100%); }
                    }
                `}</style>
            </div>
        );
    }

    if (tampered) {
        return (
            <div className="min-h-screen bg-[#0a0f1c] flex items-center justify-center p-4">
                <div className="w-full max-w-md text-center space-y-8 bg-[#111827] border-2 border-red-600/30 p-12 rounded-[2.5rem] shadow-2xl relative overflow-hidden">
                    <div className="absolute inset-0 bg-red-600/5 animate-pulse"></div>
                    <div className="absolute -top-24 -left-24 w-48 h-48 bg-red-600/20 rounded-full blur-[80px]"></div>
                    <div className="relative z-10 space-y-6">
                        <div className="w-24 h-24 bg-red-600/10 rounded-3xl flex items-center justify-center mx-auto border border-red-600/20">
                            <Lock size={48} className="text-red-600 animate-bounce" />
                        </div>
                        <h1 className="text-3xl font-black text-white leading-tight">SOFTWARE PERMANENTLY LOCKED</h1>
                        <p className="text-red-400 font-bold bg-red-600/10 py-3 px-4 rounded-xl border border-red-600/20">Security Violation: Clock Tampering Detected</p>
                        <p className="text-gray-400 text-sm leading-relaxed font-medium">This system has been locked due to an attempt to extend the trial by changing the computer clock.<br /><br />To unlock your data and system, you must purchase a **Permanent License Key**.</p>
                        <a href="https://wa.me/94763775923?text=My%20system%20is%20LOCKED%20due%20to%20tampering.%20I%20want%20to%20buy%20a%20full%20license%20to%20unlock%20it." target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-2 text-cyan-400 font-black hover:text-cyan-300 transition-colors uppercase tracking-widest text-xs">Contact Support to Unlock (WhatsApp)</a>
                    </div>
                </div>
            </div>
        );
    }

    if (expired) {
        return <TrialExpired onActivationSuccess={() => window.location.reload()} />;
    }

    if (!authorized) {
        return <Activation onActivationSuccess={() => window.location.reload()} />;
    }

    return <AppContent />;
};

function App() {
    return (
        <AuthProvider>
            <LanguageProvider>
                <AppWrapper />
            </LanguageProvider>
        </AuthProvider>
    );
}

export default App;
