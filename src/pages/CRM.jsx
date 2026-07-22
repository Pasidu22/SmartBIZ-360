import React, { useState, useEffect } from 'react';
import { Users, UserPlus, Search, Phone, MapPin, CreditCard, ChevronRight, Plus, Trash2, Edit2, X, Check, ArrowRight, History, Wallet } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import * as db from '../services/db';
import { showAlert, showConfirm, showToast } from '../services/nativeService';
import { formatCurrency } from '../utils/formatters';
import * as aiService from '../services/aiService';
import { Brain, TrendingUp, AlertTriangle, Calendar, Star, PhoneCall, MessageCircle, Bell } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

const CRM = () => {
    const { t, language } = useLanguage();
    const { businessProfile } = useAuth();
    const [customers, setCustomers] = useState([]);
    const [loading, setLoading] = useState(true);
    const [searchTerm, setSearchTerm] = useState('');
    const [showModal, setShowModal] = useState(false);
    const [editingCustomer, setEditingCustomer] = useState(null);
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [activeAiFilter, setActiveAiFilter] = useState(null); // 'loyal', 'due_soon', 'at_risk'
    const [formData, setFormData] = useState({ name: '', phone: '', address: '' });
    const [showPaymentModal, setShowPaymentModal] = useState(false);
    const [paymentAmount, setPaymentAmount] = useState('');
    const [transactions, setTransactions] = useState([]);
    const [loadingTxns, setLoadingTxns] = useState(false);
    const [aiInsights, setAiInsights] = useState(null);
    const [apiKey, setApiKey] = useState(null);

    useEffect(() => {
        loadCustomers();
    }, []);

    const loadCustomers = async () => {
        setLoading(true);
        try {
            const data = await db.getCustomers();
            setCustomers(data || []);
            
            // Load AI Insights
            const insights = await aiService.getAIInsights();
            setAiInsights(insights);
        } catch (error) {
            console.error("Error loading customers:", error);
        } finally {
            setLoading(false);
        }

        // Load AI Settings
        const aiData = await db.getSettings('ai');
        if (aiData && aiData.apiKey) setApiKey(aiData.apiKey);
    };

    const handleSaveCustomer = async (e) => {
        e.preventDefault();
        try {
            if (editingCustomer) {
                await db.updateCustomer({ ...editingCustomer, ...formData });
                showToast(t('customerUpdated') || 'Customer updated!');
            } else {
                await db.addCustomer({ ...formData, creditBalance: 0 });
                showToast(t('customerAdded') || 'Customer added!');
            }
            setShowModal(false);
            setEditingCustomer(null);
            setFormData({ name: '', phone: '', address: '' });
            loadCustomers();
        } catch (error) {
            console.error("Error saving customer:", error);
            showAlert('Error', 'Failed to save customer.');
        }
    };

    const handleDeleteCustomer = async (id) => {
        const confirmed = await showConfirm(
            t('confirm') || 'Confirm',
            t('deleteCustomerConfirm') || 'Are you sure you want to delete this customer?'
        );
        if (confirmed) {
            try {
                await db.deleteCustomer(id);
                showToast('Deleted');
                if (selectedCustomer?.id === id) setSelectedCustomer(null);
                loadCustomers();
            } catch (error) {
                console.error("Error deleting customer:", error);
                showAlert('Error', 'Failed to delete customer.');
            }
        }
    };

    const openEditModal = (cust) => {
        setEditingCustomer(cust);
        setFormData({ name: cust.name, phone: cust.phone || '', address: cust.address || '' });
        setShowModal(true);
    };

    const handleSelectCustomer = async (cust) => {
        setSelectedCustomer(cust);
        setLoadingTxns(true);
        try {
            const txns = await db.getCreditTransactions(cust.id);
            setTransactions(txns || []);
        } catch (error) {
            console.error("Error loading transactions:", error);
        } finally {
            setLoadingTxns(false);
        }
    };

    const handleCollectPayment = async (e) => {
        e.preventDefault();
        const amount = parseFloat(paymentAmount);
        if (isNaN(amount) || amount <= 0) return;

        try {
            await db.addCreditPayment(selectedCustomer.id, {
                amount: amount,
                note: 'Manual Payment Collection',
                method: 'cash'
            });
            showToast(t('paymentSuccess') || 'Payment recorded!');
            setShowPaymentModal(false);
            setPaymentAmount('');
            // Refresh
            loadCustomers();
            const updated = await db.getCreditTransactions(selectedCustomer.id);
            setTransactions(updated);
            
            // Re-select customer to get updated balance
            const allCusts = await db.getCustomers();
            const freshCust = allCusts.find(c => c.id === selectedCustomer.id);
            if (freshCust) setSelectedCustomer(freshCust);

        } catch (error) {
            console.error("Error collecting payment:", error);
            showAlert('Error', 'Failed to record payment.');
        }
    };

    const handleWhatsAppLink = async (customer, aiData) => {
        let message = "";
        if (apiKey) {
            showToast(language === 'si' ? 'AI පණිවිඩය සකස් කරමින්...' : 'Generating AI message...');
            message = await aiService.generateSmartMessageAI(customer, aiData, language, businessProfile?.name, apiKey);
            db.logAiUsage('text_gen', { model: 'gpt-4o-mini', source: 'crm_nudge' });
        } else {
            message = aiService.generateSmartMessage(customer, aiData, language, businessProfile?.name);
        }

        // Clean phone number: remove non-digits
        const cleanPhone = customer.phone.replace(/\D/g, '');
        // If it starts with 0, replace with 94 (Sri Lanka prefix) if no prefix exists
        const dialPrefix = cleanPhone.startsWith('0') ? '94' + cleanPhone.substring(1) : cleanPhone;
        
        const url = `https://wa.me/${dialPrefix}?text=${encodeURIComponent(message)}`;
        window.open(url, '_blank', 'noopener,noreferrer');
    };

    const handleCallLink = (phone) => {
        if (!phone) return;
        window.location.href = `tel:${phone}`;
    };

    const filteredCustomers = customers.filter(c => {
        const matchesSearch = c.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
                             (c.phone && c.phone.includes(searchTerm));
        
        if (!activeAiFilter) return matchesSearch;

        const aiData = aiInsights?.customerStats.find(s => s.id === c.id);
        if (activeAiFilter === 'loyal') return matchesSearch && aiData?.visitCount >= 5;
        if (activeAiFilter === 'due_soon') return matchesSearch && aiData?.aiStatus === 'due_soon';
        if (activeAiFilter === 'at_risk') return matchesSearch && aiData?.churnRisk === 'high';

        return matchesSearch;
    });

    const totalCreditAmount = customers.reduce((sum, c) => sum + (c.creditBalance || 0), 0);

    return (
        <div className="h-full flex flex-col gap-6 overflow-hidden">
            {/* Header with Stats */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 shrink-0">
                <div>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black tracking-widest text-blue-600 uppercase mb-0.5 flex items-center gap-1 opacity-80">✨ SMARTBIZ AI</span>
                        <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                        <Users className="text-blue-600" />
                        {t('crmTitle')}
                    </h1>
                    </div>
                    <p className="text-gray-500 text-sm">{customers.length} {t('customerDb')}</p>
                </div>

                <div className="flex items-center gap-4">
                    <div className="bg-white p-3 px-5 rounded-2xl shadow-sm border border-orange-100 flex items-center gap-3">
                        <div className="p-2 bg-orange-50 text-orange-600 rounded-lg">
                            <Wallet size={20} />
                        </div>
                        <div>
                            <p className="text-[10px] text-gray-400 font-bold uppercase tracking-wider">{t('totalCredit')}</p>
                            <p className="text-lg font-black text-orange-600">{formatCurrency(totalCreditAmount)}</p>
                        </div>
                    </div>
                    <button
                        onClick={() => { setEditingCustomer(null); setFormData({ name: '', phone: '', address: '' }); setShowModal(true); }}
                        className="bg-premium-gradient text-white px-5 py-3 rounded-2xl font-bold shadow-lg shadow-blue-500/20 flex items-center gap-2 hover:scale-105 transition-all active:scale-95"
                    >
                        <UserPlus size={20} />
                        <span className="hidden sm:inline">{t('addCustomer')}</span>
                    </button>
                </div>
            </div>

            {/* AI Insights Summary Bar */}
            {aiInsights && (
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 shrink-0">
                    <button 
                        onClick={() => setActiveAiFilter(activeAiFilter === 'loyal' ? null : 'loyal')}
                        className={`bg-white p-4 rounded-3xl border shadow-sm flex items-center gap-4 group transition-all text-left ${activeAiFilter === 'loyal' ? 'border-blue-600 ring-2 ring-blue-50 ring-inset' : 'border-gray-100 hover:border-blue-100'}`}
                    >
                        <div className={`p-3 rounded-2xl group-hover:scale-110 transition-transform ${activeAiFilter === 'loyal' ? 'bg-blue-600 text-white' : 'bg-blue-50 text-blue-600'}`}>
                            <Brain size={24} />
                        </div>
                        <div>
                            <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest">{t('smartInsights')}</p>
                            <p className="text-lg font-black text-gray-800">{aiInsights.summary.loyalCount} <span className="text-xs text-gray-400 font-bold">{t('loyalCustomer')}</span></p>
                        </div>
                    </button>
                    
                    <button 
                        onClick={() => setActiveAiFilter(activeAiFilter === 'due_soon' ? null : 'due_soon')}
                        className={`bg-white p-4 rounded-3xl border shadow-sm flex items-center gap-4 group transition-all text-left ${activeAiFilter === 'due_soon' ? 'border-orange-600 ring-2 ring-orange-50 ring-inset' : 'border-gray-100 hover:border-orange-100'}`}
                    >
                        <div className={`p-3 rounded-2xl group-hover:scale-110 transition-transform ${activeAiFilter === 'due_soon' ? 'bg-orange-600 text-white' : 'bg-orange-50 text-orange-600'}`}>
                            <Calendar size={24} />
                        </div>
                        <div>
                            <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest">{t('dueSoonVisit')}</p>
                            <p className="text-lg font-black text-gray-800">{aiInsights.summary.totalDueSoon} <span className="text-xs text-gray-400 font-bold">{t('customers')}</span></p>
                        </div>
                    </button>

                    <button 
                        onClick={() => setActiveAiFilter(activeAiFilter === 'at_risk' ? null : 'at_risk')}
                        className={`bg-white p-4 rounded-3xl border shadow-sm flex items-center gap-4 group transition-all text-left ${activeAiFilter === 'at_risk' ? 'border-red-600 ring-2 ring-red-50 ring-inset' : 'border-gray-100 hover:border-red-100'}`}
                    >
                        <div className={`p-3 rounded-2xl group-hover:scale-110 transition-transform ${activeAiFilter === 'at_risk' ? 'bg-red-600 text-white' : 'bg-red-50 text-red-600'}`}>
                            <AlertTriangle size={24} />
                        </div>
                        <div>
                            <p className="text-[10px] text-gray-400 font-black uppercase tracking-widest">{t('atRisk')}</p>
                            <p className="text-lg font-black text-gray-800">{aiInsights.summary.totalAtRisk} <span className="text-xs text-gray-400 font-bold">{t('customers')}</span></p>
                        </div>
                    </button>
                </div>
            )}

            {/* Main Content Area */}
            <div className="flex-1 flex flex-col lg:flex-row gap-6 overflow-hidden">
                {/* Left Side: List */}
                <div className="flex-1 bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col overflow-hidden">
                    <div className="p-4 border-b border-gray-50 shrink-0">
                        <div className="relative">
                            <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                            <input
                                type="text"
                                placeholder={t('searchCustomers')}
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-12 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none text-sm font-medium"
                            />
                        </div>
                    </div>

                    <div className="flex-1 overflow-y-auto custom-scrollbar p-2">
                        {loading ? (
                            <div className="h-full flex items-center justify-center text-gray-400">{t('loading')}</div>
                        ) : filteredCustomers.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-4">
                                <Users size={48} className="opacity-10" />
                                <p>{t('noCustomers')}</p>
                            </div>
                        ) : (
                            <div className="space-y-1">
                                {filteredCustomers.map(cust => {
                                    const aiData = aiInsights?.customerStats.find(s => s.id === cust.id);
                                    return (
                                        <button
                                            key={cust.id}
                                            onClick={() => handleSelectCustomer(cust)}
                                            className={`w-full group p-4 rounded-2xl flex items-center justify-between transition-all border-l-4 ${selectedCustomer?.id === cust.id ? 'bg-blue-50 border-blue-600' : 'hover:bg-gray-50 border-transparent'}`}
                                        >
                                            <div className="flex items-center gap-4">
                                                <div className={`w-12 h-12 rounded-2xl flex items-center justify-center font-bold text-lg ${selectedCustomer?.id === cust.id ? 'bg-blue-600 text-white' : 'bg-gray-100 text-gray-500 group-hover:bg-blue-100 group-hover:text-blue-600'}`}>
                                                    {cust.name.charAt(0).toUpperCase()}
                                                </div>
                                                <div className="text-left">
                                                    <div className="flex items-center gap-2">
                                                        <h3 className="font-bold text-gray-800">{cust.name}</h3>
                                                        {aiData?.churnRisk === 'high' && (
                                                            <span className="bg-red-100 text-red-600 text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-tighter flex items-center gap-0.5">
                                                                <AlertTriangle size={8} /> {t('atRisk')}
                                                            </span>
                                                        )}
                                                        {aiData?.aiStatus === 'due_soon' && (
                                                            <span className="bg-blue-100 text-blue-600 text-[8px] font-black px-1.5 py-0.5 rounded-full uppercase tracking-tighter flex items-center gap-0.5">
                                                                <Calendar size={8} /> {t('dueSoonVisit')}
                                                            </span>
                                                        )}
                                                    </div>
                                                    <p className="text-xs text-gray-400 flex items-center gap-1 font-medium">
                                                        <Phone size={12} /> {cust.phone || 'N/A'}
                                                    </p>
                                                </div>
                                            </div>
                                            <div className="flex flex-col items-end gap-1">
                                                <p className={`font-black text-sm ${cust.creditBalance > 0 ? 'text-orange-600' : 'text-green-600'}`}>
                                                    {formatCurrency(cust.creditBalance || 0)}
                                                </p>
                                                <ChevronRight size={16} className={`transition-transform duration-300 ${selectedCustomer?.id === cust.id ? 'translate-x-1 text-blue-600' : 'text-gray-300 group-hover:text-gray-400'}`} />
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Side: Details */}
                <div className={`w-full lg:w-[450px] bg-white rounded-3xl shadow-sm border border-gray-100 flex flex-col overflow-hidden ${!selectedCustomer && 'hidden lg:flex items-center justify-center text-gray-400'}`}>
                    {selectedCustomer ? (
                        <div className="flex-1 overflow-y-auto custom-scrollbar flex flex-col">
                            {/* Detail Header */}
                            <div className="p-6 pb-0">
                                <div className="flex justify-between items-start mb-6">
                                    <div className="flex items-center gap-4">
                                        <div className="w-16 h-16 bg-blue-600 rounded-2xl flex items-center justify-center text-white text-2xl font-black shadow-lg shadow-blue-500/20">
                                            {selectedCustomer.name.charAt(0).toUpperCase()}
                                        </div>
                                        <div>
                                            <h2 className="text-xl font-black text-gray-800">{selectedCustomer.name}</h2>
                                            <p className="text-xs text-gray-400 font-bold tracking-widest uppercase mt-1">Ref: #{selectedCustomer.id.slice(-6)}</p>
                                        </div>
                                    </div>
                                    <div className="flex items-center gap-2">
                                        {selectedCustomer.phone && (
                                            <>
                                                <button 
                                                    onClick={() => handleCallLink(selectedCustomer.phone)}
                                                    className="p-2.5 bg-green-50 text-green-600 hover:bg-green-100 rounded-xl transition-all"
                                                    title={t('callCustomer')}
                                                >
                                                    <PhoneCall size={18} />
                                                </button>
                                                <button 
                                                    onClick={() => {
                                                        const aiData = aiInsights?.customerStats.find(s => s.id === selectedCustomer.id);
                                                        handleWhatsAppLink(selectedCustomer, aiData);
                                                    }}
                                                    className="p-2.5 bg-emerald-50 text-emerald-600 hover:bg-emerald-100 rounded-xl transition-all"
                                                    title={t('whatsappMessage')}
                                                >
                                                    <MessageCircle size={18} />
                                                </button>
                                            </>
                                        )}
                                        <button onClick={() => openEditModal(selectedCustomer)} className="p-2.5 bg-gray-50 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-xl transition-all">
                                            <Edit2 size={18} />
                                        </button>
                                        <button onClick={() => handleDeleteCustomer(selectedCustomer.id)} className="p-2.5 bg-gray-50 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-xl transition-all">
                                            <Trash2 size={18} />
                                        </button>
                                    </div>
                                </div>

                                <div className="grid grid-cols-2 gap-4 mb-6">
                                    <div className="p-4 bg-gray-50 rounded-2xl flex flex-col gap-1">
                                        <p className="text-[10px] text-gray-400 font-black uppercase tracking-wider">{t('customerPhone')}</p>
                                        <p className="text-sm font-bold text-gray-700">{selectedCustomer.phone || '-'}</p>
                                    </div>
                                    <div className="p-4 bg-gray-50 rounded-2xl flex flex-col gap-1">
                                        <p className="text-[10px] text-gray-400 font-black uppercase tracking-wider">{t('customerAddress')}</p>
                                        <p className="text-sm font-bold text-gray-700 line-clamp-1">{selectedCustomer.address || '-'}</p>
                                    </div>
                                </div>

                                {/* AI Customer Insights Section */}
                                {aiInsights?.customerStats.find(s => s.id === selectedCustomer.id) && (() => {
                                    const stats = aiInsights.customerStats.find(s => s.id === selectedCustomer.id);
                                    return (
                                        <div className="mb-6 p-4 bg-blue-50/50 border border-blue-100 rounded-3xl space-y-4">
                                            <div className="flex items-center gap-2 text-blue-700">
                                                <Brain size={18} />
                                                <h4 className="text-xs font-black uppercase tracking-widest">{t('smartInsights')}</h4>
                                            </div>
                                            
                                            <div className="grid grid-cols-2 gap-4">
                                                <div className="space-y-1">
                                                    <p className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">{t('avgGap')}</p>
                                                    <p className="text-sm font-black text-gray-700">{stats.avgGapDays || 0} {t('days')}</p>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">{t('predictedVisit')}</p>
                                                    <p className="text-sm font-black text-blue-600">
                                                        {stats.predictedNextVisit ? new Date(stats.predictedNextVisit).toLocaleDateString() : '-'}
                                                    </p>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">{t('visitFrequency')}</p>
                                                    <p className="text-sm font-black text-gray-700">{stats.visitCount} {t('times')}</p>
                                                </div>
                                                <div className="space-y-1">
                                                    <p className="text-[9px] text-gray-400 font-bold uppercase tracking-tighter">{t('totalSpend')}</p>
                                                    <p className="text-sm font-black text-green-600">{formatCurrency(stats.totalSpend || 0)}</p>
                                                </div>
                                            </div>

                                            {stats.churnRisk === 'high' && (
                                                <div className="p-3 bg-red-100 rounded-xl flex items-center justify-between gap-3 text-red-700">
                                                    <div className="flex items-center gap-3">
                                                        <AlertTriangle size={20} />
                                                        <div>
                                                            <p className="text-[10px] font-black uppercase tracking-tighter leading-none">{t('atRisk')}</p>
                                                            <p className="text-[9px] font-medium opacity-80">{t('atRiskDesc')}</p>
                                                        </div>
                                                    </div>
                                                    <button 
                                                        onClick={() => handleWhatsAppLink(selectedCustomer, stats)}
                                                        className="px-3 py-1.5 bg-red-600 text-white rounded-lg text-[10px] font-bold hover:bg-red-700 transition-colors flex items-center gap-1 shrink-0"
                                                    >
                                                        <Bell size={10} /> {t('sendReminder')}
                                                    </button>
                                                </div>
                                            )}

                                            {(stats.aiStatus === 'due_soon' || selectedCustomer.creditBalance > 0) && stats.churnRisk !== 'high' && (
                                                <button 
                                                    onClick={() => handleWhatsAppLink(selectedCustomer, stats)}
                                                    className="w-full p-2.5 bg-blue-600 text-white rounded-xl text-[10px] font-bold hover:bg-blue-700 transition-colors flex items-center justify-center gap-2"
                                                >
                                                    <Bell size={14} /> {t('sendReminder')}
                                                </button>
                                            )}
                                        </div>
                                    );
                                })()}

                                <div className="bg-premium-gradient p-6 rounded-2xl text-white shadow-xl shadow-blue-500/10 mb-6 relative overflow-hidden group">
                                    <div className="absolute top-0 right-0 p-4 opacity-10 group-hover:scale-110 transition-transform duration-500">
                                        <Wallet size={80} />
                                    </div>
                                    <div className="relative z-10 flex justify-between items-center">
                                        <div>
                                            <p className="text-xs font-bold text-blue-100 uppercase tracking-widest opacity-80 mb-1">{t('creditBalance')}</p>
                                            <h4 className="text-3xl font-black">{formatCurrency(selectedCustomer.creditBalance || 0)}</h4>
                                        </div>
                                        {selectedCustomer.creditBalance > 0 && (
                                            <button
                                                onClick={() => setShowPaymentModal(true)}
                                                className="bg-white/20 hover:bg-white text-white hover:text-blue-700 p-3 rounded-xl backdrop-blur-md transition-all font-bold flex items-center gap-2 text-sm border border-white/30"
                                            >
                                                <Plus size={18} />
                                                {t('collectPayment')}
                                            </button>
                                        )}
                                    </div>
                                </div>

                                <div className="flex items-center gap-2 mb-4">
                                    <History size={18} className="text-gray-400" />
                                    <h5 className="text-sm font-black text-gray-800 uppercase tracking-widest">{t('transactionHistory')}</h5>
                                </div>
                            </div>

                            {/* History List */}
                            <div className="px-6 pb-6 space-y-3">
                                {loadingTxns ? (
                                    <div className="text-center py-8 text-gray-400 text-sm">Loading history...</div>
                                ) : transactions.length === 0 ? (
                                    <div className="text-center py-8 text-gray-400 text-xs italic">No transactions found</div>
                                ) : (
                                    transactions.map(txn => (
                                        <div key={txn.id} className="p-3 bg-gray-50 rounded-xl border border-gray-100 flex justify-between items-center group hover:border-blue-100 transition-all">
                                            <div className="flex items-center gap-3">
                                                <div className={`p-2 rounded-lg ${txn.amount > 0 ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                                                    {txn.amount > 0 ? <Check size={16} /> : <ArrowRight size={16} />}
                                                </div>
                                                <div>
                                                    <p className="text-xs font-bold text-gray-700">{txn.note || (txn.type === 'payment' ? t('payment') : t('sale'))}</p>
                                                    <p className="text-[10px] text-gray-400 font-medium">{new Date(txn.timestamp).toLocaleString()}</p>
                                                </div>
                                            </div>
                                            <p className={`font-black text-sm ${txn.amount > 0 ? 'text-green-600' : 'text-red-600'}`}>
                                                {txn.amount > 0 ? '-' : '+'} {formatCurrency(Math.abs(txn.amount))}
                                            </p>
                                        </div>
                                    ))
                                )}
                            </div>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-4 p-8 text-center opacity-40">
                            <Users size={64} className="text-gray-300" />
                            <p className="text-sm font-bold tracking-wide uppercase">{t('selectToViewDetails') || 'Select a customer to view details'}</p>
                        </div>
                    )}
                </div>
            </div>

            {/* Add/Edit Modal */}
            {showModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[1000] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl animate-in zoom-in duration-300">
                        <div className="p-6 bg-premium-gradient text-white flex justify-between items-center">
                            <h3 className="text-xl font-black">{editingCustomer ? t('editCustomer') : t('addCustomer')}</h3>
                            <button onClick={() => setShowModal(false)} className="bg-white/20 p-2 rounded-xl hover:bg-white/30 transition-all"><X size={20} /></button>
                        </div>
                        <form onSubmit={handleSaveCustomer} className="p-6 space-y-4">
                            <div className="space-y-1.5">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-1">{t('customerName')}</label>
                                <input
                                    required
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    className="w-full p-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none font-bold"
                                    placeholder="e.g. Kasun Perera"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-1">{t('customerPhone')}</label>
                                <input
                                    type="tel"
                                    value={formData.phone}
                                    onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
                                    className="w-full p-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none font-bold"
                                    placeholder="077xxxxxxx"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-1">{t('customerAddress')}</label>
                                <textarea
                                    value={formData.address}
                                    onChange={(e) => setFormData({ ...formData, address: e.target.value })}
                                    rows="3"
                                    className="w-full p-4 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none font-bold resize-none"
                                    placeholder="Colombo, Sri Lanka"
                                />
                            </div>
                            <button
                                type="submit"
                                className="w-full bg-premium-gradient py-4 rounded-2xl text-white font-black shadow-lg shadow-blue-500/20 active:scale-95 transition-all mt-4"
                            >
                                {editingCustomer ? t('update') : t('save')}
                            </button>
                        </form>
                    </div>
                </div>
            )}

            {/* Payment Collection Modal */}
            {showPaymentModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[1000] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl w-full max-w-sm overflow-hidden shadow-2xl animate-in zoom-in duration-300">
                        <div className="p-6 bg-premium-gradient text-white flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <Wallet size={24} />
                                <h3 className="text-xl font-black">{t('collectPayment')}</h3>
                            </div>
                            <button onClick={() => setShowPaymentModal(false)} className="bg-white/20 p-2 rounded-xl"><X size={20} /></button>
                        </div>
                        <form onSubmit={handleCollectPayment} className="p-6 space-y-6">
                            <div className="text-center">
                                <p className="text-xs font-bold text-gray-400 uppercase tracking-widest mb-1">{t('creditBalance')}</p>
                                <p className="text-3xl font-black text-gray-800">{formatCurrency(selectedCustomer.creditBalance)}</p>
                            </div>
                            <div className="space-y-1.5">
                                <label className="text-xs font-black text-gray-400 uppercase tracking-widest px-1">{t('paymentAmount')}</label>
                                <div className="relative">
                                    <span className="absolute left-4 top-1/2 -translate-y-1/2 font-black text-gray-400">LKR</span>
                                    <input
                                        required
                                        autoFocus
                                        type="number"
                                        step="0.01"
                                        max={selectedCustomer.creditBalance}
                                        value={paymentAmount}
                                        onChange={(e) => setPaymentAmount(e.target.value)}
                                        className="w-full p-5 pl-14 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none text-2xl font-black text-blue-600"
                                        placeholder="0.00"
                                    />
                                </div>
                            </div>
                            <button
                                type="submit"
                                className="w-full bg-premium-gradient py-4 rounded-2xl text-white font-black shadow-lg shadow-blue-500/20 active:scale-95 transition-all flex items-center justify-center gap-2"
                            >
                                <Check size={20} />
                                {t('confirm')}
                            </button>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default CRM;
