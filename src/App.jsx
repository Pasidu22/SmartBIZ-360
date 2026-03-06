import { createHashRouter, RouterProvider } from 'react-router-dom';
import React, { useState, useEffect } from 'react';
import MainLayout from './layout/MainLayout';
import Dashboard from './pages/Dashboard';
import POS from './pages/POS';
import Products from './pages/Products';
import Sales from './pages/Sales';
import PnL from './pages/PnL';
import Expenses from './pages/Expenses';
import Procurement from './pages/Procurement'; // New Import
import Finance from './pages/Finance';
import CRM from './pages/CRM';
import SocialMedia from './pages/SocialMedia';
import HR from './pages/HR';
import Settings from './pages/Settings';
import Login from './pages/Login';
import { LanguageProvider } from './contexts/LanguageContext';
import { AuthProvider, useAuth } from './contexts/AuthContext';
import { Lock } from 'lucide-react';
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
            { path: 'pnl', element: <PnL /> },
            { path: 'expenses', element: <Expenses /> },
            { path: 'procurement', element: <Procurement /> }, // New Route
            { path: 'finance', element: <Finance /> },
            { path: 'crm', element: <CRM /> },
            { path: 'social', element: <SocialMedia /> },
            { path: 'hr', element: <HR /> },
            { path: 'settings', element: <Settings /> },
        ],
    },
]);

const AppContent = () => {
    const { user, loading } = useAuth();

    if (loading) {
        return <div className="flex h-screen items-center justify-center">Loading...</div>;
    }

    if (!user) {
        return <Login />;
    }

    return <RouterProvider router={router} />;
};

import Activation from './pages/Activation'; // New Import
import TrialExpired from './pages/TrialExpired';

function App() {
    const [authorized, setAuthorized] = useState(false);
    const [tampered, setTampered] = useState(false);
    const [expired, setExpired] = useState(false);
    const [checking, setChecking] = useState(true);

    useEffect(() => {
        const check = async () => {
            try {
                if (window.api) {
                    const result = await window.api.checkLicense();
                    if (result?.tampered) {
                        setTampered(true);
                        setAuthorized(false);
                    } else if (result?.expired) {
                        setExpired(true);
                        setAuthorized(false);
                    } else {
                        setAuthorized(result?.authorized || false);
                    }
                } else {
                    // Running in browser (Mobile/LAN) - Bypass activation for now
                    console.warn("Running in browser mode: Skipping license check.");
                    setAuthorized(true);
                }
            } catch (e) {
                setAuthorized(false);
            } finally {
                setChecking(false);
            }
        };
        check();
    }, []);

    if (checking) return <div className="flex h-screen items-center justify-center bg-[#0a0f1c] text-white">Loading Security...</div>;

    if (tampered) {
        return (
            <LanguageProvider>
                <div className="min-h-screen bg-[#0a0f1c] flex items-center justify-center p-4">
                    <div className="w-full max-w-md text-center space-y-8 bg-[#111827] border-2 border-red-600/30 p-12 rounded-[2.5rem] shadow-2xl relative overflow-hidden">
                        {/* Decorative Alarm Glow */}
                        <div className="absolute inset-0 bg-red-600/5 animate-pulse"></div>
                        <div className="absolute -top-24 -left-24 w-48 h-48 bg-red-600/20 rounded-full blur-[80px]"></div>

                        <div className="relative z-10 space-y-6">
                            <div className="w-24 h-24 bg-red-600/10 rounded-3xl flex items-center justify-center mx-auto border border-red-600/20">
                                <Lock size={48} className="text-red-600 animate-bounce" />
                            </div>

                            <h1 className="text-3xl font-black text-white leading-tight">
                                SOFTWARE PERMANENTLY LOCKED
                            </h1>

                            <p className="text-red-400 font-bold bg-red-600/10 py-3 px-4 rounded-xl border border-red-600/20">
                                Security Violation: Clock Tampering Detected
                            </p>

                            <p className="text-gray-400 text-sm leading-relaxed font-medium">
                                This system has been locked due to an attempt to extend the trial by changing the computer clock.
                                <br /><br />
                                To unlock your data and system, you must purchase a **Permanent License Key**.
                            </p>

                            <a
                                href="https://wa.me/94752700347?text=My%20system%20is%20LOCKED%20due%20to%20tampering.%20I%20want%20to%20buy%20a%20full%20license%20to%20unlock%20it."
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-2 text-cyan-400 font-black hover:text-cyan-300 transition-colors uppercase tracking-widest text-xs"
                            >
                                Contact Support to Unlock (WhatsApp)
                            </a>
                        </div>
                    </div>
                </div>
            </LanguageProvider>
        );
    }

    if (expired) {
        return (
            <LanguageProvider>
                <TrialExpired onActivationSuccess={() => {
                    setExpired(false);
                    setAuthorized(true);
                }} />
            </LanguageProvider>
        );
    }

    if (!authorized) {
        return (
            <LanguageProvider>
                <Activation onActivationSuccess={() => setAuthorized(true)} />
            </LanguageProvider>
        );
    }

    return (
        <AuthProvider>
            <LanguageProvider>
                <AppContent />
            </LanguageProvider>
        </AuthProvider>
    );
}

export default App;
