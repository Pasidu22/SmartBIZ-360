import React, { useState, useEffect } from 'react';
import * as db from '../services/db';
import { ShieldCheck, MessageCircle, Lock, Calendar } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';

const TrialExpired = ({ onActivationSuccess }) => {
    const { t } = useLanguage();
    const [systemId, setSystemId] = useState('Loading...');
    const [activationKey, setActivationKey] = useState('');
    const [loading, setLoading] = useState(false);
    const [error, setError] = useState('');
    const [feedback, setFeedback] = useState('');

    useEffect(() => {
        const fetchSystemId = async () => {
            try {
                const res = await db.getSystemID();
                setSystemId(res.systemId || '');
            } catch (err) { }
        };
        fetchSystemId();
    }, []);

    const handleActivate = async () => {
        if (!activationKey) return;
        setLoading(true);
        setError('');
        try {
            const res = await db.activateLicense(activationKey);
            if (res.success) {
                onActivationSuccess();
            } else {
                setError(t('invalidKey') || 'Invalid License Key');
            }
        } catch (e) {
            setError('Activation failed');
        } finally {
            setLoading(false);
        }
    };

    const handleSendFeedback = () => {
        if (!feedback.trim()) return;
        const url = `https://wa.me/94763775923?text=${encodeURIComponent(feedback)}`;
        window.open(url, '_blank');
        setFeedback('');
    };

    return (
        <div className="min-h-screen bg-gray-900/95 backdrop-blur-md flex items-center justify-center p-4">
            <div className="relative w-full max-w-md max-h-[90vh] flex flex-col bg-white rounded-2xl shadow-2xl overflow-hidden animate-in zoom-in-95 duration-300">
                {/* Scrollable Container */}
                <div className="flex-1 overflow-y-auto custom-scrollbar">
                    {/* Decorative Top Bar */}
                    <div className="absolute top-0 left-0 w-full h-3 bg-gradient-to-r from-red-600 via-orange-500 to-indigo-600"></div>

                    <div className="p-10">
                        <div className="w-20 h-20 bg-red-50 rounded-3xl flex items-center justify-center mb-8 mx-auto shadow-inner">
                            <Calendar size={48} className="text-red-500" strokeWidth={1.5} />
                        </div>

                        <div className="text-center mb-10">
                            <h3 className="text-3xl font-black text-gray-900 mb-4 tracking-tight">
                                {t('trialExpiredTitle') || "Trial Period Over"}
                            </h3>
                            <p className="text-sm text-gray-500 leading-relaxed font-semibold px-4">
                                {t('trialExpiredDesc') || "Your 14-day free trial has finished. Please activate the full version to continue using the system."}
                            </p>
                        </div>

                        <div className="space-y-6">
                            <a
                                href={`https://wa.me/94763775923?text=${encodeURIComponent(
                                    `Hello SmartBIZ! My trial period is over. I want to buy a lifetime license key. 
My System ID is: ${systemId}`
                                )}`}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="w-full py-5 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-black rounded-2xl shadow-[0_15px_30px_-10px_rgba(37,99,235,0.4)] flex items-center justify-center gap-3 hover:scale-[1.02] active:scale-[0.98] transition-all text-lg"
                            >
                                <MessageCircle size={24} className="fill-white/20" />
                                <span>{t('buyNow')} (WhatsApp)</span>
                            </a>

                            <div className="relative py-2 flex items-center">
                                <div className="flex-grow border-t border-gray-100"></div>
                                <span className="flex-shrink mx-4 text-gray-400 text-[10px] font-black uppercase tracking-[3px]">ACTIVATE SYSTEM</span>
                                <div className="flex-grow border-t border-gray-100"></div>
                            </div>

                            <div className="space-y-4">
                                <div className="relative group">
                                    <input
                                        type="text"
                                        value={activationKey}
                                        onChange={(e) => setActivationKey(e.target.value.toUpperCase())}
                                        placeholder="XXXX-XXXX-XXXX-XXXX"
                                        className="w-full px-6 py-4 bg-gray-50 border-2 border-gray-100 rounded-2xl outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-500 transition-all font-mono text-center tracking-widest uppercase text-lg placeholder:font-sans placeholder:tracking-normal placeholder:text-gray-400 group-hover:border-gray-200"
                                    />
                                </div>

                                {error && (
                                    <p className="text-xs text-red-500 font-bold text-center">
                                        {error}
                                    </p>
                                )}

                                <button
                                    onClick={handleActivate}
                                    disabled={loading || !activationKey}
                                    className="w-full py-4 bg-gray-900 hover:bg-black text-white font-black rounded-2xl shadow-xl transition-all disabled:opacity-50 disabled:cursor-not-allowed flex items-center justify-center gap-3"
                                >
                                    {loading ? (
                                        <div className="w-6 h-6 border-3 border-white/20 border-t-white rounded-full animate-spin"></div>
                                    ) : (
                                        <>
                                            <ShieldCheck size={22} />
                                            <span>Unlock Full Version</span>
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>

                    {/* Customer Feedback Section */}
                    <div className="bg-blue-50/50 px-10 py-7 border-t border-blue-100/50">
                        <div className="space-y-4">
                            <div className="flex items-center gap-2.5">
                                <div className="w-8 h-8 bg-blue-600 rounded-xl flex items-center justify-center text-white shadow-lg shadow-blue-600/20">
                                    <MessageCircle size={18} />
                                </div>
                                <span className="text-xs font-black text-gray-900 uppercase tracking-widest">{t('feedbackTitle')}</span>
                            </div>
                            <textarea
                                value={feedback}
                                onChange={(e) => setFeedback(e.target.value)}
                                placeholder={t('feedbackPlaceholder')}
                                className="w-full h-24 px-5 py-4 bg-white border border-blue-200/60 rounded-2xl text-sm outline-none focus:ring-4 focus:ring-blue-500/10 focus:border-blue-400 transition-all resize-none placeholder:text-gray-400 font-medium leading-relaxed shadow-inner"
                            />
                            <button
                                onClick={handleSendFeedback}
                                disabled={!feedback.trim()}
                                className="w-full py-3.5 bg-blue-600 hover:bg-blue-700 text-white text-xs font-black rounded-xl transition-all disabled:opacity-50 flex items-center justify-center gap-2 shadow-lg shadow-blue-600/20 uppercase tracking-widest"
                            >
                                <MessageCircle size={18} />
                                {t('sendFeedback')}
                            </button>
                        </div>
                    </div>

                    {/* Bottom Info */}
                    <div className="bg-gray-50 px-10 py-6 border-t border-gray-100 text-center space-y-4">
                        <div className="flex flex-col items-center gap-2">
                            <span className="text-[10px] text-gray-400 uppercase font-black tracking-widest">Your System ID</span>
                            <span className="text-sm font-mono font-black text-blue-600 bg-blue-50 px-4 py-1.5 rounded-full border border-blue-100 select-all shadow-sm">{systemId}</span>
                        </div>

                        <p className="text-[10px] text-red-600 font-black uppercase tracking-tight leading-tight bg-red-50 py-3 px-4 rounded-xl border border-red-100 italic">
                            {t('trialCheatWarning')}
                        </p>

                        <div className="text-[10px] text-gray-400 font-black uppercase tracking-[4px] pt-2">
                            SmartBIZ 360
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default TrialExpired;
