import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { Users, UserPlus, Gift, MessageSquare, Clock, Phone } from 'lucide-react';


const CRM = () => {
    const { t } = useLanguage();

    const features = [
        {
            title: t('customerDb'),
            icon: <Users size={40} className="text-blue-500" />,
            desc: "Store detailed customer profiles with purchase history.",
            status: t('planned')
        },
        {
            title: t('loyaltyProgram'),
            icon: <Gift size={40} className="text-purple-500" />,
            desc: "Points system, rewards, and tier management.",
            status: t('planned')
        },
        {
            title: t('leadMgmt'),
            icon: <UserPlus size={40} className="text-green-500" />,
            desc: "Track potential customers and conversion pipeline.",
            status: t('planned')
        },
        {
            title: t('communication'),
            icon: <MessageSquare size={40} className="text-orange-500" />,
            desc: "SMS/Email integration for promotions and updates.",
            status: t('planned')
        }
    ];

    return (
        <div className="h-full flex flex-col">
            <h1 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                <Users className="text-gray-600" />
                {t('crmTitle')}
            </h1>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {features.map((feat, idx) => (
                    <div key={idx} className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center text-center hover:shadow-md transition-shadow relative overflow-hidden group">
                        <div className="mb-4 p-4 bg-gray-50 rounded-full group-hover:scale-110 transition-transform duration-300">
                            {feat.icon}
                        </div>
                        <h3 className="text-xl font-bold text-gray-800 mb-2">{feat.title}</h3>
                        <p className="text-gray-500 mb-6">{feat.desc}</p>

                        <div className="mt-auto px-4 py-1 bg-yellow-100 text-yellow-800 text-sm font-bold rounded-full flex items-center gap-2">
                            <Clock size={14} />
                            {feat.status}
                        </div>

                        <div className="absolute inset-0 bg-white/50 opacity-0 group-hover:opacity-10 transition-opacity pointer-events-none" />
                    </div>
                ))}
            </div>

            <div className="mt-10 p-6 bg-blue-50 border border-blue-100 rounded-xl text-center">
                <h3 className="text-lg font-bold text-blue-800 mb-2">🚀 {t('crmRoadmap')}</h3>
                <p className="text-blue-600">
                    Build lasting relationships with your customers through integrated loyalty programs and targeted marketing.
                </p>
            </div>
        </div>
    );
};

export default CRM;
