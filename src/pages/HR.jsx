import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { Users, Calendar, DollarSign, Award, Briefcase, Clock } from 'lucide-react';

const HRMock = () => {
    const { t } = useLanguage();

    const modules = [
        {
            title: t('empProfiles'),
            icon: <Users size={40} className="text-blue-500" />,
            desc: "Manage staff details, roles, and permissions.",
            status: t('planned')
        },
        {
            title: t('payroll'),
            icon: <DollarSign size={40} className="text-green-500" />,
            desc: "Automated payroll calculation with slips generation.",
            status: t('planned')
        },
        {
            title: t('attendance'),
            icon: <Calendar size={40} className="text-orange-500" />,
            desc: "Shift scheduling, check-in/out, and leave management.",
            status: t('planned')
        },
        {
            title: t('performance'),
            icon: <Award size={40} className="text-purple-500" />,
            desc: "Track sales performance and set targets for staff.",
            status: t('planned')
        }
    ];

    return (
        <div className="h-full flex flex-col">
            <h1 className="text-2xl font-bold text-gray-800 mb-6 flex items-center gap-2">
                <Briefcase className="text-gray-600" />
                {t('hrManagement')}
            </h1>

            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                {modules.map((mod, idx) => (
                    <div key={idx} className="bg-white p-8 rounded-xl shadow-sm border border-gray-100 flex flex-col items-center text-center hover:shadow-md transition-shadow relative overflow-hidden group">
                        <div className="mb-4 p-4 bg-gray-50 rounded-full group-hover:scale-110 transition-transform duration-300">
                            {mod.icon}
                        </div>
                        <h3 className="text-xl font-bold text-gray-800 mb-2">{mod.title}</h3>
                        <p className="text-gray-500 mb-6">{mod.desc}</p>

                        <div className="mt-auto px-4 py-1 bg-yellow-100 text-yellow-800 text-sm font-bold rounded-full flex items-center gap-2">
                            <Clock size={14} />
                            {mod.status}
                        </div>

                        <div className="absolute inset-0 bg-white/50 opacity-0 group-hover:opacity-10 transition-opacity pointer-events-none" />
                    </div>
                ))}
            </div>

            <div className="mt-10 p-6 bg-purple-50 border border-purple-100 rounded-xl text-center">
                <h3 className="text-lg font-bold text-purple-800 mb-2">🚀 {t('hrRoadmap')}</h3>
                <p className="text-purple-600">
                    Efficiently manage your team, payroll, and performance all in one place.
                </p>
            </div>
        </div>
    );
};

export default HRMock;
