import React, { useState, useEffect } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { LogIn, UserPlus } from 'lucide-react';
import logo from '../assets/smartbiz_logo.png';
import * as db from '../services/db';
import * as securityService from '../services/securityService';

const Login = () => {
    const { login, register, hasRegisteredUser, trialInfo } = useAuth();
    const { t } = useLanguage();

    const [isLogin, setIsLogin] = useState(hasRegisteredUser);
    const [setupMode, setSetupMode] = useState(!hasRegisteredUser ? 'wizard' : null); // wizard, admin, client
    const [rememberMe, setRememberMe] = useState(false);
    const [formData, setFormData] = useState({
        businessName: '',
        email: '',
        username: '',
        password: ''
    });
    const [syncData, setSyncData] = useState({ host: '', username: '', password: '' });
    const [error, setError] = useState('');
    const [loading, setLoading] = useState(false);

    // Forgot Password State
    const [showForgotModal, setShowForgotModal] = useState(false);
    const [resetStep, setResetStep] = useState(1); // 1: Info, 2: Enter Key, 3: New Pass
    const [systemId, setSystemId] = useState('');
    const [resetKey, setResetKey] = useState('');
    const [newPassword, setNewPassword] = useState('');
    const [confirmPassword, setConfirmPassword] = useState('');
    const [resetError, setResetError] = useState('');

    useEffect(() => {
        if (showForgotModal && !systemId) {
            db.getSystemID().then(res => setSystemId(res.systemId));
        }
    }, [showForgotModal]);

    const handleVerifyResetKey = async () => {
        try {
            const expectedKey = await securityService.generateLicenseKey(systemId);
            if (resetKey.trim().toUpperCase() === expectedKey.toUpperCase()) {
                setResetStep(3);
                setResetError('');
            } else {
                setResetError('Invalid Master Reset Key. Please check with your Administrator.');
            }
        } catch (e) {
            setResetError('Verification failed. Try again.');
        }
    };

    const handlePasswordReset = async () => {
        if (newPassword.length < 4) {
            setResetError('Password must be at least 4 characters long.');
            return;
        }
        if (newPassword !== confirmPassword) {
            setResetError('Passwords do not match.');
            return;
        }

        const success = await db.resetUserPassword(newPassword);
        if (success) {
            alert('Password reset successfully! You can now log in.');
            setShowForgotModal(false);
            setResetStep(1);
            setResetKey('');
            setNewPassword('');
            setConfirmPassword('');
        } else {
            setResetError('Failed to reset password in database.');
        }
    };

    const handleClientConnect = async (e) => {
        e.preventDefault();
        setError('');
        setLoading(true);
        try {
            const success = await db.setupRemoteSync(syncData.host);
            if (success) {
                // Try fetching settings to save the sync credentials
                await db.saveSettings('sync', { enabled: true, ...syncData });
                
                alert("Successfully connected to the Main Server! You can now log in.");
                window.location.reload(); // Reload to fetch users from the server
            } else {
                setError("Could not connect to the server. Check the URL and try again.");
            }
        } catch (err) {
            setError("Connection failed.");
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (isLogin) {
            const success = await login(formData.email, formData.password, rememberMe);
            if (!success) setError('Invalid credentials');
        } else if (setupMode === 'admin') {
            if (!formData.businessName) {
                setError('Business Name is required');
                return;
            }
            if (!formData.username) {
                setError('Username is required');
                return;
            }
            const success = await register({ ...formData, role: 'Admin' });
            if (!success) setError('Registration failed (User may already exist)');
            else window.location.reload();
        }
    };

    return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#0a0f1c]">
            <div className="w-full max-w-md bg-[#111827] border border-gray-800 p-8 rounded-2xl shadow-2xl relative overflow-hidden">
                <div className="absolute top-0 left-0 w-full h-2 bg-gradient-to-r from-blue-600 via-cyan-500 to-green-500"></div>
                <div className="absolute -top-24 -right-24 w-48 h-48 bg-cyan-500/10 rounded-full blur-3xl"></div>
                <div className="absolute -bottom-24 -left-24 w-48 h-48 bg-blue-600/10 rounded-full blur-3xl"></div>

                <div className="text-center mb-8 relative z-10">
                    <div className="flex items-center justify-center gap-3 mb-2">
                        <img src={logo} alt="SmartBIZ Logo" className="h-16 object-contain drop-shadow-2xl" />
                        <div className="text-left">
                            <h1 className="text-4xl font-black bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-cyan-400 to-green-400 leading-none tracking-tight">
                                SmartBIZ
                            </h1>
                            <div className="text-xl font-bold text-white tracking-[0.4em] ml-1">
                                360°
                            </div>
                        </div>
                    </div>
                    <p className="text-gray-400 mt-2 text-sm">
                        {isLogin ? t('loginTitle') : (setupMode === 'wizard' ? 'First Time Setup' : setupMode === 'admin' ? 'Create Main Server' : 'Connect to Main Server')}
                    </p>
                </div>

                {error && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-500 p-3 rounded-lg mb-6 text-sm text-center">
                        {error}
                    </div>
                )}

                {!isLogin && setupMode === 'wizard' && (
                    <div className="space-y-4 relative z-10 animate-in fade-in zoom-in duration-300">
                        <p className="text-sm text-gray-400 text-center mb-6">How do you want to set up this device?</p>
                        <button 
                            onClick={() => setSetupMode('admin')}
                            className="w-full p-4 bg-gray-900 border border-gray-700 hover:border-cyan-500 rounded-xl transition-all text-left flex items-start gap-4 group"
                        >
                            <div className="p-3 bg-cyan-500/10 text-cyan-400 rounded-lg group-hover:scale-110 transition-transform">
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                            </div>
                            <div>
                                <h3 className="text-white font-bold text-lg leading-tight mb-1">Set as Main Server (Admin)</h3>
                                <p className="text-gray-500 text-xs font-medium">This computer will hold the main database and act as the central server for your business.</p>
                            </div>
                        </button>
                        
                        <button 
                            onClick={() => setSetupMode('client')}
                            className="w-full p-4 bg-gray-900 border border-gray-700 hover:border-blue-500 rounded-xl transition-all text-left flex items-start gap-4 group"
                        >
                            <div className="p-3 bg-blue-500/10 text-blue-400 rounded-lg group-hover:scale-110 transition-transform">
                                <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><rect x="2" y="3" width="20" height="14" rx="2" ry="2"></rect><line x1="8" y1="21" x2="16" y2="21"></line><line x1="12" y1="17" x2="12" y2="21"></line></svg>
                            </div>
                            <div>
                                <h3 className="text-white font-bold text-lg leading-tight mb-1">Set as Client PC (Cashier/Staff)</h3>
                                <p className="text-gray-500 text-xs font-medium">Connect this computer to an existing Main Server using the local network (Wi-Fi).</p>
                            </div>
                        </button>
                    </div>
                )}

                {!isLogin && setupMode === 'client' && (
                    <form onSubmit={handleClientConnect} className="space-y-5 relative z-10 animate-in slide-in-from-right duration-300">
                        <button type="button" onClick={() => setSetupMode('wizard')} className="text-xs text-gray-500 hover:text-white mb-2 flex items-center gap-1">
                            &larr; Back to Options
                        </button>
                        <div>
                            <label className="block text-xs font-medium text-gray-400 mb-1 uppercase tracking-wider">Main Server IP / URL</label>
                            <input
                                type="text"
                                required
                                value={syncData.host}
                                onChange={(e) => setSyncData({ ...syncData, host: e.target.value })}
                                className="w-full px-4 py-3 bg-gray-900 border border-gray-700 text-white rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-transparent outline-none transition-all placeholder-gray-600"
                                placeholder="http://192.168.1.100:5984/smartbiz"
                            />
                            <p className="text-[10px] text-gray-500 mt-1">You can find this IP address in the 'Network Sync' settings on your Main Server PC.</p>
                        </div>
                        <button
                            type="submit"
                            disabled={loading}
                            className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-indigo-600 hover:from-blue-500 hover:to-indigo-500 text-white font-bold rounded-lg shadow-lg transition-all transform active:scale-[0.98]"
                        >
                            {loading ? 'Connecting...' : 'Connect to Server'}
                        </button>
                    </form>
                )}

                {(isLogin || setupMode === 'admin') && (
                    <form onSubmit={handleSubmit} className="space-y-5 relative z-10 animate-in slide-in-from-right duration-300">
                        {!isLogin && (
                            <button type="button" onClick={() => setSetupMode('wizard')} className="text-xs text-gray-500 hover:text-white mb-2 flex items-center gap-1">
                                &larr; Back to Options
                            </button>
                        )}
                        {!isLogin && (
                            <>
                            <div>
                                <label className="block text-xs font-medium text-gray-400 mb-1 uppercase tracking-wider">{t('businessName')}</label>
                                <input
                                    type="text"
                                    value={formData.businessName}
                                    onChange={(e) => setFormData({ ...formData, businessName: e.target.value })}
                                    className="w-full px-4 py-3 bg-gray-900 border border-gray-700 text-white rounded-lg focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none transition-all placeholder-gray-600"
                                    placeholder="My Business"
                                />
                            </div>
                            <div>
                                <label className="block text-xs font-medium text-gray-400 mb-1 uppercase tracking-wider">{t('username')}</label>
                                <input
                                    type="text"
                                    value={formData.username}
                                    onChange={(e) => setFormData({ ...formData, username: e.target.value })}
                                    className="w-full px-4 py-3 bg-gray-900 border border-gray-700 text-white rounded-lg focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none transition-all placeholder-gray-600"
                                    placeholder="admin"
                                />
                            </div>
                        </>
                    )}

                    <div>
                        <label className="block text-xs font-medium text-gray-400 mb-1 uppercase tracking-wider">
                            {isLogin ? t('emailOrUsername') : `${t('email')} (${t('optional') || 'Optional'})`}
                        </label>
                        <input
                            type="text"
                            required={isLogin}
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            className="w-full px-4 py-3 bg-gray-900 border border-gray-700 text-white rounded-lg focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none transition-all placeholder-gray-600"
                            placeholder={isLogin ? "admin@smartbiz.com / admin" : `admin@smartbiz.com (${t('optional') || 'Optional'})`}
                            autoFocus
                        />
                    </div>

                    <div>
                        <label className="block text-xs font-medium text-gray-400 mb-1 uppercase tracking-wider">{t('password')}</label>
                        <input
                            type="password"
                            required
                            value={formData.password}
                            onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                            className="w-full px-4 py-3 bg-gray-900 border border-gray-700 text-white rounded-lg focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none transition-all placeholder-gray-600"
                            placeholder="••••••••"
                        />
                    </div>

                    {isLogin && (
                        <div className="flex items-center gap-2 py-1">
                            <input
                                type="checkbox"
                                id="rememberMe"
                                checked={rememberMe}
                                onChange={(e) => setRememberMe(e.target.checked)}
                                className="w-4 h-4 rounded border-gray-700 bg-gray-900 text-cyan-500 focus:ring-cyan-500 focus:ring-offset-gray-900 appearance-none border checked:bg-cyan-500 relative cursor-pointer"
                                style={{ WebkitAppearance: 'checkbox' }}
                            />
                            <label htmlFor="rememberMe" className="text-sm text-gray-400 cursor-pointer select-none">
                                {t('rememberMe') || 'Remember Me'}
                            </label>
                        </div>
                    )}

                    <button
                        type="submit"
                        className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold rounded-lg shadow-lg shadow-cyan-500/20 transition-all transform active:scale-[0.98] flex items-center justify-center gap-2"
                    >
                        {isLogin ? <LogIn size={20} /> : <UserPlus size={20} />}
                        {isLogin ? t('login') : t('register')}
                    </button>
                    {isLogin && !trialInfo && (
                        <div className="text-center mt-4">
                            <button
                                type="button"
                                onClick={() => setShowForgotModal(true)}
                                className="text-sm font-medium text-cyan-400 hover:text-cyan-300 transition-colors bg-transparent border-none outline-none cursor-pointer"
                            >
                                Forgot Password?
                            </button>
                        </div>
                    )}
                    {isLogin && trialInfo && (
                        <div className="text-center mt-4 group relative inline-block w-full">
                            <button
                                type="button"
                                disabled
                                className="text-sm font-medium text-gray-500 cursor-not-allowed bg-transparent border-none outline-none"
                            >
                                Forgot Password?
                            </button>
                            <span className="absolute bottom-full left-1/2 -translate-x-1/2 mb-2 hidden group-hover:block w-max bg-gray-800 text-xs text-gray-300 px-3 py-2 rounded-lg shadow-lg border border-gray-700">
                                Password Recovery requires a Lifetime License.
                            </span>
                        </div>
                    )}
                    </form>
                )}

                <div className="mt-8 pt-6 border-t border-gray-800 text-center">
                    <p className="text-xs text-gray-500">
                        Copyright &copy; {new Date().getFullYear()} <span className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-500">SmartBIZ 360°</span>. All Rights Reserved.
                    </p>
                </div>
            </div>

            {/* Forgot Password Modal */}
            {showForgotModal && (
                <div className="fixed inset-0 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 z-50">
                    <div className="bg-[#111827] border border-gray-800 w-full max-w-sm rounded-2xl shadow-2xl p-6 relative">
                        <h2 className="text-xl font-bold text-white mb-4">Password Recovery</h2>

                        {resetError && (
                            <div className="bg-red-500/10 border border-red-500/20 text-red-500 p-3 rounded-lg mb-4 text-xs font-medium">
                                {resetError}
                            </div>
                        )}

                        {resetStep === 1 && (
                            <div className="space-y-4">
                                <p className="text-sm text-gray-400">
                                    This is an offline system. To reset your password securely, you need a <strong className="text-orange-400">Master Reset Key</strong>.
                                </p>
                                <div className="bg-gray-900 p-4 rounded-xl border border-gray-800 text-center">
                                    <p className="text-xs text-gray-500 font-bold uppercase tracking-wider mb-2">Your System ID</p>
                                    <p className="font-mono text-cyan-400 font-bold text-lg select-all tracking-wider">{systemId || 'LOADING...'}</p>
                                </div>
                                <p className="text-xs text-center text-gray-500">
                                    Send this System ID to your Administrator to receive your one-time Reset Key.
                                </p>
                                <div className="flex gap-3 pt-2">
                                    <button onClick={() => setShowForgotModal(false)} className="flex-1 py-3 rounded-xl font-bold text-sm bg-gray-800 text-gray-300 hover:bg-gray-700">Cancel</button>
                                    <button onClick={() => { setResetStep(2); setResetError(''); }} className="flex-1 py-3 rounded-xl font-bold text-sm bg-orange-500 text-white hover:bg-orange-600">I have a Key</button>
                                </div>
                            </div>
                        )}

                        {resetStep === 2 && (
                            <div className="space-y-4">
                                <p className="text-sm text-gray-400 mb-2">
                                    Enter the Master Reset Key provided by your Administrator.
                                </p>
                                <div>
                                    <input
                                        type="text"
                                        placeholder="XXXX-XXXX-XXXX-XXXX"
                                        value={resetKey}
                                        onChange={(e) => setResetKey(e.target.value.toUpperCase())}
                                        className="w-full px-4 py-3 bg-gray-900 border border-gray-700 text-center text-orange-400 font-mono font-bold rounded-lg focus:ring-2 focus:ring-orange-500 outline-none uppercase"
                                    />
                                </div>
                                <div className="flex gap-3 pt-2">
                                    <button onClick={() => setResetStep(1)} className="flex-1 py-3 rounded-xl font-bold text-sm bg-gray-800 text-gray-300 hover:bg-gray-700">Back</button>
                                    <button onClick={handleVerifyResetKey} className="flex-1 py-3 rounded-xl font-bold text-sm bg-orange-500 text-white hover:bg-orange-600">Verify</button>
                                </div>
                            </div>
                        )}

                        {resetStep === 3 && (
                            <div className="space-y-4">
                                <div className="bg-green-500/10 border border-green-500/20 text-green-400 p-3 rounded-lg text-xs font-bold text-center mb-2">
                                    ✓ Key Verified. You may now create a new password.
                                </div>
                                <div>
                                    <input
                                        type="password"
                                        placeholder="New Password"
                                        value={newPassword}
                                        onChange={(e) => setNewPassword(e.target.value)}
                                        className="w-full px-4 py-3 bg-gray-900 border border-gray-700 text-white rounded-lg focus:ring-2 focus:ring-cyan-500 outline-none mb-3"
                                    />
                                    <input
                                        type="password"
                                        placeholder="Confirm New Password"
                                        value={confirmPassword}
                                        onChange={(e) => setConfirmPassword(e.target.value)}
                                        className="w-full px-4 py-3 bg-gray-900 border border-gray-700 text-white rounded-lg focus:ring-2 focus:ring-cyan-500 outline-none"
                                    />
                                </div>
                                <button onClick={handlePasswordReset} className="w-full py-3 rounded-xl font-bold text-sm bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-lg shadow-cyan-500/20 hover:scale-[0.98] transition-transform">
                                    Set New Password
                                </button>
                            </div>
                        )}
                    </div>
                </div>
            )}
        </div>
    );
};

export default Login;
