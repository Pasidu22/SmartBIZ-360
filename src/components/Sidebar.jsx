import React from 'react';
import { NavLink } from 'react-router-dom';
import { LayoutDashboard, ShoppingCart, Package, ListChecks, Globe, TrendingUp, Briefcase, Users, Settings, Truck, Share2 } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import logo from '../assets/smartbiz_logo.png';

const Sidebar = () => {
    const { t } = useLanguage();
    const { trialInfo } = useAuth();

    const navItems = [
        { name: t('dashboard'), path: '/', icon: <LayoutDashboard size={20} /> },
        { name: t('pos'), path: '/pos', icon: <ShoppingCart size={20} /> },
        { name: t('products'), path: '/products', icon: <Package size={20} /> },
        { name: t('salesHistory'), path: '/sales', icon: <ListChecks size={20} /> },
        { name: t('expenses'), path: '/expenses', icon: <Briefcase size={20} /> },
        { name: t('pnl'), path: '/pnl', icon: <TrendingUp size={20} /> },
        { name: t('socialMedia'), path: '/social', icon: <Share2 size={20} />, isAI: true },
        { name: t('crm'), path: '/crm', icon: <Globe size={20} />, isAI: true },
        { name: t('procurement'), path: '/procurement', icon: <Truck size={20} />, isAI: true },
        { name: t('finance'), path: '/finance', icon: <Briefcase size={20} />, isAI: true },
        { name: t('hrm'), path: '/hr', icon: <Users size={20} />, isAI: true },
    ];

    return (
        <div className="h-screen w-64 bg-[#111827] text-white flex flex-col shadow-2xl border-r border-gray-800 font-sans overflow-hidden">
            {/* Elegant Header - Large & Spacious */}
            <div className="h-28 flex flex-col items-center justify-center border-b border-gray-800 bg-[#0f1523] shadow-lg relative overflow-hidden shrink-0">
                <div className="absolute top-0 w-full h-0.5 bg-gradient-to-r from-blue-500 via-purple-500 to-pink-500"></div>

                <div className="flex items-center gap-3 relative z-10 transition-transform hover:scale-105 duration-300">
                    <img src={logo} alt="Logo" className="h-10 w-10 object-contain drop-shadow-xl" />
                    <span className="text-2xl font-black bg-clip-text text-transparent bg-gradient-to-r from-blue-400 via-cyan-400 to-green-400 tracking-tight">SmartBIZ</span>
                </div>

                <div className="flex items-center gap-3 mt-2 opacity-80">
                    <span className="h-[1px] w-8 bg-gray-700/50"></span>
                    <span className="text-[11px] font-black text-blue-200 tracking-[0.3em] leading-none uppercase">
                        360° Suite
                    </span>
                    <span className="h-[1px] w-8 bg-gray-700/50"></span>
                </div>
            </div>

            {/* Dynamic Nav - Forces Full Height Fill with Zero Gaps */}
            <nav className="flex-1 flex flex-col p-2 gap-1 overflow-y-auto custom-scrollbar">
                {navItems.map((item) => (
                    <NavLink
                        key={item.path}
                        to={item.path}
                        className={({ isActive }) =>
                            `min-h-[48px] flex items-center justify-between px-4 rounded-xl transition-all duration-300 group relative overflow-hidden ${isActive
                                ? 'bg-gradient-to-r from-blue-600/20 to-cyan-600/20 text-white shadow-[0_0_15px_rgba(6,182,212,0.15)] border border-blue-500/20'
                                : 'text-gray-400 hover:bg-gray-800/60 hover:text-white border border-transparent'
                            }`
                        }
                    >
                        {({ isActive }) => (
                            <>
                                {isActive && <div className="absolute left-0 top-3 bottom-3 w-1 bg-gradient-to-b from-blue-400 to-cyan-400 rounded-r-full shadow-[0_0_10px_rgba(59,130,246,0.5)]"></div>}

                                <div className="flex items-center gap-4 overflow-hidden z-10 pl-2">
                                    <div className={`p-1.5 rounded-lg transition-all duration-300 ${isActive ? 'bg-blue-500/20 text-blue-300 scale-110' : 'bg-gray-800/40 group-hover:bg-gray-700 group-hover:scale-105'} ${item.isAI ? 'ring-1 ring-cyan-500/30' : ''}`}>
                                        {React.cloneElement(item.icon, { size: 22, className: "shrink-0" })}
                                    </div>
                                    <span className={`font-semibold text-[15px] whitespace-nowrap tracking-wide transition-colors duration-200 ${isActive ? 'text-white' : 'text-gray-400 group-hover:text-gray-100'}`}>
                                        {item.name}
                                    </span>
                                </div>

                                {item.isAI && (
                                    <div className="flex flex-col items-center justify-center shrink-0 ml-2 z-10">
                                        <span className="px-2 py-0.5 text-[10px] font-black bg-gradient-to-r from-cyan-500 to-blue-600 text-white rounded-md shadow-lg shadow-cyan-500/20 tracking-wider">
                                            AI
                                        </span>
                                    </div>
                                )}
                            </>
                        )}
                    </NavLink>
                ))}
            </nav>

            {/* Elegant Footer - Anchored */}
            <div className="p-3 border-t border-gray-800 shrink-0 bg-[#0f1523] z-20 shadow-[0_-5px_20px_rgba(0,0,0,0.2)]">
                <NavLink
                    to="/settings"
                    className={({ isActive }) =>
                        `flex items-center gap-3 px-4 py-3 rounded-xl transition-all duration-300 mb-2 ${isActive
                            ? 'bg-gradient-to-r from-blue-600 to-cyan-600 text-white shadow-lg'
                            : 'text-gray-400 hover:bg-gray-800 hover:text-white bg-gray-900/50'
                        }`
                    }
                >
                    <Settings size={22} className="shrink-0" />
                    <span className="font-bold text-[15px]">{t('settings')}</span>
                </NavLink>
                <div className="flex flex-col items-center justify-center gap-2">
                    <div className="flex items-center justify-center gap-2 text-[10px] text-gray-500 tracking-widest uppercase font-bold opacity-60 hover:opacity-100 transition-opacity cursor-default">
                        <span>{t('version')}</span>
                        <span className="w-1 h-1 bg-green-500 rounded-full animate-pulse"></span>
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Sidebar;
