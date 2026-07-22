import React, { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { showAlert, showConfirm, backupData, restoreData } from '../services/nativeService';
import { Save, RefreshCw, AlertTriangle, Cloud, HelpCircle, HardDrive, Settings as SettingsIcon, Globe, ShoppingCart, Plus, Clock, TrendingUp, LayoutDashboard, ListChecks, Package, Briefcase, Wifi, WifiOff, Check, ShieldAlert, LogOut } from 'lucide-react';
import * as db from '../services/db';
import { startSync, stopSync, getSyncStatus } from '../services/syncManager';
import * as importService from '../services/importService';
import { Download as DownloadIcon, FileUp, Info, X, Zap, CreditCard } from 'lucide-react';
import * as ai from '../services/openAiService';
import { formatCurrency } from '../utils/formatters';
import UserManagement from '../components/UserManagement';

const Settings = () => {
    const { t, language, setLanguage } = useLanguage();
    const { businessProfile, updateBusinessProfile, user } = useAuth();
    const [loading, setLoading] = useState(false);
    const [message, setMessage] = useState('');
    const [importMessage, setImportMessage] = useState({ text: '', type: '' });

    const [businessData, setBusinessData] = useState({
        name: businessProfile?.name || 'SmartBIZ 360',
        address: businessProfile?.address || 'Sri Lanka',
        phone1: businessProfile?.phone1 || '+94 xxx xxx xxx',
        phone2: businessProfile?.phone2 || '',
        email: businessProfile?.email || '',
        br: businessProfile?.br || '',
        taxRate: businessProfile?.taxRate || 0,
        logo: businessProfile?.logo || ''
    });

    const [syncConfig, setSyncConfig] = useState({
        enabled: false,
        host: '',
        username: '',
        password: ''
    });
    const [aiConfig, setAiConfig] = useState({
        apiKey: '',
        enabled: false,
        lastTested: null
    });
    const [aiUsageSummary, setAiUsageSummary] = useState(null);
    const [testingAi, setTestingAi] = useState(false);

    useEffect(() => {
        const loadSettings = async () => {
            const sync = await db.getSettings('sync');
            if (sync) setSyncConfig(sync);
            
            const aiData = await db.getSettings('ai');
            if (aiData) setAiConfig(aiData);

            const usage = await db.getAiUsageSummary();
            setAiUsageSummary(usage);
        };
        loadSettings();
    }, []);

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

    const handleSaveSync = async () => {
        setLoading(true);
        try {
            await db.saveSettings('sync', syncConfig);
            if (syncConfig.enabled && syncConfig.host) {
                startSync(syncConfig.host, syncConfig.username, syncConfig.password);
            } else {
                stopSync();
            }
            setMessage('Sync settings saved successfully!');
            setTimeout(() => setMessage(''), 3000);
        } catch (error) {
            setMessage(`Sync Save Error: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleBackup = async () => {
        setLoading(true);
        setMessage('');
        try {
            const result = await backupData();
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
        const confirmed = await showConfirm(t('restoreTitle') || 'Restore Settings', t('restoreConfirm'));
        if (!confirmed) {
            return;
        }

        setLoading(true);
        setMessage('');
        try {
            const result = await restoreData();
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

    const handleSaveAi = async () => {
        setLoading(true);
        try {
            await db.saveSettings('ai', aiConfig);
            setMessage(t('aiSettingsSaved') || 'AI Settings saved successfully!');
            setTimeout(() => setMessage(''), 3000);
        } catch (error) {
            setMessage(`AI Save Error: ${error.message}`);
        } finally {
            setLoading(false);
        }
    };

    const handleTestAi = async () => {
        if (!aiConfig.apiKey) return;
        setTestingAi(true);
        const success = await ai.testConnection(aiConfig.apiKey);
        if (success) {
            setAiConfig(prev => ({ ...prev, lastTested: new Date().toISOString() }));
            showAlert(t('success'), t('aiTestSuccess') || "OpenAI connection successful!");
        } else {
            showAlert(t('error'), t('aiTestFail') || "Failed to connect to OpenAI. Check your API key.");
        }
        setTestingAi(false);
    };

    const handleResetUsage = async () => {
        const confirmed = await showConfirm(t('resetUsage'), t('resetUsageConfirm'));
        if (!confirmed) return;

        await db.resetAiUsage();
        const usage = await db.getAiUsageSummary();
        setAiUsageSummary(usage);
        showAlert(t('success'), t('usageResetSuccess'));
    };

    const handleImportSales = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setLoading(true);
        setImportMessage({ text: 'Importing sales...', type: 'info' });
        try {
            const result = await importService.importSales(file);
            if (result.success) {
                setImportMessage({ text: `Successfully imported ${result.count} sales!`, type: 'success' });
            } else {
                setImportMessage({ text: result.message || 'Import failed.', type: 'error' });
            }
        } catch (error) {
            setImportMessage({ text: `Import Error: ${error.message}`, type: 'error' });
        } finally {
            setLoading(false);
            e.target.value = ''; // Reset file input
        }
    };

    const handleImportExpenses = async (e) => {
        const file = e.target.files[0];
        if (!file) return;
        setLoading(true);
        setImportMessage({ text: 'Importing expenses...', type: 'info' });
        try {
            const result = await importService.importExpenses(file);
            if (result.success) {
                setImportMessage({ text: `Successfully imported ${result.count} expenses!`, type: 'success' });
            } else {
                setImportMessage({ text: result.message || 'Import failed.', type: 'error' });
            }
        } catch (error) {
            setImportMessage({ text: `Import Error: ${error.message}`, type: 'error' });
        } finally {
            setLoading(false);
            e.target.value = ''; // Reset file input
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

            {/* User Management - Only Visible to Admins */}
            {(!user || user.role === 'Admin') && <UserManagement />}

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
                                {t('businessEmail')}
                            </label>
                            <input
                                type="email"
                                value={businessData.email}
                                onChange={(e) => setBusinessData({ ...businessData, email: e.target.value })}
                                className="w-full p-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                placeholder="business@example.com"
                            />
                        </div>
                        <div>
                            <label className="block text-sm font-medium text-gray-700 mb-1">
                                {t('businessRegistration')}
                            </label>
                            <input
                                type="text"
                                value={businessData.br}
                                onChange={(e) => setBusinessData({ ...businessData, br: e.target.value })}
                                className="w-full p-2 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                placeholder="BR123456"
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
                <h2 className="text-xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                    <SettingsIcon className="text-gray-600" />
                    {t('generalSettings')}
                </h2>

                <div className="space-y-6">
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

                    <div className="pt-6 border-t border-gray-50 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
                        <div>
                            <p className="font-medium text-gray-700">{t('logout')}</p>
                            <p className="text-sm text-gray-500">{t('logoutDesc') || 'Sign out of your account on this device.'}</p>
                        </div>
                        <button
                            onClick={() => {
                                showConfirm(t('logout') || 'Logout', t('confirmLogout') || 'Are you sure you want to log out?').then(confirmed => {
                                    if (confirmed) {
                                        db.logoutUser().then(() => {
                                            window.location.reload();
                                        });
                                    }
                                });
                            }}
                            className="flex items-center gap-2 px-6 py-2 bg-red-50 text-red-600 hover:bg-red-100 rounded-lg font-bold transition-colors border border-red-100"
                        >
                            <LogOut size={18} />
                            {t('logout')}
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
                        {t('backupDesc') || 'Download all your data as a single file. You can save this to Google Drive or a USB drive to keep your records safe.'}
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
                {/* Network Sync Configuration */}
                <div className="bg-gradient-to-br from-blue-50 to-indigo-50 p-8 rounded-xl border border-blue-100 shadow-sm">
                    <div className="flex justify-between items-center mb-6">
                        <h2 className="text-xl font-bold text-blue-900 flex items-center gap-2">
                            <Cloud className="text-blue-600" />
                            {t('cloudSync') || 'Network & Cloud Sync (Multi-PC)'}
                        </h2>
                        <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold ${getSyncStatus() === 'running' ? 'bg-green-100 text-green-700' : 'bg-gray-100 text-gray-500'}`}>
                            {getSyncStatus() === 'running' ? <Wifi size={14} /> : <WifiOff size={14} />}
                            {getSyncStatus() === 'running' ? 'CONNECTED' : 'OFFLINE'}
                        </div>
                    </div>

                    <div className="space-y-4">
                        <div className="flex items-center justify-between p-4 bg-white/60 rounded-lg border border-white">
                            <div>
                                <p className="font-bold text-blue-900">{t('enableSync') || 'Enable Database Sync'}</p>
                                <p className="text-sm text-blue-700/70">{t('syncStatusDesc') || 'Sync data with remote CouchDB or Main PC server'}</p>
                            </div>
                            <label className="relative inline-flex items-center cursor-pointer">
                                <input
                                    type="checkbox"
                                    checked={syncConfig.enabled}
                                    onChange={(e) => setSyncConfig({ ...syncConfig, enabled: e.target.checked })}
                                    className="sr-only peer"
                                />
                                <div className="w-11 h-6 bg-gray-200 peer-focus:outline-none ring-4 ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-blue-600"></div>
                            </label>
                        </div>

                        {syncConfig.enabled && (
                            <div className="space-y-4 animate-in fade-in slide-in-from-top-2 duration-300">
                                <div>
                                    <label className="block text-xs font-bold text-blue-900 mb-1 uppercase tracking-wider">{t('remoteUrl') || 'Server URL / IP'}</label>
                                    <input
                                        type="text"
                                        value={syncConfig.host}
                                        onChange={(e) => setSyncConfig({ ...syncConfig, host: e.target.value })}
                                        placeholder="http://192.168.1.100:5984"
                                        className="w-full p-2.5 bg-white border border-blue-100 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                    />
                                </div>
                                <div className="grid grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-xs font-bold text-blue-900 mb-1 uppercase tracking-wider">{t('username') || 'Username'}</label>
                                        <input
                                            type="text"
                                            value={syncConfig.username}
                                            onChange={(e) => setSyncConfig({ ...syncConfig, username: e.target.value })}
                                            className="w-full p-2.5 bg-white border border-blue-100 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-blue-900 mb-1 uppercase tracking-wider">{t('password') || 'Password'}</label>
                                        <input
                                            type="password"
                                            value={syncConfig.password}
                                            onChange={(e) => setSyncConfig({ ...syncConfig, password: e.target.value })}
                                            className="w-full p-2.5 bg-white border border-blue-100 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                        />
                                    </div>
                                </div>
                                <button
                                    onClick={handleSaveSync}
                                    disabled={loading}
                                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-lg shadow-md transition-all flex items-center justify-center gap-2"
                                >
                                    <RefreshCw size={18} className={loading ? 'animate-spin' : ''} />
                                    {t('applySyncSettings') || 'Save & Connect'}
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            </div>

            {/* Bulk Data Import Section */}
            <div className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 mb-8">
                <h2 className="text-2xl font-bold text-gray-800 mb-2 flex items-center gap-3">
                    <FileUp className="text-purple-600" size={28} />
                    {t('bulkDataImport') || 'Bulk Data Import'}
                </h2>
                <p className="text-gray-500 mb-6 text-sm">{t('importDesc') || 'Migrate your previous transactions from other systems using Excel or CSV templates.'}</p>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* Instructions */}
                    <div className="space-y-4 bg-purple-50 p-6 rounded-2xl border border-purple-100">
                        <h3 className="text-lg font-bold text-purple-900 flex items-center gap-2">
                            <Info size={20} />
                            {t('howToImport') || 'How to Import?'}
                        </h3>
                        <ul className="space-y-3 text-sm text-purple-800 font-medium">
                            <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-white text-purple-600 flex items-center justify-center text-xs font-bold shrink-0 shadow-sm">1</span>
                                <span>{t('importStep1') || 'Download the Excel template for Sales or Expenses below.'}</span>
                            </li>
                            <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-white text-purple-600 flex items-center justify-center text-xs font-bold shrink-0 shadow-sm">2</span>
                                <span>{t('importStep2') || 'Fill in your data exactly following the column headers in the template.'}</span>
                            </li>
                            <li className="flex gap-3">
                                <span className="w-6 h-6 rounded-full bg-white text-purple-600 flex items-center justify-center text-xs font-bold shrink-0 shadow-sm">3</span>
                                <span>{t('importStep3') || 'Save the file and upload it here. Your reports will update instantly!'}</span>
                            </li>
                        </ul>
                        <div className="mt-4 p-3 bg-white rounded-xl text-[11px] text-purple-600 flex flex-col gap-1 border border-purple-200">
                           <p className="font-bold uppercase tracking-wider flex items-center gap-1"><AlertTriangle size={12}/> {t('proTip') || 'Pro Tip'}:</p>
                           <p>{t('importWarning') || 'Ensure dates follow YYYY-MM-DD format (e.g., 2024-03-15) for accurate reporting.'}</p>
                        </div>
                    </div>

                    {/* Import Controls */}
                    <div className="flex flex-col gap-4">
                        {importMessage.text && (
                            <div className={`p-4 rounded-xl text-sm font-bold flex items-center gap-2 animate-in fade-in zoom-in-95 duration-200 ${
                                importMessage.type === 'error' ? 'bg-red-50 text-red-600 border border-red-100' :
                                importMessage.type === 'success' ? 'bg-green-50 text-green-600 border border-green-100' :
                                'bg-blue-50 text-blue-600 border border-blue-100'
                            }`}>
                                {importMessage.type === 'info' && <RefreshCw size={16} className="animate-spin" />}
                                {importMessage.type === 'success' && <Check size={16} />}
                                {importMessage.type === 'error' && <AlertTriangle size={16} />}
                                {importMessage.text}
                                <button onClick={() => setImportMessage({ text: '', type: '' })} className="ml-auto opacity-50 hover:opacity-100">
                                    <X size={14} />
                                </button>
                            </div>
                        )}

                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                            {/* Sales Import Card */}
                            <div className="p-5 bg-white border border-gray-200 rounded-2xl shadow-sm hover:border-blue-300 transition-all flex flex-col gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-blue-100 text-blue-600 rounded-xl">
                                        <TrendingUp size={20} />
                                    </div>
                                    <span className="font-bold text-gray-800">{t('salesMigration') || 'Sales Migration'}</span>
                                </div>
                                <button
                                    onClick={importService.downloadSalesTemplate}
                                    className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-50 hover:bg-gray-100 text-gray-600 text-xs font-bold rounded-xl transition-all"
                                >
                                    <DownloadIcon size={14} /> {t('downloadTemplate') || 'Download Template'}
                                </button>
                                <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-3 bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold rounded-xl shadow-lg shadow-blue-500/20 transition-all active:scale-95">
                                    <FileUp size={16} />
                                    {t('uploadSales') || 'Upload & Import Sales'}
                                    <input type="file" accept=".xlsx, .xls, .csv" className="hidden" onChange={handleImportSales} disabled={loading} />
                                </label>
                            </div>

                            {/* Expenses Import Card */}
                            <div className="p-5 bg-white border border-gray-200 rounded-2xl shadow-sm hover:border-rose-300 transition-all flex flex-col gap-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2 bg-rose-100 text-rose-600 rounded-xl">
                                        <Briefcase size={20} />
                                    </div>
                                    <span className="font-bold text-gray-800">{t('expenseMigration') || 'Expense Migration'}</span>
                                </div>
                                <button
                                    onClick={importService.downloadExpensesTemplate}
                                    className="flex items-center justify-center gap-2 px-4 py-2 bg-gray-50 hover:bg-gray-100 text-gray-600 text-xs font-bold rounded-xl transition-all"
                                >
                                    <DownloadIcon size={14} /> {t('downloadTemplate') || 'Download Template'}
                                </button>
                                <label className="cursor-pointer flex items-center justify-center gap-2 px-4 py-3 bg-rose-600 hover:bg-rose-700 text-white text-xs font-bold rounded-xl shadow-lg shadow-rose-500/20 transition-all active:scale-95">
                                    <FileUp size={16} />
                                    {t('uploadExpenses') || 'Upload & Import Expenses'}
                                    <input type="file" accept=".xlsx, .xls, .csv" className="hidden" onChange={handleImportExpenses} disabled={loading} />
                                </label>
                            </div>
                        </div>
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

            {/* Backup Importance & Guidance - PLACED AT BOTTOM TO MAINTAIN GRID LAYOUT */}
            <div className="mt-12 space-y-6 p-8 bg-gradient-to-br from-red-50 to-orange-50 rounded-3xl border-2 border-red-100 shadow-sm animate-in fade-in slide-in-from-bottom-4 duration-500">
                <div className="flex items-center gap-4 mb-2">
                    <div className="p-3 bg-red-600 rounded-2xl shadow-lg shadow-red-200">
                        <AlertTriangle size={32} className="text-white animate-pulse" />
                    </div>
                    <div>
                        <h3 className="text-2xl font-black text-red-900 leading-none">
                            {t('backupImportanceTitle') || 'Why Backups Matter'}
                        </h3>
                        <p className="text-red-600 font-bold text-sm mt-1 uppercase tracking-widest">{t('urgentNotice') || 'Urgent Security Notice'}</p>
                    </div>
                </div>

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
                    <div className="space-y-4">
                        <div className="p-5 bg-white/60 rounded-2xl border border-red-200">
                            <p className="text-sm font-black text-red-800 uppercase tracking-widest mb-2 flex items-center gap-2">
                                <ShieldAlert size={18} /> {t('theRisk') || 'The Risk'}
                            </p>
                            <p className="text-base text-gray-700 leading-relaxed font-medium">
                                {t('backupWarningMsg') || 'Without Cloud Sync, your data exists ONLY on this device. If this device is lost, stolen, or broken, your business records are GONE forever.'}
                            </p>
                        </div>
                        <div className="flex items-center gap-3 p-3 bg-red-100/50 rounded-xl text-red-700">
                            <Clock size={20} className="shrink-0" />
                            <p className="text-sm font-bold">
                                {t('frequencyGuide') || 'Recommended: Back up every 7 days (Once a Week).'}
                            </p>
                        </div>
                    </div>

                    <div className="space-y-4">
                        {/* PC Guidance */}
                        <div className="group bg-white p-6 rounded-2xl border border-blue-100 shadow-sm hover:shadow-md transition-all">
                            <p className="text-lg font-black text-blue-900 flex items-center gap-3 mb-4">
                                <div className="p-2 bg-blue-100 rounded-xl group-hover:bg-blue-600 group-hover:text-white transition-colors">
                                    <HardDrive size={20} />
                                </div>
                                {t('pcUsersGuidance')}
                            </p>
                            <ul className="text-sm text-gray-600 space-y-3 font-medium">
                                <li className="flex gap-3">
                                    <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-bold shrink-0">1</span>
                                    <span>{t('pcStep1')}</span>
                                </li>
                                <li className="flex gap-3">
                                    <span className="w-6 h-6 rounded-full bg-blue-50 text-blue-600 flex items-center justify-center text-xs font-bold shrink-0">2</span>
                                    <span>{t('pcStep2')}</span>
                                </li>
                            </ul>
                        </div>

                        {/* Mobile Guidance */}
                        <div className="group bg-white p-6 rounded-2xl border border-green-100 shadow-sm hover:shadow-md transition-all">
                            <p className="text-lg font-black text-green-900 flex items-center gap-3 mb-4">
                                <div className="p-2 bg-green-100 rounded-xl group-hover:bg-green-600 group-hover:text-white transition-colors">
                                    <ShoppingCart size={20} />
                                </div>
                                {t('mobileUsersGuidance')}
                            </p>
                            <ul className="text-sm text-gray-600 space-y-3 font-medium">
                                <li className="flex gap-3">
                                    <span className="w-6 h-6 rounded-full bg-green-50 text-green-600 flex items-center justify-center text-xs font-bold shrink-0">1</span>
                                    <span>{t('mobileStep1')}</span>
                                </li>
                                <li className="flex gap-3">
                                    <span className="w-6 h-6 rounded-full bg-green-50 text-green-600 flex items-center justify-center text-xs font-bold shrink-0">2</span>
                                    <span>{t('mobileStep2')}</span>
                                </li>
                                <li className="flex gap-3">
                                    <span className="w-6 h-6 rounded-full bg-green-50 text-green-600 flex items-center justify-center text-xs font-bold shrink-0">3</span>
                                    <span>{t('mobileStep3')}</span>
                                </li>
                            </ul>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Settings;
