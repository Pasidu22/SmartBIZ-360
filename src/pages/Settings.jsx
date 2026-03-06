import React, { useState } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Save, RefreshCw, AlertTriangle, Cloud, HelpCircle, HardDrive, Settings as SettingsIcon, Globe, ShoppingCart, Plus, Clock, TrendingUp, LayoutDashboard, ListChecks, Package, Briefcase } from 'lucide-react';

const Settings = () => {
    const { t, language, setLanguage } = useLanguage();
    const { businessProfile, updateBusinessProfile } = useAuth();
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');

    const [businessData, setBusinessData] = useState({
        name: businessProfile?.name || 'SmartBIZ 360',
        address: businessProfile?.address || 'Sri Lanka',
        phone1: businessProfile?.phone1 || '+94 xxx xxx xxx',
        phone2: businessProfile?.phone2 || '',
        taxRate: businessProfile?.taxRate || 0,
        logo: businessProfile?.logo || ''
    });

    const handleLogoUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            const reader = new FileReader();
            reader.onloadend = () => {
                setBusinessData(prev => ({ ...prev, logo: reader.result }));
            };
            reader.readAsDataURL(file);
        }
    };

    const saveBusinessProfile = () => {
        setLoading(true);
        updateBusinessProfile(businessData);
        setMessage('Business Profile updated successfully!');
        setTimeout(() => setMessage(''), 3000);
        setLoading(false);
    };

    const handleBackup = async () => {
        setLoading(true);
        setMessage('');
        try {
            const result = await window.api.backupData();
            if (result.success) {
                setMessage(`${t('backupSuccess')} ${result.path}`);
            } else if (!result.cancelled) {
                setMessage(`${t('backupFail')} ${result.error}`);
            }
        } catch (error) {
            setMessage(`Error: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleRestore = async () => {
        if (!confirm(t('restoreConfirm'))) {
            return;
        }

        setLoading(true);
        setMessage('');
        try {
            const result = await window.api.restoreData();
            if (result.success) {
                setMessage(t('restoreSuccess'));
            } else if (!result.cancelled) {
                setMessage(`${t('restoreFail')} ${result.error}`);
            }
        } catch (error) {
            setMessage(`Error: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    return (
        <div className="h-full flex flex-col p-6 space-y-8 overflow-y-auto">
            <h1 className="text-3xl font-bold text-gray-800 flex items-center gap-3">
                <HardDrive className="text-gray-600" />
                {t('systemMaintenance')}
            </h1>

            {/* Status Message */}
            {message && (
                <div className={`p-4 rounded-lg flex items-center gap-3 ${message.includes('success') ? 'bg-green-100 text-green-800' : 'bg-red-100 text-red-800'}`}>
                    {message.includes('success') ? <Save size={20} /> : <AlertTriangle size={20} />}
                    <span className="font-medium">{message}</span>
                </div>
            )}

            {/* Business Profile Settings */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <SettingsIcon className="text-blue-600" />
                    {t('businessProfile')}
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    <div className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('businessName')}</label>
                            <input
                                type="text"
                                value={businessData.name}
                                onChange={(e) => setBusinessData({ ...businessData, name: e.target.value })}
                                className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                {t('phone1')}
                            </label>
                            <input
                                type="text"
                                value={businessData.phone1}
                                onChange={(e) => setBusinessData({ ...businessData, phone1: e.target.value })}
                                className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                placeholder="+94 xxx xxx xxx"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                {t('phone2')}
                            </label>
                            <input
                                type="text"
                                value={businessData.phone2}
                                onChange={(e) => setBusinessData({ ...businessData, phone2: e.target.value })}
                                className="w-full p-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                placeholder="+94 xxx xxx xxx"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                {t('taxRate')}
                            </label>
                            <input
                                type="text"
                                value={businessData.taxRate === 0 ? '' : businessData.taxRate}
                                onChange={(e) => {
                                    const val = e.target.value;
                                    if (val === '') {
                                        setBusinessData({ ...businessData, taxRate: 0 });
                                    } else if (!isNaN(val)) {
                                        setBusinessData({ ...businessData, taxRate: val });
                                    }
                                }}
                                onBlur={(e) => {
                                    setBusinessData({ ...businessData, taxRate: parseFloat(e.target.value) || 0 });
                                }}
                                className="w-full p-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                placeholder="0.00"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('address')}</label>
                            <input
                                type="text"
                                value={businessData.address}
                                onChange={(e) => setBusinessData({ ...businessData, address: e.target.value })}
                                className="w-full p-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>

                    </div>

                    <div className="flex flex-col items-center justify-center border-2 border-dashed border-gray-300 rounded-xl p-6 bg-gray-50">
                        {businessData.logo ? (
                            <img src={businessData.logo} alt={t('uploadLogo')} className="h-24 object-contain mb-4" />
                        ) : (
                            <div className="h-24 w-24 bg-gray-200 rounded-full flex items-center justify-center mb-4 text-gray-400">
                                <SettingsIcon size={40} />
                            </div>
                        )}
                        <label className="cursor-pointer bg-blue-600 text-white px-4 py-2 rounded-lg hover:bg-blue-700 transition">
                            {t('uploadLogo')}
                            <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                        </label>
                        <p className="text-xs text-gray-500 mt-2">{t('logoDesc')}</p>
                    </div>
                </div>
                <div className="mt-6 flex justify-end">
                    <button
                        onClick={saveBusinessProfile}
                        disabled={loading}
                        className="bg-green-600 text-white px-6 py-2 rounded-lg font-bold hover:bg-green-700 transition flex items-center gap-2"
                    >
                        <Save size={18} />
                        {t('saveProfile')}
                    </button>
                </div>
            </div>

            {/* General Settings */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                    <SettingsIcon className="text-gray-600" />
                    {t('generalSettings')}
                </h2>
                <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                    <div>
                        <p className="font-medium text-gray-700">{t('language')}</p>
                        <p className="text-sm text-gray-500">{t('langDesc')}</p>
                    </div>
                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setLanguage('en')}
                            className={`px-4 py-2 rounded-lg font-medium transition-colors ${language === 'en' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            English
                        </button>
                        <button
                            onClick={() => setLanguage('si')}
                            className={`px-4 py-2 rounded-lg font-medium transition-colors ${language === 'si' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            සිංහල
                        </button>
                        <button
                            onClick={() => setLanguage('ta')}
                            className={`px-4 py-2 rounded-lg font-medium transition-colors ${language === 'ta' ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-700 hover:bg-gray-200'}`}
                        >
                            தமிழ்
                        </button>
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                {/* Local Backup & Restore */}
                <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100">
                    <h2 className="text-xl font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <Save className="text-blue-600" />
                        {t('backupRestore')}
                    </h2>
                    <p className="text-gray-500 mb-6">
                        {t('backupDesc')}
                    </p>

                    <div className="space-y-4">
                        <button
                            onClick={handleBackup}
                            disabled={loading}
                            className="w-full flex items-center justify-center gap-3 bg-blue-600 hover:bg-blue-700 text-white py-4 rounded-xl font-bold text-lg transition-colors shadow-md disabled:opacity-50"
                        >
                            <Save size={24} />
                            {loading ? t('processing') : t('backupBtn')}
                        </button>

                        <div className="pt-4 border-t border-gray-100">
                            <button
                                onClick={handleRestore}
                                disabled={loading}
                                className="w-full flex items-center justify-center gap-3 bg-white hover:bg-red-50 text-red-600 border-2 border-red-100 py-3 rounded-xl font-bold transition-colors"
                            >
                                <RefreshCw size={20} />
                                {t('restoreBtn')}
                            </button>
                            <p className="text-xs text-center text-red-400 mt-2 flex items-center justify-center gap-1">
                                <AlertTriangle size={12} />
                                {t('restoreWarning')}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Cloud & Safety Guide */}
                <div className="bg-gradient-to-br from-purple-50 to-blue-50 p-8 rounded-xl border border-purple-100">
                    <h2 className="text-xl font-bold text-purple-900 mb-4 flex items-center gap-2">
                        <Cloud className="text-purple-600" />
                        {t('cloudGuide')}
                    </h2>
                    <p className="text-purple-700 mb-4 font-medium">
                        {t('cloudDesc')}
                    </p>

                    <div className="space-y-4 text-sm text-gray-600 bg-white/50 p-4 rounded-lg">
                        <div className="flex items-start gap-3">
                            <span className="bg-purple-200 text-purple-800 font-bold rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0">1</span>
                            <p>{t('step1')}</p>
                        </div>
                        <div className="flex items-start gap-3">
                            <span className="bg-purple-200 text-purple-800 font-bold rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0">2</span>
                            <p>{t('step2')}</p>
                        </div>
                        <div className="flex items-start gap-3">
                            <span className="bg-purple-200 text-purple-800 font-bold rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0">3</span>
                            <p>{t('step3')}</p>
                        </div>
                        <div className="flex items-start gap-3">
                            <span className="bg-green-200 text-green-800 font-bold rounded-full w-6 h-6 flex items-center justify-center flex-shrink-0">✓</span>
                            <p>{t('step4')}</p>
                        </div>
                    </div>

                    <div className="mt-6 flex items-center gap-2 text-purple-600 text-xs">
                        <HelpCircle size={14} />
                        {t('recommended')}
                    </div>
                </div>
            </div>

            {/* Guidance Section */}
            <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-3">
                    <HelpCircle className="text-blue-600" size={28} />
                    {t('userGuidance')}
                </h2>

                <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
                    {/* Dashboard Guidance */}
                    <div className="space-y-3 p-4 bg-gray-50 rounded-xl border border-gray-100">
                        <h3 className="text-lg font-bold text-gray-900 flex items-center gap-2">
                            <LayoutDashboard size={20} className="text-blue-600" />
                            {t('dashboardTitleGuidance')}
                        </h3>
                        <p className="text-sm text-gray-700 leading-relaxed">{t('dashboardDescGuidance')}</p>
                        <p className="text-xs font-bold text-blue-700 pt-2 border-t border-gray-100">{t('dashboardImportance')}</p>
                    </div>

                    {/* POS Guidance */}
                    <div className="space-y-3 p-4 bg-blue-50/50 rounded-xl border border-blue-100">
                        <h3 className="text-lg font-bold text-blue-900 flex items-center gap-2">
                            <ShoppingCart size={20} className="text-blue-600" />
                            {t('posTitleGuidance')}
                        </h3>
                        <p className="text-sm text-gray-700 leading-relaxed">{t('posDescGuidance')}</p>
                        <p className="text-xs font-bold text-blue-700 pt-2 border-t border-blue-100">{t('posImportance')}</p>
                    </div>

                    {/* Products Guidance */}
                    <div className="space-y-3 p-4 bg-purple-50/50 rounded-xl border border-purple-100">
                        <h3 className="text-lg font-bold text-purple-900 flex items-center gap-2">
                            <Package size={20} className="text-purple-600" />
                            {t('productsTitleGuidance')}
                        </h3>
                        <p className="text-sm text-gray-700 leading-relaxed">{t('productsDescGuidance')}</p>
                        <p className="text-xs font-bold text-purple-700 pt-2 border-t border-purple-100">{t('productsImportance')}</p>
                    </div>

                    {/* Sales History Guidance */}
                    <div className="space-y-3 p-4 bg-green-50/50 rounded-xl border border-green-100">
                        <h3 className="text-lg font-bold text-green-900 flex items-center gap-2">
                            <ListChecks size={20} className="text-green-600" />
                            {t('salesTitleGuidance')}
                        </h3>
                        <p className="text-sm text-gray-700 leading-relaxed">{t('salesDescGuidance')}</p>
                        <p className="text-xs font-bold text-green-700 pt-2 border-t border-green-100">{t('salesImportance')}</p>
                    </div>

                    {/* Expenses Guidance */}
                    <div className="space-y-3 p-4 bg-rose-50/50 rounded-xl border border-rose-100">
                        <h3 className="text-lg font-bold text-rose-900 flex items-center gap-2">
                            <Briefcase size={20} className="text-rose-600" />
                            {t('expensesTitleGuidance')}
                        </h3>
                        <p className="text-sm text-gray-700 leading-relaxed">{t('expensesDescGuidance')}</p>
                        <p className="text-xs font-bold text-rose-700 pt-2 border-t border-rose-100">{t('expensesImportance')}</p>
                    </div>

                    {/* PnL Guidance */}
                    <div className="space-y-3 p-4 bg-orange-50/50 rounded-xl border border-orange-100">
                        <h3 className="text-lg font-bold text-orange-900 flex items-center gap-2">
                            <TrendingUp size={20} className="text-orange-600" />
                            {t('pnlTitleGuidance')}
                        </h3>
                        <p className="text-sm text-gray-700 leading-relaxed">{t('pnlDescGuidance')}</p>
                        <p className="text-xs font-bold text-orange-700 pt-2 border-t border-orange-100">{t('pnlImportance')}</p>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Settings;
