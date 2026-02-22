import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { Briefcase, Building, Users, CreditCard, Lock, Clock } from 'lucide-react';

const Finance = () => {
    const { t } = useLanguage();

    const modules = [
        {
            title: t('assetsMgmt'),
            icon: <Building size={40} className="text-blue-500" />,
            desc: "Track fixed and current assets, depreciation, and valuation.",
            status: t('comingSoon')
        },
        {
            title: t('liabilities'),
            icon: <Lock size={40} className="text-red-500" />,
            desc: "Manage long-term and short-term liabilities and loans.",
            status: t('comingSoon')
        },
        {
            title: t('creditors'),
            icon: <Briefcase size={40} className="text-purple-500" />,
            desc: "Manage supplier profiles, purchase orders, and payables.",
            status: t('comingSoon')
        },
        {
            title: t('debtors'),
            icon: <Users size={40} className="text-green-500" />,
            desc: "Track customer credit, receivables, and payment history.",
            status: t('comingSoon')
        },
        {
            title: t('expenseTracking'),
            icon: <CreditCard size={40} className="text-orange-500" />,
            desc: "Categorize and track daily operational expenses.",
            status: t('planned')
        }
    ];

    return (
        <div className="h-full flex flex-col">
            <h1 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                <Briefcase className="text-gray-600" />
                {t('financeTitle')}
            </h1>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {modules.map((mod, idx) => (
                    <div key={idx} className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center text-center hover:shadow-md transition-shadow relative overflow-hidden group">
                        <div className="mb-4 p-4 bg-gray-50 rounded-full group-hover:scale-110 transition-transform duration-300">
                            {mod.icon}
                        </div>
                        <h3 className="text-xl font-bold text-gray-800 mb-2">{mod.title}</h3>
                        <p className="text-gray-500 mb-6">{mod.desc}</p>

                        <div className="mt-auto px-4 py-1 bg-blue-100 text-blue-700 text-sm font-bold rounded-full flex items-center gap-2">
                            <Clock size={14} />
                            {mod.status}
                        </div>

                        {/* Overlay for "Future" feel */}
                        <div className="absolute inset-0 bg-white/50 opacity-0 group-hover:opacity-10 transition-opacity pointer-events-none" />
                    </div>
                ))}
            </div>

            <div className="mt-10 p-6 bg-blue-50 border border-blue-100 rounded-xl text-center">
                <h3 className="text-lg font-bold text-blue-800 mb-2">🚀 {t('financeRoadmap')}</h3>
                <p className="text-blue-600">
                    These advanced accounting modules are part of our future roadmap.
                    They will allow full Balance Sheet generation and comprehensive financial management.
                </p>
            </div>
        </div>
    );
};

export default Finance;
