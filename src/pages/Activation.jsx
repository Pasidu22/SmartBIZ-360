import React, { useState, useEffect } from 'react';
import { ShieldCheck, Key, Lock, Phone } from 'lucide-react';
import logo from '../assets/smartbiz_logo.png';
import { useLanguage } from '../contexts/LanguageContext';

const Activation = ({ onActivationSuccess }) => {
    const { t } = useLanguage();
    const [systemId, setSystemId] = useState('Loading...');
    const [licenseKey, setLicenseKey] = useState('');
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    useEffect(() => {
        const fetchSystemId = async () => {
            try {
                const result = await window.api.getSystemID();
                setSystemId(result.systemId);
            } catch (err) {
                console.error("Failed to get System ID", err);
                setSystemId("Error");
            }
        };
        fetchSystemId();
    }, []);

    const handleActivate = async (e) => {
        e.preventDefault();
        setLoading(true);
        setError('');

        try {
            const result = await window.api.activateLicense(licenseKey);
            if (result.success) {
                onActivationSuccess();
            } else {
                setError(t('invalidKey') || "Invalid License Key");
            }
        } catch (err) {
            setError("Activation Failed");
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#0a0f1c]">
            <div className="w-full max-w-lg bg-[#111827] border border-gray-800 p-8 rounded-2xl shadow-2xl relative overflow-hidden">
                {/* Decorative Gradient Background Glow */}
                <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-red-600 via-orange-500 to-yellow-500"></div>
                <div className="absolute -top-24 -right-24 w-48 h-48 bg-orange-500/10 rounded-full blur-3xl"></div>
                <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-red-600/10 rounded-full blur-3xl"></div>

                <div className="text-center mb-8 relative z-10">
                    <img src={logo} alt="SmartBIZ Logo" className="h-20 mx-auto mb-4 object-contain drop-shadow-lg" />
                    <h1 className="text-2xl font-bold text-white mb-2">
                        {t('activationRequired') || "Activation Required"}
                    </h1>
                    <p className="text-gray-400 text-sm">
                        {t('activationDesc') || "This system is locked to this machine. Please enter your license key to continue."}
                    </p>
                </div>

                <div className="bg-gray-900/50 p-4 rounded-lg border border-gray-700 mb-6 relative z-10">
                    <div className="flex items-center justify-between mb-2">
                        <span className="text-xs text-gray-500 uppercase tracking-widest">{t('systemId') || "System ID"}</span>
                        <Lock size={14} className="text-gray-500" />
                    </div>
                    <div className="text-xl font-mono text-cyan-400 font-bold tracking-wider select-all text-center">
                        {systemId}
                    </div>
                    <p className="text-xs text-center text-gray-500 mt-2">
                        {t('sendIdMsg') || "Send this ID to your administrator to receive your key."}
                    </p>
                </div>

                {error && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-500 p-3 rounded-lg mb-6 text-sm text-center">
                        {error}
                    </div>
                )}

                <form onSubmit={handleActivate} className="space-y-5 relative z-10">
                    <div>
                        <label className="block text-xs font-medium text-gray-400 mb-1 uppercase tracking-wider">
                            {t('licenseKey') || "License Key"}
                        </label>
                        <div className="relative">
                            <div className="absolute inset-y-0 left-0 pl-3 flex items-center pointer-events-none">
                                <Key size={18} className="text-gray-500" />
                            </div>
                            <input
                                type="text"
                                value={licenseKey}
                                onChange={(e) => setLicenseKey(e.target.value.toUpperCase())}
                                className="w-full pl-10 pr-4 py-3 bg-gray-900 border border-gray-700 text-white rounded-lg focus:ring-2 focus:ring-orange-500 focus:border-transparent outline-none transition-all placeholder-gray-600 font-mono tracking-widest uppercase"
                                placeholder="XXXX-XXXX-XXXX-XXXX"
                            />
                        </div>
                    </div>

                    <div className="flex flex-col gap-3">
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3.5 bg-gradient-to-r from-orange-600 to-red-500 hover:from-orange-500 hover:to-red-400 text-white font-bold rounded-lg shadow-lg shadow-orange-500/20 transition-all transform active:scale-[0.98] flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                        >
                            {loading ? t('processing') : (
                                <>
                                    <ShieldCheck size={20} />
                                    {t('activateBtn') || "Activate System"}
                                </>
                            )}
                        </button>

                        <div className="relative py-2 flex items-center">
                            <div className="flex-grow border-t border-gray-800"></div>
                            <span className="flex-shrink mx-4 text-gray-600 text-[10px] font-bold uppercase tracking-widest">OR</span>
                            <div className="flex-grow border-t border-gray-800"></div>
                        </div>

                        <button
                            type="button"
                            onClick={async () => {
                                setLoading(true);
                                try {
                                    const res = await window.api.startTrial();
                                    if (res.success) onActivationSuccess();
                                    else setError(res.error);
                                } catch (e) {
                                    setError("Trial Failed to Start");
                                } finally {
                                    setLoading(false);
                                }
                            }}
                            disabled={loading}
                            className="w-full py-3 bg-gray-800 text-gray-300 font-bold rounded-lg hover:bg-gray-700 transition-all border border-gray-700 flex flex-col items-center justify-center p-2"
                        >
                            <span className="text-sm">{t('startTrial')}</span>
                            <span className="text-[10px] text-gray-500 font-medium">{t('trialNotice')}</span>
                            <span className="text-[11px] text-red-500 font-black uppercase tracking-tight mt-2 text-center leading-tight bg-red-500/5 py-1.5 px-3 rounded-lg border border-red-500/10 w-full">
                                {t('trialCheatWarning')}
                            </span>
                        </button>
                    </div>
                </form>

                <div className="mt-8 pt-6 border-t border-gray-800 text-center space-y-4">
                    <a
                        href={`https://wa.me/94763775923?text=${encodeURIComponent(
                            `Hello SmartBIZ! I want to buy a lifetime license key. 
My System ID is: ${systemId}`
                        )}`}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="flex items-center justify-center gap-2 text-cyan-400 font-bold hover:text-cyan-300 transition-colors group"
                    >
                        <Phone size={16} className="group-hover:scale-110 transition-transform" />
                        <span>{t('buyNow')} (WhatsApp)</span>
                    </a>

                    <div className="text-gray-600 text-[10px] font-bold uppercase tracking-widest">
                        SmartBIZ 360 &copy; 2026
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Activation;
