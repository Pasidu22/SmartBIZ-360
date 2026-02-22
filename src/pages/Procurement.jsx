import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { Truck, ShoppingBag, List, ClipboardList, Clock } from 'lucide-react';

const Procurement = () => {
    const { t } = useLanguage();

    const modules = [
        {
            title: t('lowStockAlerts') || "Low Stock Alerts",
            icon: <ShoppingBag size={40} className="text-red-500" />,
            desc: "Start your day knowing exactly what's running low. Dedicated dashboard for items below threshold.",
            status: t('planned')
        },
        {
            title: t('downloadReorderList') || "Auto-Reorder List",
            icon: <List size={40} className="text-blue-500" />,
            desc: "Generate professional PDF shopping lists for your suppliers with one click.",
            status: t('planned')
        },
        {
            title: "Supplier Database",
            icon: <Truck size={40} className="text-green-500" />,
            desc: "Manage supplier contacts and link them to specific products for faster ordering.",
            status: t('comingSoon')
        },
        {
            title: "Purchase Orders",
            icon: <ClipboardList size={40} className="text-purple-500" />,
            desc: "Create and track official Purchase Orders (PO) sent to vendors.",
            status: t('comingSoon')
        }
    ];

    return (
        <div className="h-full flex flex-col p-6 space-y-6 overflow-y-auto">
            <h1 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                <Truck className="text-gray-600" />
                {t('procurement')}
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
                    </div>
                ))}
            </div>

            <div className="mt-10 p-6 bg-orange-50 border border-orange-100 rounded-xl text-center">
                <h3 className="text-lg font-bold text-orange-800 mb-2">🚧 Future Roadmap</h3>
                <p className="text-orange-700">
                    The Procurement module is currently in the planning phase.
                    It will help streamline your supply chain and stock management.
                </p>
            </div>
        </div>
    );
};

export default Procurement;
