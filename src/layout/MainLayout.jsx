import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Outlet, useLocation } from 'react-router-dom';
import Sidebar from '../components/Sidebar';
import * as db from '../services/db';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { User, LogOut, MessageCircle, ShieldCheck, X, Calendar, Menu, AlertTriangle, Download, Check } from 'lucide-react';
import GlobalAIChat from '../components/GlobalAIChat';
import { backupData } from '../services/nativeService';

const MainLayout = () => {
    const { user, logout, trialInfo, checkLicenseStatus } = useAuth();
    const { t, language } = useLanguage();
    const location = useLocation();
    const [currentDate, setCurrentDate] = useState(new Date());
    const [showPurchaseModal, setShowPurchaseModal] = useState(false);
    const [systemId, setSystemId] = useState('');
    const [remainingMs, setRemainingMs] = useState(trialInfo?.remainingMs || 0);
    const [isSidebarOpen, setIsSidebarOpen] = useState(false);

    // Dec 31 Backup Reminder Logic
    const currentYear = currentDate.getFullYear();
    const isDec31 = currentDate.getMonth() === 11 && currentDate.getDate() === 31;
    const ackKey = `dec31_backup_ack_${currentYear}`;
    const [bannerDismissed, setBannerDismissed] = useState(() => localStorage.getItem(ackKey) === 'true');

    const showBackupBanner = isDec31 && !bannerDismissed;

    const handleBackupNow = async () => {
        try {
            await backupData();
            localStorage.setItem(ackKey, 'true');
            setBannerDismissed(true);
        } catch (e) {
            console.error("Backup failed:", e);
        }
    };

    const handleAcknowledgeBackup = () => {
        localStorage.setItem(ackKey, 'true');
        setBannerDismissed(true);
    };

    // Activation and Feedback states
    const [activationKey, setActivationKey] = useState('');
    const [activationLoading, setActivationLoading] = useState(false);
    const [activationError, setActivationError] = useState('');
    const [feedback, setFeedback] = useState('');

    const handleActivate = async () => {
        if (!activationKey) return;
        setActivationLoading(true);
        setActivationError('');
        try {
            const res = await db.activateLicense(activationKey);
            if (res.success) {
                await checkLicenseStatus();
                setShowPurchaseModal(false);
                setActivationKey('');
            } else {
                setActivationError(t('invalidKey') || 'Invalid License Key');
            }
        } catch (e) {
            setActivationError('Activation failed');
        } finally {
            setActivationLoading(false);
        }
    };

    const handleSendFeedback = () => {
        if (!feedback.trim()) return;
        const url = `https://wa.me/94763775923?text=${encodeURIComponent(feedback)}`;
        window.open(url, '_blank');
        setFeedback('');
    };

    useEffect(() => {
        const timer = setInterval(() => {
            setCurrentDate(new Date());
            if (trialInfo?.remainingMs) {
                setRemainingMs(prev => Math.max(0, prev - 60000));
            }
        }, 60000); // Update every minute

        setRemainingMs(trialInfo?.remainingMs || (trialInfo?.daysLeft ? trialInfo.daysLeft * 24 * 60 * 60 * 1000 : 0));

        // Fetch System ID for purchase message
        const fetchId = async () => {
            try {
                const res = await db.getSystemID();
                setSystemId(res.systemId);
            } catch (e) { }
        };
        fetchId();

        return () => clearInterval(timer);
    }, [trialInfo]);

    // Global Input Focus Fix for Electron/Chromium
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

    const formatDate = (date) => {
        return date.toLocaleDateString(language === 'si' ? 'si-LK' : 'en-US', {
            weekday: 'long',
            year: 'numeric',
            month: 'long',
            day: 'numeric',
        });
    };

    const getRemainingTime = () => {
        const ms = remainingMs || (trialInfo?.daysLeft ? trialInfo.daysLeft * 24 * 60 * 60 * 1000 : 0);
        if (!ms && !trialInfo?.isTrial) return null;

        const totalMinutes = Math.floor(ms / (1000 * 60));
        const days = Math.floor(totalMinutes / (24 * 60));
        const hours = Math.floor((totalMinutes % (24 * 60)) / 60);
        const mins = totalMinutes % 60;
        return { days, hours, mins };
    };

    const timeLeft = getRemainingTime();

    const isScanModeActive = location.pathname === '/pos' || location.pathname === '/products';

    return (
        <div className={`app-main-layout flex h-screen bg-gray-100 overflow-hidden font-sans ${document.body.classList.contains('barcode-scanner-active') ? 'bg-transparent' : ''}`}>
            <div className="scanner-hide">
                <Sidebar isOpen={isSidebarOpen} onClose={() => setIsSidebarOpen(false)} />
            </div>
            <div className={`flex-1 flex flex-col overflow-hidden ${document.body.classList.contains('barcode-scanner-active') ? '' : 'transition-all duration-300'}`}>
                <header className="bg-white shadow-sm flex flex-col z-10 safe-top scanner-hide">
                    <div className="h-16 flex items-center justify-between px-4 lg:px-6">
                        <div className="flex items-center gap-3">
                            <button
                                onClick={() => setIsSidebarOpen(true)}
                                className="lg:hidden p-2 text-gray-500 hover:bg-gray-100 rounded-lg transition-colors"
                            >
                                <Menu size={24} />
                            </button>
                            <div className="flex flex-col">
                                <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2 leading-tight py-0.5">
                                    <span className="text-blue-600 truncate">{t('welcome')}</span>
                                    <span className="truncate">{user?.businessName || 'SmartBIZ'}</span>

                                    {/* Header Support Icon - Visible everywhere */}
                                    <a
                                        href="https://wa.me/94763775923"
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="ml-1 p-1.5 text-blue-500 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all group relative"
                                        title={t('customerSupport')}
                                    >
                                        <MessageCircle size={18} strokeWidth={2.5} className="group-hover:scale-110 transition-transform" />
                                        <span className="absolute -top-1 -right-1 w-2 h-2 bg-blue-500 rounded-full animate-pulse border-2 border-white"></span>

                                        {/* Hover Label - Premium Tooltip (Matched to Floating Button style) */}
                                        <div className="absolute left-full ml-3 top-1/2 -translate-y-1/2 bg-white/80 backdrop-blur-md px-4 py-2 rounded-xl shadow-2xl border border-white/20 opacity-0 group-hover:opacity-100 transition-all duration-300 transform translate-x-4 group-hover:translate-x-0 pointer-events-none z-[110]">
                                            <p className="text-[10px] font-black text-gray-800 whitespace-nowrap uppercase tracking-wider leading-tight">{t('customerSupport')}</p>
                                            <p className="text-[9px] text-blue-600 font-bold leading-tight mt-0.5 whitespace-nowrap">{t('supportTooltip')}</p>
                                        </div>
                                    </a>
                                </h2>
                                <p className="text-[10px] text-gray-500 capitalize leading-relaxed mt-0.5">{formatDate(currentDate)}</p>
                            </div>
                        </div>

                        <div className="flex items-center space-x-3">
                            {/* Modern Granular Trial Countdown - Right Aligned */}
                            {trialInfo?.isTrial && (
                                <button
                                    onClick={() => setShowPurchaseModal(true)}
                                    className="flex items-center gap-1.5 lg:gap-3 pl-1 pr-2 lg:pr-4 py-1 lg:py-1.5 bg-[#FFF8E7] hover:bg-[#FFF2D1] border border-amber-200/50 rounded-xl lg:rounded-2xl transition-all duration-300 group shadow-sm hover:shadow-md"
                                >
                                    <div className="w-8 h-8 lg:w-9 lg:h-9 bg-amber-500 rounded-lg lg:rounded-xl flex items-center justify-center text-white shadow-lg shadow-amber-500/20 group-hover:rotate-12 transition-transform">
                                        <Calendar size={16} lg:size={18} strokeWidth={2.5} />
                                    </div>
                                    <div className="flex flex-col items-start leading-tight">
                                        <div className="flex items-center gap-1 lg:gap-1.5">
                                            <span className="text-[9px] lg:text-[10px] font-black text-amber-600 uppercase tracking-widest leading-none">
                                                {t('trialActive')}
                                            </span>
                                            <span className="w-1 lg:w-1.5 h-1 lg:h-1.5 bg-amber-500 rounded-full animate-pulse"></span>
                                        </div>
                                        <div className="flex items-baseline gap-1">
                                            <span className="text-xs lg:text-sm font-black text-gray-900 tabular-nums">
                                                {timeLeft ? (
                                                    <>
                                                        {timeLeft.days}d {timeLeft.hours}h
                                                        <span className="hidden sm:inline"> {timeLeft.mins}m</span>
                                                    </>
                                                ) : `${trialInfo.daysLeft}d left`}
                                            </span>
                                            <span className="hidden lg:block text-[10px] font-bold text-amber-700/60 uppercase">{t('remaining')}</span>
                                        </div>
                                    </div>
                                </button>
                            )}

                            <div className="h-8 w-px bg-gray-100 mx-1 hidden sm:block"></div>

                            <div className="flex items-center gap-2.5 px-3 py-1.5 bg-blue-50/50 border border-blue-100/50 rounded-2xl group transition-all hover:bg-blue-50">
                                <div className="relative">
                                    <div className="w-8 h-8 rounded-xl bg-gradient-to-tr from-blue-600 to-blue-400 flex items-center justify-center text-white shadow-sm group-hover:scale-105 transition-transform">
                                        <User size={18} strokeWidth={2.5} />
                                    </div>
                                    <span className="absolute -bottom-0.5 -right-0.5 w-3 h-3 bg-green-500 border-2 border-white rounded-full"></span>
                                </div>
                                <div className="flex flex-col">
                                    <span className="text-[10px] font-black text-gray-900 leading-none uppercase tracking-tight">{user?.username || 'Admin'}</span>
                                    <span className="text-[9px] font-bold text-green-600 leading-none mt-1 uppercase tracking-widest">Active</span>
                                </div>
                            </div>
                            <button
                                onClick={logout}
                                className="p-1.5 sm:p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-xl transition-all"
                                title={t('logout')}
                            >
                                <LogOut size={18} className="sm:w-[20px] sm:h-[20px]" />
                            </button>
                        </div>
                    </div>
                </header>

                {/* Dec 31 Year-End Backup Warning Banner */}
                {showBackupBanner && (
                    <div className="bg-gradient-to-r from-amber-500 via-orange-500 to-amber-600 text-white px-4 py-3 shadow-md flex flex-col sm:flex-row items-center justify-between gap-3 animate-in fade-in slide-in-from-top duration-300 z-20">
                        <div className="flex items-center gap-3">
                            <div className="w-9 h-9 bg-white/20 rounded-xl flex items-center justify-center shrink-0">
                                <AlertTriangle size={20} className="text-white animate-pulse" />
                            </div>
                            <div>
                                <h4 className="font-extrabold text-sm leading-tight">{t('dec31BackupTitle')}</h4>
                                <p className="text-xs text-white/90 font-medium">{t('dec31BackupMsg')}</p>
                            </div>
                        </div>
                        <div className="flex items-center gap-2 shrink-0 w-full sm:w-auto justify-end">
                            <button
                                onClick={handleBackupNow}
                                className="px-4 py-2 bg-white text-amber-800 font-extrabold rounded-xl text-xs hover:bg-amber-50 transition-all flex items-center gap-1.5 shadow-sm"
                            >
                                <Download size={14} /> {t('backupNowBtn')}
                            </button>
                            <button
                                onClick={handleAcknowledgeBackup}
                                className="px-4 py-2 bg-black/20 hover:bg-black/30 text-white font-extrabold rounded-xl text-xs transition-all flex items-center gap-1.5"
                            >
                                <Check size={14} /> {t('okBtn')}
                            </button>
                        </div>
                    </div>
                )}

                <main className="flex-1 overflow-auto p-4 lg:p-6 relative">
                    <Outlet />

                    {/* Global AI Chat Assistant */}
                    <GlobalAIChat />
                </main>
            </div>

            {/* Purchase License Modal */}
            {showPurchaseModal && createPortal(
                <div className="fixed inset-0 z-[1200] flex items-end sm:items-center justify-center p-4 top-safe-top bottom-safe-bottom">
                    <div
                        className="absolute inset-0 bg-gray-900/60 backdrop-blur-sm animate-in fade-in duration-300"
                        onClick={() => setShowPurchaseModal(false)}
                    ></div>
                    <div className="relative w-full max-w-md max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden animate-in fade-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 sm:zoom-in duration-300">
                        {/* Scrollable Container */}
                        <div className="flex-1 overflow-y-auto custom-scrollbar">
                            {/* Decorative Top Bar */}
                            <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-blue-600 via-cyan-500 to-indigo-600"></div>

                            <button
                                onClick={() => setShowPurchaseModal(false)}
                                className="absolute top-5 right-5 p-1.5 text-red-500 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all z-[210] border-2 border-transparent hover:border-red-100/50 group"
                            >
                                <X size={20} strokeWidth={3} className="group-hover:scale-110 transition-transform" />
                            </button>

                            <div className="p-8">
                                <div className="w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-6 mx-auto">
                                    <ShieldCheck size={40} className="text-blue-600" />
                                </div>

                                <div className="text-center mb-8">
                                    <h3 className="text-2xl font-black text-gray-900 mb-3">{t('purchaseTitle')}</h3>
                                    <p className="text-sm text-gray-500 leading-relaxed font-medium">
                                        {t('purchaseDesc')}
                                    </p>
                                </div>

                                <div className="space-y-4">
                                    <a
                                        href={`https://wa.me/94763775923?text=${encodeURIComponent(
                                            `Hello SmartBIZ! I want to buy a lifetime license key. 
My System ID is: ${systemId}`
                                        )}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="w-full py-4 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-black rounded-2xl shadow-[0_10px_20px_-5px_rgba(37,99,235,0.4)] flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-[0.98] transition-all"
                                    >
                                        <MessageCircle size={22} className="fill-white/20" />
                                        <span>{t('buyNow')} (WhatsApp)</span>
                                    </a>

                                    <div className="relative py-2 flex items-center">
                                        <div className="flex-grow border-t border-gray-100"></div>
                                        <span className="flex-shrink mx-4 text-gray-400 text-[10px] font-bold uppercase tracking-widest">OR ACTIVATE KEY</span>
                                        <div className="flex-grow border-t border-gray-100"></div>
                                    </div>

                                    <div className="space-y-3">
                                        <div className="relative">
                                            <input
                                                type="text"
                                                value={activationKey}
                                                onChange={(e) => setActivationKey(e.target.value.toUpperCase())}
                                                placeholder="XXXX-XXXX-XXXX-XXXX"
                                                className="w-full px-5 py-3.5 bg-gray-50 border border-gray-200 rounded-2xl outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all font-mono text-center tracking-widest uppercase placeholder:font-sans placeholder:tracking-normal placeholder:text-gray-400"
                                            />
                                        </div>

                                        {activationError && (
                                            <p className="text-[11px] text-red-500 font-bold text-center animate-shake">
                                                {activationError}
                                            </p>
                                        )}

                                        <button
                                            onClick={handleActivate}
                                            disabled={activationLoading || !activationKey}
                                            className="w-full py-3.5 bg-gray-900 hover:bg-black text-white font-bold rounded-2xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-2"
                                        >
                                            {activationLoading ? (
                                                <div className="w-5 h-5 border-2 border-white/20 border-t-white rounded-full animate-spin"></div>
                                            ) : (
                                                <>
                                                    <ShieldCheck size={18} />
                                                    <span>Activate Full Version</span>
                                                </>
                                            )}
                                        </button>
                                    </div>

                                </div>
                            </div>

                            {/* Customer Feedback Section */}
                            <div className="bg-blue-50/50 px-8 py-6 border-t border-blue-100/50">
                                <div className="space-y-3">
                                    <div className="flex items-center gap-2 mb-1">
                                        <div className="w-6 h-6 bg-blue-600 rounded-lg flex items-center justify-center text-white">
                                            <MessageCircle size={14} />
                                        </div>
                                        <span className="text-[11px] font-black text-gray-900 uppercase tracking-wider">{t('feedbackTitle')}</span>
                                    </div>
                                    <textarea
                                        value={feedback}
                                        onChange={(e) => setFeedback(e.target.value)}
                                        placeholder={t('feedbackPlaceholder')}
                                        className="w-full h-20 px-4 py-3 bg-white border border-blue-200/60 rounded-xl text-xs outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-400 transition-all resize-none placeholder:text-gray-400 font-medium"
                                    />
                                    <button
                                        onClick={handleSendFeedback}
                                        disabled={!feedback.trim()}
                                        className="w-full py-2.5 bg-blue-600 hover:bg-blue-700 text-white text-[10px] font-black rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-sm uppercase tracking-widest"
                                    >
                                        <MessageCircle size={14} />
                                        {t('sendFeedback')}
                                    </button>
                                </div>
                            </div>

                            {/* Bottom Info */}
                            <div className="bg-gray-50 px-8 py-5 border-t border-gray-100 text-center space-y-3">
                                <div className="flex flex-col items-center gap-1">
                                    <span className="text-[9px] text-gray-400 uppercase font-black tracking-widest">Your System ID</span>
                                    <span className="text-xs font-mono font-black text-blue-600 bg-blue-50 px-3 py-1 rounded-full border border-blue-100">{systemId}</span>
                                </div>

                                <p className="text-[11px] text-red-600 font-black uppercase tracking-tight leading-tight bg-red-50 py-2.5 px-4 rounded-xl border border-red-200 shadow-sm">
                                    {t('trialCheatWarning')}
                                </p>
                                <p className="text-[10px] text-gray-400 font-bold uppercase tracking-[2px]">
                                    Secured by SmartBIZ Licensing
                                </p>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default MainLayout;
