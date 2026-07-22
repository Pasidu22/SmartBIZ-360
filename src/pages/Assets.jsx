import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { Building, Plus, Edit, Trash2, TrendingDown, DollarSign, Calendar, X, AlertTriangle, Sparkles, Loader2 } from 'lucide-react';
import * as db from '../services/db';
import { formatCurrency } from '../utils/formatters';
import { showConfirm, showAlert } from '../services/nativeService';

const Assets = () => {
    const { t } = useLanguage();
    const [assets, setAssets] = useState([]);
    const [loading, setLoading] = useState(true);

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [linkToExpenses, setLinkToExpenses] = useState(true);

    const [isAIModalOpen, setIsAIModalOpen] = useState(false);
    const [isAILoading, setIsAILoading] = useState(false);
    const [aiInsight, setAiInsight] = useState('');

    const [formData, setFormData] = useState({
        name: '',
        category: 'Machinery',
        purchaseDate: new Date().toLocaleDateString('en-CA'),
        purchaseValue: '',
        salvageValue: '0',
        usefulLife: '5'
    });

    const categories = ['Vehicles', 'Machinery', 'IT Equipment', 'Furniture', 'Property', 'Other'];

    useEffect(() => {
        loadAssets();
    }, []);

    const loadAssets = async () => {
        setLoading(true);
        const data = await db.getAssets();
        setAssets(data || []);
        setLoading(false);
    };

    const calculateDepreciation = (asset) => {
        const purchaseValue = parseFloat(asset.purchaseValue) || 0;
        const salvageValue = parseFloat(asset.salvageValue) || 0;
        const usefulLife = parseFloat(asset.usefulLife) || 1;
        
        const purchaseDate = new Date(asset.purchaseDate);
        const today = new Date();
        
        // Calculate age in years
        const ageInMs = today - purchaseDate;
        const ageInYears = ageInMs / (1000 * 60 * 60 * 24 * 365.25);
        
        const depreciableCost = purchaseValue - salvageValue;
        const annualDepreciation = depreciableCost / usefulLife;

        // If asset is older than useful life, it has fully depreciated to salvage value
        if (ageInYears >= usefulLife) {
            return {
                accumulatedDepreciation: depreciableCost,
                currentValue: salvageValue,
                annualDepreciation
            };
        }

        const accumulatedDepreciation = ageInYears * annualDepreciation;
        const currentValue = purchaseValue - accumulatedDepreciation;

        return {
            accumulatedDepreciation: Math.max(0, accumulatedDepreciation),
            currentValue: Math.max(salvageValue, currentValue),
            annualDepreciation,
            isFullyDepreciated: ageInYears >= usefulLife
        };
    };

    const resetForm = () => {
        setFormData({
            name: '',
            category: 'Machinery',
            purchaseDate: new Date().toLocaleDateString('en-CA'),
            purchaseValue: '',
            salvageValue: '0',
            usefulLife: '5'
        });
        setIsEditing(false);
        setEditingId(null);
        setLinkToExpenses(true);
    };

    const handleSave = async () => {
        if (!formData.name || !formData.purchaseValue || !formData.usefulLife) {
            showAlert(t('error') || 'Error', t('fillRequiredFields') || 'Please fill all required fields.');
            return;
        }

        const assetData = {
            ...formData,
            purchaseValue: parseFloat(formData.purchaseValue),
            salvageValue: parseFloat(formData.salvageValue),
            usefulLife: parseFloat(formData.usefulLife)
        };

        if (isEditing) {
            await db.updateAsset({ ...assetData, id: editingId });
        } else {
            await db.addAsset(assetData, linkToExpenses);
        }

        setIsModalOpen(false);
        resetForm();
        loadAssets();
    };

    const handleEdit = (asset) => {
        setFormData({
            name: asset.name,
            category: asset.category,
            purchaseDate: asset.purchaseDate,
            purchaseValue: asset.purchaseValue.toString(),
            salvageValue: asset.salvageValue.toString(),
            usefulLife: asset.usefulLife.toString()
        });
        setEditingId(asset.id);
        setIsEditing(true);
        setIsModalOpen(true);
    };

    const handleDelete = async (id) => {
        if (await showConfirm(t('deleteAsset') || 'Delete Asset', t('deleteAssetConfirm') || 'Are you sure you want to delete this asset?')) {
            await db.deleteAsset(id);
            loadAssets();
        }
    };

    const summary = useMemo(() => {
        let totalPurchase = 0;
        let totalCurrentValue = 0;
        
        assets.forEach(asset => {
            totalPurchase += parseFloat(asset.purchaseValue) || 0;
            const { currentValue } = calculateDepreciation(asset);
            totalCurrentValue += currentValue;
        });

        return { totalPurchase, totalCurrentValue };
    }, [assets]);

    const generateAIInsight = () => {
        setIsAIModalOpen(true);
        setIsAILoading(true);
        
        setTimeout(() => {
            let fullyDepreciatedCount = 0;
            let fullyDepreciatedValue = 0;
            let categories = {};

            assets.forEach(asset => {
                const { isFullyDepreciated } = calculateDepreciation(asset);
                if (isFullyDepreciated) {
                    fullyDepreciatedCount++;
                    fullyDepreciatedValue += (parseFloat(asset.purchaseValue) || 0);
                }
                categories[asset.category] = (categories[asset.category] || 0) + 1;
            });

            if (assets.length === 0) {
                setAiInsight("You haven't added any assets yet. Start tracking your equipment, vehicles, and property to get AI insights on your capital valuation.");
            } else if (fullyDepreciatedCount > 0) {
                setAiInsight(`Based on your asset register, you have ${fullyDepreciatedCount} fully depreciated asset(s) with an initial purchase value of ${formatCurrency(fullyDepreciatedValue)}. We recommend reviewing these items (especially IT equipment) for potential upgrades to maintain operational efficiency and claim fresh capital allowances.`);
            } else {
                const topCategory = Object.keys(categories).reduce((a, b) => categories[a] > categories[b] ? a : b, '');
                setAiInsight(`Your asset portfolio looks healthy. Most of your investments are concentrated in '${topCategory}'. Continuing to track your assets this way will ensure accurate balance sheets and optimize your tax depreciation claims at the end of the year.`);
            }

            setIsAILoading(false);
        }, 1500);
    };

    return (
        <div className="h-full flex flex-col p-6 space-y-6 overflow-y-auto bg-gray-50/50">
            <div className="flex justify-between items-end">
                <div>
                    <div className="flex flex-col">
                        <span className="text-[10px] font-black tracking-widest text-blue-600 uppercase mb-0.5 flex items-center gap-1 opacity-80">✨ SMARTBIZ AI</span>
                        <h1 className="text-2xl font-black text-gray-800 flex items-center gap-3 tracking-tight">
                        <div className="p-2 bg-blue-500/10 text-blue-600 rounded-xl">
                            <Building size={28} />
                        </div>
                        {t('assetsManagement') || "Assets Management"}
                    </h1>
                    </div>
                    <p className="text-gray-500 mt-1 font-medium text-sm">
                        {t('assetsDesc') || "Manage capital expenses and asset depreciation."}
                    </p>
                </div>
                <div className="flex items-center gap-2">
                    <button
                        onClick={generateAIInsight}
                        className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500 text-white font-bold rounded-xl hover:brightness-110 shadow-lg shadow-purple-500/20 transition-all active:scale-95 text-sm"
                    >
                        <Sparkles size={18} /> {t('aiInsights') || "AI Insights"}
                    </button>
                    <button
                        onClick={() => { resetForm(); setIsModalOpen(true); }}
                        className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-md text-sm"
                    >
                        <Plus size={18} /> {t('addAsset') || "Add Asset"}
                    </button>
                </div>
            </div>

            {/* Summary Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
                    <div className="p-3 bg-blue-50 text-blue-600 rounded-xl">
                        <DollarSign size={24} />
                    </div>
                    <div>
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">{t('totalPurchaseValue') || "Total Purchase Value"}</p>
                        <h2 className="text-2xl font-black text-gray-800">{formatCurrency(summary.totalPurchase)}</h2>
                    </div>
                </div>
                <div className="bg-white p-6 rounded-2xl shadow-sm border border-gray-100 flex items-center gap-4">
                    <div className="p-3 bg-green-50 text-green-600 rounded-xl">
                        <TrendingDown size={24} />
                    </div>
                    <div>
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-widest">{t('currentBookValue') || "Current Book Value"}</p>
                        <h2 className="text-2xl font-black text-green-600">{formatCurrency(summary.totalCurrentValue)}</h2>
                    </div>
                </div>
            </div>

            {/* Asset List */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex-1 overflow-hidden flex flex-col">
                <div className="overflow-auto">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 border-b border-gray-100 sticky top-0">
                            <tr>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">{t('assetName') || "Asset"}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">{t('category') || "Category"}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">{t('purchaseDate') || "Purchase Date"}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">{t('purchaseValue') || "Purchase Value"}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">{t('currentValue') || "Current Value"}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">{t('actions') || "Actions"}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {loading ? (
                                <tr><td colSpan="6" className="p-10 text-center text-gray-500">{t('loading')}</td></tr>
                            ) : assets.length === 0 ? (
                                <tr>
                                    <td colSpan="6" className="p-10 text-center text-gray-500">
                                        {t('noAssets') || "No assets recorded yet."}
                                    </td>
                                </tr>
                            ) : (
                                assets.map(asset => {
                                    const { currentValue } = calculateDepreciation(asset);
                                    return (
                                        <tr key={asset.id} className="hover:bg-gray-50">
                                            <td className="p-4 font-bold text-gray-800">{asset.name}</td>
                                            <td className="p-4">
                                                <span className="px-2 py-1 bg-gray-100 text-gray-600 text-xs font-bold rounded-md">
                                                    {asset.category}
                                                </span>
                                            </td>
                                            <td className="p-4 text-sm text-gray-600">{asset.purchaseDate}</td>
                                            <td className="p-4 text-right font-medium text-gray-600">{formatCurrency(asset.purchaseValue)}</td>
                                            <td className="p-4 text-right font-bold text-blue-600">{formatCurrency(currentValue)}</td>
                                            <td className="p-4">
                                                <div className="flex items-center justify-center gap-2">
                                                    <button onClick={() => handleEdit(asset)} className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg">
                                                        <Edit size={16} />
                                                    </button>
                                                    <button onClick={() => handleDelete(asset.id)} className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg">
                                                        <Trash2 size={16} />
                                                    </button>
                                                </div>
                                            </td>
                                        </tr>
                                    );
                                })
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Add/Edit Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/60 z-[200] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-lg shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="flex justify-between items-center p-6 border-b border-gray-100 bg-gray-50/50">
                            <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                                <Building className="text-blue-600" />
                                {isEditing ? (t('editAsset') || "Edit Asset") : (t('addAsset') || "Add Asset")}
                            </h2>
                            <button onClick={() => setIsModalOpen(false)} className="text-gray-400 hover:text-gray-600 bg-gray-100 hover:bg-gray-200 p-2 rounded-xl transition-colors">
                                <X size={20} />
                            </button>
                        </div>

                        <div className="p-6 space-y-4">
                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">{t('assetName') || "Asset Name"} *</label>
                                <input
                                    type="text"
                                    value={formData.name}
                                    onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                    placeholder="e.g. Delivery Van, Mac Mini"
                                    className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-1">{t('category') || "Category"}</label>
                                    <select
                                        value={formData.category}
                                        onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                                    >
                                        {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                                    </select>
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-1">{t('purchaseDate') || "Purchase Date"}</label>
                                    <input
                                        type="date"
                                        value={formData.purchaseDate}
                                        onChange={(e) => setFormData({ ...formData, purchaseDate: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                                    />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-1">{t('purchaseValue') || "Purchase Value"} (Rs) *</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={formData.purchaseValue}
                                        onChange={(e) => setFormData({ ...formData, purchaseValue: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20 font-bold text-blue-600"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-bold text-gray-700 mb-1">{t('salvageValue') || "Salvage Value"} (Rs)</label>
                                    <input
                                        type="number"
                                        min="0"
                                        step="0.01"
                                        value={formData.salvageValue}
                                        onChange={(e) => setFormData({ ...formData, salvageValue: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                                        title="Estimated value at the end of its useful life"
                                    />
                                </div>
                            </div>

                            <div>
                                <label className="block text-sm font-bold text-gray-700 mb-1">{t('usefulLife') || "Useful Life"} ({t('years') || "Years"}) *</label>
                                <input
                                    type="number"
                                    min="1"
                                    step="1"
                                    value={formData.usefulLife}
                                    onChange={(e) => setFormData({ ...formData, usefulLife: e.target.value })}
                                    className="w-full px-4 py-2 border border-gray-200 rounded-xl focus:outline-none focus:border-blue-500 focus:ring-2 focus:ring-blue-500/20"
                                />
                                <p className="text-xs text-gray-500 mt-1">
                                    Depreciation is calculated linearly over these years.
                                </p>
                            </div>

                            {!isEditing && (
                                <div className="p-4 bg-orange-50 border border-orange-100 rounded-xl flex items-start gap-3 mt-4">
                                    <div className="mt-0.5">
                                        <input 
                                            type="checkbox" 
                                            id="linkExp" 
                                            checked={linkToExpenses}
                                            onChange={(e) => setLinkToExpenses(e.target.checked)}
                                            className="w-4 h-4 text-orange-600 rounded border-gray-300 focus:ring-orange-500"
                                        />
                                    </div>
                                    <div className="flex-1">
                                        <label htmlFor="linkExp" className="text-sm font-bold text-orange-800 block cursor-pointer">
                                            {t('recordAsCapitalExpense') || "Record as Capital Expense"}
                                        </label>
                                        <p className="text-xs text-orange-700 mt-0.5 leading-relaxed">
                                            {t('recordAsCapitalExpenseDesc') || "Checking this will automatically add an outgoing payment to the Expenses module to accurately track your cash flow."}
                                        </p>
                                    </div>
                                </div>
                            )}
                        </div>

                        <div className="p-6 border-t border-gray-100 flex justify-end gap-3 bg-gray-50/50">
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="px-6 py-2.5 font-bold text-gray-600 bg-white border border-gray-200 rounded-xl hover:bg-gray-50 active:scale-95 transition-all"
                            >
                                {t('cancel') || "Cancel"}
                            </button>
                            <button
                                onClick={handleSave}
                                className="px-6 py-2.5 font-bold text-white bg-blue-600 rounded-xl hover:bg-blue-700 active:scale-95 transition-all shadow-md shadow-blue-500/20"
                            >
                                {t('save') || "Save"}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* AI Insights Modal */}
            {isAIModalOpen && (
                <div className="fixed inset-0 bg-black/60 z-[200] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-md shadow-2xl overflow-hidden animate-in fade-in zoom-in duration-200 relative border border-purple-100">
                        <div className="absolute top-0 left-0 w-full h-1 bg-gradient-to-r from-indigo-500 via-purple-500 to-pink-500"></div>
                        <div className="p-6">
                            <div className="flex justify-between items-start mb-4">
                                <div className="flex items-center gap-3">
                                    <div className="p-2.5 bg-purple-50 text-purple-600 rounded-xl">
                                        <Sparkles size={24} />
                                    </div>
                                    <h2 className="text-xl font-black text-gray-800 tracking-tight">SmartBIZ AI Insights</h2>
                                </div>
                                <button onClick={() => setIsAIModalOpen(false)} className="text-gray-400 hover:text-gray-600 bg-gray-50 hover:bg-gray-100 p-2 rounded-xl transition-colors">
                                    <X size={20} />
                                </button>
                            </div>
                            
                            <div className="bg-purple-50/50 rounded-xl p-5 border border-purple-100/50">
                                {isAILoading ? (
                                    <div className="flex flex-col items-center justify-center py-6 gap-3">
                                        <Loader2 className="animate-spin text-purple-600" size={32} />
                                        <p className="text-purple-600 font-bold text-sm animate-pulse">Analyzing Asset Portfolio...</p>
                                    </div>
                                ) : (
                                    <p className="text-gray-700 font-medium leading-relaxed text-sm">
                                        {aiInsight}
                                    </p>
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Assets;
