import React, { useState } from 'react';
import { useAuth } from '../contexts/AuthContext';
import { useLanguage } from '../contexts/LanguageContext';
import { LogIn, UserPlus } from 'lucide-react';
import logo from '../assets/smartbiz_logo.png';

const Login = () => {
    const { login, register, hasRegisteredUser } = useAuth();
    const { t } = useLanguage();

    const [isLogin, setIsLogin] = useState(hasRegisteredUser);
    const [formData, setFormData] = useState({
        businessName: '',
        email: '',
        username: '',
        password: ''
    });
    const [error, setError] = useState('');

    const handleSubmit = async (e) => {
        e.preventDefault();
        setError('');

        if (isLogin) {
            // For login, email field acts as identifier (email or username)
            const success = await login(formData.email, formData.password);
            if (!success) setError('Invalid credentials');
        } else {
            if (!formData.businessName) {
                setError('Business Name is required');
                return;
            }
            if (!formData.username) {
                setError('Username is required');
                return;
            }
            const success = await register(formData);
            if (!success) setError('Registration failed (User may already exist)');
        }
    };

    return (
        <div className="min-h-screen flex flex-col items-center justify-center p-4 bg-[#0a0f1c]">
            <div className="w-full max-w-md bg-[#111827] border border-gray-800 p-8 rounded-2xl shadow-2xl relative overflow-hidden">
                {/* Decorative Gradient Background Glow */}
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
                        {isLogin ? t('loginTitle') : t('registerTitle')}
                    </p>
                </div>

                {error && (
                    <div className="bg-red-500/10 border border-red-500/20 text-red-500 p-3 rounded-lg mb-6 text-sm text-center">
                        {error}
                    </div>
                )}

                <form onSubmit={handleSubmit} className="space-y-5 relative z-10">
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
                            {isLogin ? t('emailOrUsername') : t('email')}
                        </label>
                        <input
                            type="text"
                            required
                            value={formData.email}
                            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
                            className="w-full px-4 py-3 bg-gray-900 border border-gray-700 text-white rounded-lg focus:ring-2 focus:ring-cyan-500 focus:border-transparent outline-none transition-all placeholder-gray-600"
                            placeholder={isLogin ? "admin@smartbiz.com / admin" : "admin@smartbiz.com"}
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

                    <button
                        type="submit"
                        className="w-full py-3.5 bg-gradient-to-r from-blue-600 to-cyan-500 hover:from-blue-500 hover:to-cyan-400 text-white font-bold rounded-lg shadow-lg shadow-cyan-500/20 transition-all transform active:scale-[0.98] flex items-center justify-center gap-2"
                    >
                        {isLogin ? <LogIn size={20} /> : <UserPlus size={20} />}
                        {isLogin ? t('login') : t('register')}
                    </button>
                </form>

                <div className="mt-8 pt-6 border-t border-gray-800 text-center">
                    <p className="text-xs text-gray-500">
                        Copyright &copy; {new Date().getFullYear()} <span className="font-bold text-transparent bg-clip-text bg-gradient-to-r from-cyan-400 to-purple-500">SmartBIZ 360°</span>. All Rights Reserved.
                    </p>
                </div>
            </div>
        </div>
    );
};

export default Login;
