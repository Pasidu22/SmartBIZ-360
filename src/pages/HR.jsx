import React, { useState, useEffect } from 'react';
import { Users, FileText, Bot, Plus, Trash2, Edit2, Play, Sparkles, X } from 'lucide-react';
import { getEmployees, addEmployee, updateEmployee, deleteEmployee, getPayrollRecords, addPayrollRecord, getSettings } from '../services/db';
import * as aiService from '../services/aiService';
import { useLanguage } from '../contexts/LanguageContext';

const HR = () => {
    const { t } = useLanguage();
    const [activeTab, setActiveTab] = useState('employees');
    const [employees, setEmployees] = useState([]);
    const [payrolls, setPayrolls] = useState([]);
    const [apiKey, setApiKey] = useState(null);
    const [isLoading, setIsLoading] = useState(true);

    // Employee Form State
    const [empForm, setEmpForm] = useState({ id: null, name: '', phone: '', role: 'Cashier', basicSalary: '' });
    
    // Payroll Form State
    const [selectedEmpId, setSelectedEmpId] = useState('');
    const [workedDays, setWorkedDays] = useState('30');
    const [advances, setAdvances] = useState('0');
    const [bonuses, setBonuses] = useState('0');
    const [payrollMonth, setPayrollMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM
    
    // AI Form State
    const [letterType, setLetterType] = useState('Warning Letter');
    const [letterReason, setLetterReason] = useState('');
    
    // Modal State
    const [aiModal, setAiModal] = useState({ show: false, title: '', content: '', loading: false });

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setIsLoading(true);
        const [emps, pays, settings] = await Promise.all([
            getEmployees(),
            getPayrollRecords(),
            getSettings('ai')
        ]);
        setEmployees(emps);
        setPayrolls(pays.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)));
        if (settings?.apiKey) setApiKey(settings.apiKey);
        setIsLoading(false);
    };

    const handleSaveEmployee = async () => {
        if (!empForm.name || !empForm.basicSalary) return;
        const empData = {
            name: empForm.name,
            phone: empForm.phone,
            role: empForm.role,
            basicSalary: parseFloat(empForm.basicSalary)
        };
        
        if (empForm.id) {
            await updateEmployee({ ...empData, id: empForm.id });
        } else {
            await addEmployee(empData);
        }
        
        setEmpForm({ id: null, name: '', phone: '', role: 'Cashier', basicSalary: '' });
        loadData();
    };

    const handleDeleteEmployee = async (id) => {
        if (window.confirm(t('confirmDeleteEntity').replace('{name}', 'Employee'))) {
            await deleteEmployee(id);
            loadData();
        }
    };

    const handleProcessPayroll = async () => {
        if (!selectedEmpId || !workedDays || !payrollMonth) return;
        const emp = employees.find(e => e.id === selectedEmpId);
        if (!emp) return;

        const dailyRate = emp.basicSalary / 30;
        const grossSalary = dailyRate * parseFloat(workedDays);
        const netSalary = grossSalary - parseFloat(advances || 0) + parseFloat(bonuses || 0);

        await addPayrollRecord({
            employeeId: emp.id,
            employeeName: emp.name,
            month: payrollMonth,
            workedDays: parseFloat(workedDays),
            advances: parseFloat(advances || 0),
            bonuses: parseFloat(bonuses || 0),
            netSalary: netSalary
        });

        setSelectedEmpId('');
        setWorkedDays('30');
        setAdvances('0');
        setBonuses('0');
        loadData();
    };

    const handleAIEvaluation = async () => {
        setAiModal({ show: true, title: t('aiStaffEval'), content: '', loading: true });
        try {
            const lang = localStorage.getItem('language') || 'en';
            const response = await aiService.evaluateEmployeesAI(employees, payrolls, apiKey, lang);
            setAiModal({ show: true, title: t('aiStaffEval'), content: response, loading: false });
        } catch (error) {
            setAiModal({ show: true, title: 'Error', content: error.message, loading: false });
        }
    };

    const handleAILetter = async () => {
        if (!selectedEmpId || !letterReason) return;
        const emp = employees.find(e => e.id === selectedEmpId);
        if (!emp) return;

        setAiModal({ show: true, title: `AI ${letterType}`, content: '', loading: true });
        try {
            const lang = localStorage.getItem('language') || 'en';
            const response = await aiService.generateHRLetterAI(emp, letterType, letterReason, apiKey, lang);
            setAiModal({ show: true, title: `AI ${letterType}`, content: response, loading: false });
        } catch (error) {
            setAiModal({ show: true, title: 'Error', content: error.message, loading: false });
        }
    };

    return (
        <div className="h-full flex flex-col max-w-7xl mx-auto">
            <div className="flex items-center justify-between mb-6 shrink-0">
                <div className="flex flex-col">
                        <span className="text-[10px] font-black tracking-widest text-blue-600 uppercase mb-0.5 flex items-center gap-1 opacity-80">✨ SMARTBIZ AI</span>
                        <h1 className="text-2xl font-black text-gray-800 flex items-center gap-2">
                    <Users className="text-blue-600" />
                    {t('hrManagement')}
                </h1>
                    </div>
            </div>

            <div className="flex gap-2 mb-6 shrink-0 overflow-x-auto custom-scrollbar pb-2">
                <button onClick={() => setActiveTab('employees')} className={`px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === 'employees' ? 'bg-blue-600 text-white shadow-md' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
                    <Users size={18} /> {t('empProfiles')}
                </button>
                <button onClick={() => setActiveTab('payroll')} className={`px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === 'payroll' ? 'bg-blue-600 text-white shadow-md' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
                    <FileText size={18} /> {t('payroll')}
                </button>
                <button onClick={() => setActiveTab('ai')} className={`px-5 py-2.5 rounded-xl font-bold flex items-center gap-2 transition-all whitespace-nowrap ${activeTab === 'ai' ? 'bg-gradient-to-r from-purple-600 to-blue-600 text-white shadow-md' : 'bg-white text-gray-600 hover:bg-gray-50'}`}>
                    <Bot size={18} /> {t('aiHrAssistant')}
                </button>
            </div>

            {isLoading ? (
                <div className="flex-1 flex items-center justify-center">
                    <div className="animate-spin w-8 h-8 border-4 border-blue-500 border-t-transparent rounded-full"></div>
                </div>
            ) : (
                <div className="flex-1 overflow-hidden flex flex-col">
                    {/* EMPLOYEES TAB */}
                    {activeTab === 'employees' && (
                        <div className="flex flex-col h-full gap-6 lg:flex-row animate-in fade-in">
                            <div className="w-full lg:w-1/3 bg-white p-6 rounded-2xl shadow-sm border border-gray-100 shrink-0 h-fit">
                                <h2 className="text-lg font-bold text-gray-800 mb-4">{empForm.id ? t('editEmployee') : t('addEmployee')}</h2>
                                <div className="space-y-4">
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">{t('name')}</label>
                                        <input type="text" value={empForm.name} onChange={e => setEmpForm({...empForm, name: e.target.value})} className="w-full p-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"/>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">{t('phone')}</label>
                                        <input type="text" value={empForm.phone} onChange={e => setEmpForm({...empForm, phone: e.target.value})} className="w-full p-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"/>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">{t('role')}</label>
                                        <select value={empForm.role} onChange={e => setEmpForm({...empForm, role: e.target.value})} className="w-full p-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all">
                                            <option>Manager</option>
                                            <option>Cashier</option>
                                            <option>Labourer</option>
                                            <option>Driver</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">{t('basicSalary')}</label>
                                        <input type="number" value={empForm.basicSalary} onChange={e => setEmpForm({...empForm, basicSalary: e.target.value})} className="w-full p-2.5 border border-gray-200 rounded-xl bg-gray-50 focus:bg-white focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 outline-none transition-all"/>
                                    </div>
                                    <div className="pt-2 flex gap-2">
                                        <button onClick={handleSaveEmployee} className="flex-1 bg-blue-600 text-white font-bold py-2.5 rounded-xl hover:bg-blue-700 transition-colors flex items-center justify-center gap-2">
                                            {empForm.id ? <Edit2 size={18}/> : <Plus size={18}/>}
                                            {empForm.id ? t('update') : t('add')}
                                        </button>
                                        {empForm.id && (
                                            <button onClick={() => setEmpForm({ id: null, name: '', phone: '', role: 'Cashier', basicSalary: '' })} className="px-4 bg-gray-100 text-gray-600 font-bold rounded-xl hover:bg-gray-200 transition-colors">
                                                {t('cancel')}
                                            </button>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="flex-1 bg-white p-6 rounded-2xl shadow-sm border border-gray-100 overflow-hidden flex flex-col">
                                <h2 className="text-lg font-bold text-gray-800 mb-4">{t('employeeList')}</h2>
                                <div className="flex-1 overflow-y-auto custom-scrollbar">
                                    {employees.length === 0 ? (
                                        <div className="text-center py-10 text-gray-500">{t('noEmployees')}</div>
                                    ) : (
                                        <div className="grid gap-4">
                                            {employees.map(emp => (
                                                <div key={emp.id} className="flex items-center justify-between p-4 bg-gray-50 rounded-xl border border-gray-100 hover:border-blue-200 transition-colors">
                                                    <div>
                                                        <h3 className="font-bold text-gray-800 text-lg">{emp.name}</h3>
                                                        <p className="text-sm text-gray-500">{emp.role} • {emp.phone || 'No phone'}</p>
                                                    </div>
                                                    <div className="flex items-center gap-4">
                                                        <div className="text-right hidden sm:block">
                                                            <p className="text-xs text-gray-500 font-bold uppercase tracking-wider">{t('basicSalary')}</p>
                                                            <p className="font-black text-blue-600">Rs {emp.basicSalary.toLocaleString()}</p>
                                                        </div>
                                                        <div className="flex gap-2">
                                                            <button onClick={() => setEmpForm(emp)} className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"><Edit2 size={18}/></button>
                                                            <button onClick={() => handleDeleteEmployee(emp.id)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg transition-colors"><Trash2 size={18}/></button>
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* PAYROLL TAB */}
                    {activeTab === 'payroll' && (
                        <div className="flex flex-col h-full animate-in fade-in space-y-6">
                            <div className="bg-green-50/50 p-6 rounded-2xl border border-green-100 shrink-0">
                                <h2 className="text-lg font-bold text-green-900 mb-4 flex items-center gap-2"><Play size={20}/> {t('runPayroll')}</h2>
                                <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-5 gap-4 items-end">
                                    <div className="md:col-span-1">
                                        <label className="block text-xs font-bold text-green-800 mb-1 uppercase tracking-wider">{t('month')}</label>
                                        <input type="month" value={payrollMonth} onChange={e=>setPayrollMonth(e.target.value)} className="w-full p-2.5 border border-green-200 rounded-xl bg-white font-medium text-green-900"/>
                                    </div>
                                    <div className="md:col-span-1">
                                        <label className="block text-xs font-bold text-green-800 mb-1 uppercase tracking-wider">{t('employee')}</label>
                                        <select value={selectedEmpId} onChange={e=>setSelectedEmpId(e.target.value)} className="w-full p-2.5 border border-green-200 rounded-xl bg-white font-medium text-green-900">
                                            <option value="">{t('selectEmployee')}</option>
                                            {employees.map(e => <option key={e.id} value={e.id}>{e.name}</option>)}
                                        </select>
                                    </div>
                                    <div className="md:col-span-1">
                                        <label className="block text-xs font-bold text-green-800 mb-1 uppercase tracking-wider">{t('workedDays')}</label>
                                        <input type="number" min="0" max="31" value={workedDays} onChange={e=>setWorkedDays(e.target.value)} className="w-full p-2.5 border border-green-200 rounded-xl bg-white text-center font-bold text-green-900"/>
                                    </div>
                                    <div className="md:col-span-1">
                                        <label className="block text-xs font-bold text-green-800 mb-1 uppercase tracking-wider">{t('advances')}</label>
                                        <input type="number" min="0" value={advances} onChange={e=>setAdvances(e.target.value)} className="w-full p-2.5 border border-green-200 rounded-xl bg-white text-center font-bold text-red-600"/>
                                    </div>
                                    <div className="md:col-span-1">
                                        <button 
                                            onClick={handleProcessPayroll} 
                                            disabled={!selectedEmpId}
                                            className="w-full p-2.5 bg-green-600 hover:bg-green-700 disabled:bg-gray-300 text-white font-bold rounded-xl transition-all flex items-center justify-center gap-2 shadow-sm"
                                        >
                                            {t('process')}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            <div className="flex-1 bg-white rounded-2xl border border-gray-100 shadow-sm overflow-hidden flex flex-col">
                                <div className="p-4 border-b border-gray-100 bg-gray-50/50">
                                    <h3 className="font-bold text-gray-800">{t('payrollHistory')}</h3>
                                </div>
                                <div className="flex-1 overflow-y-auto custom-scrollbar p-4">
                                    {payrolls.length === 0 ? (
                                        <div className="text-center py-10 text-gray-500">{t('noPayrollRecords')}</div>
                                    ) : (
                                        <div className="overflow-x-auto">
                                            <table className="w-full text-left text-sm">
                                                <thead className="text-gray-500 font-bold border-b border-gray-100">
                                                    <tr>
                                                        <th className="pb-3 pr-4 uppercase tracking-wider text-xs">{t('date')}</th>
                                                        <th className="pb-3 pr-4 uppercase tracking-wider text-xs">{t('month')}</th>
                                                        <th className="pb-3 pr-4 uppercase tracking-wider text-xs">{t('employee')}</th>
                                                        <th className="pb-3 pr-4 uppercase tracking-wider text-xs">{t('days')}</th>
                                                        <th className="pb-3 pr-4 uppercase tracking-wider text-xs">{t('advances')}</th>
                                                        <th className="pb-3 uppercase tracking-wider text-xs text-right">{t('netSalary')}</th>
                                                    </tr>
                                                </thead>
                                                <tbody className="divide-y divide-gray-50">
                                                    {payrolls.map(pay => (
                                                        <tr key={pay.id} className="hover:bg-gray-50">
                                                            <td className="py-3 pr-4 text-gray-500">{new Date(pay.timestamp).toLocaleDateString()}</td>
                                                            <td className="py-3 pr-4 font-bold text-gray-700">{pay.month}</td>
                                                            <td className="py-3 pr-4 font-bold text-blue-600">{pay.employeeName}</td>
                                                            <td className="py-3 pr-4 font-mono">{pay.workedDays}</td>
                                                            <td className="py-3 pr-4 text-red-500">Rs {pay.advances}</td>
                                                            <td className="py-3 font-black text-green-600 text-right text-base">Rs {pay.netSalary.toLocaleString(undefined, {minimumFractionDigits: 2})}</td>
                                                        </tr>
                                                    ))}
                                                </tbody>
                                            </table>
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    {/* AI ASSISTANT TAB */}
                    {activeTab === 'ai' && (
                        <div className="flex flex-col h-full animate-in fade-in">
                            {!apiKey ? (
                                <div className="flex-1 flex flex-col items-center justify-center text-center p-6">
                                    <div className="w-20 h-20 bg-purple-100 rounded-full flex items-center justify-center mb-6">
                                        <Sparkles size={40} className="text-purple-600" />
                                    </div>
                                    <h2 className="text-2xl font-black text-gray-800 mb-2">{t('aiHrDisabled')}</h2>
                                    <p className="text-gray-500 max-w-md">{t('aiHrDisabledDesc')}</p>
                                </div>
                            ) : (
                                <div className="flex flex-col md:flex-row gap-6 h-full">
                                    <div className="w-full md:w-1/2 flex flex-col gap-6">
                                        <div className="bg-gradient-to-br from-purple-50 to-blue-50 p-8 rounded-3xl border border-purple-100 shadow-sm flex-1 flex flex-col justify-center items-center text-center">
                                            <div className="w-16 h-16 bg-white rounded-2xl shadow-sm flex items-center justify-center mb-6 text-purple-600">
                                                <Users size={32} />
                                            </div>
                                            <h2 className="text-2xl font-black text-gray-800 mb-3">{t('overallStaffEval')}</h2>
                                            <p className="text-gray-600 mb-8 max-w-sm">{t('overallStaffEvalDesc')}</p>
                                            <button onClick={handleAIEvaluation} className="px-8 py-3.5 bg-gradient-to-r from-purple-600 to-blue-600 text-white font-black rounded-2xl hover:scale-105 transition-transform shadow-xl shadow-purple-500/30 flex items-center gap-3 text-lg">
                                                <Sparkles size={24} /> {t('evaluateStaffNow')}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="w-full md:w-1/2 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm flex flex-col">
                                        <div className="flex items-center gap-3 mb-6">
                                            <div className="p-2.5 bg-purple-100 text-purple-600 rounded-xl">
                                                <FileText size={20} />
                                            </div>
                                            <h2 className="text-xl font-black text-gray-800">{t('hrLetterGen')}</h2>
                                        </div>
                                        
                                        <div className="space-y-4 flex-1">
                                            <div>
                                                <label className="block text-sm font-bold text-gray-700 mb-1">{t('selectEmployee')}</label>
                                                <select value={selectedEmpId} onChange={e=>setSelectedEmpId(e.target.value)} className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500">
                                                    <option value="">-- {t('selectEmployee')} --</option>
                                                    {employees.map(e => <option key={e.id} value={e.id}>{e.name} ({e.role})</option>)}
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-sm font-bold text-gray-700 mb-1">{t('letterType')}</label>
                                                <select value={letterType} onChange={e=>setLetterType(e.target.value)} className="w-full p-3 border border-gray-200 rounded-xl bg-gray-50 outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500">
                                                    <option>Warning Letter</option>
                                                    <option>Promotion Letter</option>
                                                    <option>Appreciation Letter</option>
                                                    <option>Termination Letter</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-sm font-bold text-gray-700 mb-1">{t('reasonDetails')}</label>
                                                <textarea value={letterReason} onChange={e=>setLetterReason(e.target.value)} className="w-full h-24 p-3 border border-gray-200 rounded-xl bg-gray-50 outline-none focus:ring-2 focus:ring-purple-500/20 focus:border-purple-500 resize-none"></textarea>
                                            </div>
                                            <button 
                                                onClick={handleAILetter}
                                                disabled={!selectedEmpId || !letterReason}
                                                className="w-full py-3.5 bg-purple-600 hover:bg-purple-700 disabled:bg-gray-300 text-white font-bold rounded-xl transition-all shadow-md flex items-center justify-center gap-2"
                                            >
                                                <Sparkles size={18} /> {t('draftLetterAI')}
                                            </button>
                                        </div>
                                    </div>
                                </div>
                            )}
                        </div>
                    )}
                </div>
            )}

            {/* AI Modal */}
            {aiModal.show && (
                <div className="fixed inset-0 bg-black/60 z-[200] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-2xl overflow-hidden shadow-2xl flex flex-col max-h-[90vh]">
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gradient-to-r from-purple-600/10 to-blue-600/10 shrink-0">
                            <h3 className="font-black text-lg text-gray-800 flex items-center gap-2"><Sparkles className="text-purple-600"/> {aiModal.title}</h3>
                            <button onClick={() => setAiModal({ ...aiModal, show: false })} className="text-gray-400 hover:text-red-500 transition-colors"><X size={24} /></button>
                        </div>
                        <div className="p-6 overflow-y-auto custom-scrollbar flex-1">
                            {aiModal.loading ? (
                                <div className="flex flex-col items-center justify-center h-48">
                                    <div className="w-12 h-12 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin mb-4"></div>
                                    <p className="text-gray-500 font-bold tracking-widest uppercase text-sm animate-pulse">AI is thinking...</p>
                                </div>
                            ) : (
                                <div className="bg-gray-50 p-6 rounded-xl border border-gray-100 text-gray-800 whitespace-pre-wrap text-sm leading-relaxed font-medium shadow-inner min-h-[12rem]">
                                    {aiModal.content}
                                </div>
                            )}
                        </div>
                        <div className="p-4 border-t border-gray-100 flex justify-end shrink-0 bg-gray-50/50">
                            <button onClick={() => setAiModal({ ...aiModal, show: false })} className="px-8 py-2.5 bg-gray-900 text-white font-black uppercase tracking-wider text-xs rounded-xl hover:bg-black transition-colors shadow-md">{t('close')}</button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default HR;
