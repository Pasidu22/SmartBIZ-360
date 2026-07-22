import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { Plus, Trash2, Briefcase, Calendar, Tag, TrendingDown, Search, Filter, X, Save, FileText, Upload, AlertCircle, CheckCircle2, Clock, ChevronDown, Pencil, Home, Zap, Users, Megaphone } from 'lucide-react';
import { formatCurrency, formatCompactCurrency, getDynamicFontSize } from '../utils/formatters';

const ExpenseStatCard = ({ title, value, icon, color }) => {
    const formattedValue = formatCompactCurrency(value);

    return (
        <div className="bg-white p-3.5 rounded-xl shadow-sm border border-gray-100 flex items-center gap-3 hover:shadow-md transition-shadow group overflow-hidden">
            <div className={`p-2 rounded-lg flex-shrink-0 ${color} group-hover:scale-105 transition-transform`}>
                {React.cloneElement(icon, { size: 18 })}
            </div>
            <div className="min-w-0 flex-1">
                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider truncate">{title}</p>
                <div className="flex items-baseline gap-1 mt-0.5">
                    <h3 className="text-lg font-black text-gray-800 transition-all whitespace-nowrap overflow-hidden text-ellipsis leading-tight">
                        {formattedValue}
                    </h3>
                </div>
            </div>
        </div>
    );
};

const Expenses = () => {
    const { t } = useLanguage();
    const [loading, setLoading] = useState(true);
    const [allExpenses, setAllExpenses] = useState([]);
    const [filteredExpenses, setFilteredExpenses] = useState([]);
    const [filterType, setFilterType] = useState('all'); // all, date, month, year, range
    const [searchTerm, setSearchTerm] = useState('');

    // Filter Inputs
    const [selectedDate, setSelectedDate] = useState(new Date().toLocaleDateString('en-CA'));
    const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [selectedCategory, setSelectedCategory] = useState('Other');
    const [selectedType, setSelectedType] = useState('daily');
    const [showUnpaidOnly, setShowUnpaidOnly] = useState(false);

    const vendors = ['CEB', 'LECO', 'DIALOG', 'MOBITEL', 'FACEBOOK ADDS'];
    const paymentMethods = ['cash', 'card', 'bankTransfer', 'cheque'];

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [isEditing, setIsEditing] = useState(false);
    const [editingId, setEditingId] = useState(null);
    const [newExpense, setNewExpense] = useState({
        description: '',
        amount: '',
        category: 'Other',
        expenseDate: new Date().toLocaleDateString('en-CA'),
        paymentDate: new Date().toLocaleDateString('en-CA'),
        dueDate: '',
        paymentMethod: 'cash',
        paymentStatus: 'unpaid',
        vendor: '',
        attachmentPath: null,
        type: 'daily'
    });

    const resetNewExpense = () => {
        setNewExpense({
            description: '',
            amount: '',
            category: 'Other',
            expenseDate: new Date().toLocaleDateString('en-CA'),
            paymentDate: new Date().toLocaleDateString('en-CA'),
            dueDate: '',
            paymentMethod: 'cash',
            paymentStatus: 'unpaid',
            vendor: '',
            attachmentPath: null,
            type: 'daily'
        });
        setIsEditing(false);
        setEditingId(null);
    };

    useEffect(() => {
        if (isEditing) return; // DO NOT auto-set dates when editing an existing record
        const today = new Date();
        if (newExpense.type === 'daily') {
            setNewExpense(prev => ({ ...prev, expenseDate: today.toLocaleDateString('en-CA') }));
        } else if (newExpense.type === 'monthly') {
            setNewExpense(prev => ({ ...prev, expenseDate: today.toISOString().slice(0, 7) }));
        } else if (newExpense.type === 'annual') {
            setNewExpense(prev => ({ ...prev, expenseDate: today.getFullYear().toString() }));
        }
    }, [newExpense.type, isEditing]);

    // Auto-update description when date or type changes
    useEffect(() => {
        if (!newExpense.description || !newExpense.expenseDate) return;

        setNewExpense(prev => {
            let baseDesc = prev.description;

            // Regex to match existing auto-suffixes
            const dailyRegex = / - \d{4}-\d{2}-\d{2}$/;
            const monthlyRegex = / - \d{4} - [A-Za-z]+$/;
            const annualRegex = / - \d{4}$/;

            // If it already matches a pattern, we strip it to get the base
            if (dailyRegex.test(baseDesc) || monthlyRegex.test(baseDesc) || annualRegex.test(baseDesc)) {
                baseDesc = baseDesc.replace(dailyRegex, '').replace(monthlyRegex, '').replace(annualRegex, '');
            } else {
                // If it doesn't match a pattern, but we have a date, it might be the first time adding it
                // We'll trust the user's current string is the base if it's not empty
            }

            if (!baseDesc) return prev;

            const ds = new Date(prev.expenseDate);
            let suffix = '';

            if (prev.type === 'daily') {
                suffix = ` - ${prev.expenseDate}`;
            } else if (prev.type === 'monthly') {
                const monthName = ds.toLocaleString('default', { month: 'long' });
                const year = ds.getFullYear();
                suffix = ` - ${year} - ${monthName}`;
            } else if (prev.type === 'annual') {
                suffix = ` - ${prev.expenseDate}`; // Annual date is YYYY string
            }

            const updatedDesc = baseDesc + suffix;
            if (updatedDesc === prev.description) return prev;
            return { ...prev, description: updatedDesc };
        });
    }, [newExpense.expenseDate, newExpense.type]);

    const handleFileUpload = async () => {
        try {
            if (!window.api) return;
            const filePath = await window.api.selectFile();
            if (filePath) {
                const result = await window.api.saveAttachment(filePath);
                if (result.success) {
                    setNewExpense(prev => ({ ...prev, attachmentPath: result.fileName }));
                }
            }
        } catch (error) {
            console.error("File upload failed:", error);
        }
    };

    const categories = ['Rent', 'Utilities', 'Salaries', 'Marketing', 'Other'];

    useEffect(() => {
        loadExpenses();
    }, []);

    useEffect(() => {
        applyFilters();
    }, [allExpenses, filterType, selectedDate, selectedMonth, selectedYear, startDate, endDate, selectedCategory, selectedType, searchTerm, showUnpaidOnly]);

    const loadExpenses = async () => {
        try {
            if (window.api) {
                const data = await window.api.getExpenses();
                setAllExpenses(data || []);
            }
        } catch (error) {
            console.error("Error loading expenses:", error);
        } finally {
            setLoading(false);
        }
    };

    const applyFilters = () => {
        let results = [...allExpenses];

        // 0. Filter Unpaid Only
        if (showUnpaidOnly) {
            results = results.filter(exp => exp.paymentStatus === 'unpaid');
        }

        // 1. Text Search (Description)
        if (searchTerm) {
            results = results.filter(exp =>
                exp.description.toLowerCase().includes(searchTerm.toLowerCase())
            );
        }

        // 2. Date Filters
        if (filterType === 'date') {
            results = results.filter(exp => {
                const expDate = exp.expenseDate || exp.date || new Date(exp.timestamp).toLocaleDateString('en-CA');
                return expDate === selectedDate;
            });
        } else if (filterType === 'month') {
            results = results.filter(exp => {
                const expMonth = (exp.expenseDate || exp.date || new Date(exp.timestamp).toLocaleDateString('en-CA')).slice(0, 7);
                return expMonth === selectedMonth;
            });
        } else if (filterType === 'year') {
            results = results.filter(exp => {
                const expYear = (exp.expenseDate || exp.date || new Date(exp.timestamp).toLocaleDateString('en-CA')).slice(0, 4);
                return expYear === selectedYear;
            });
        } else if (filterType === 'range') {
            if (startDate && endDate) {
                const start = startDate;
                const end = endDate;
                results = results.filter(exp => {
                    const expDate = exp.expenseDate || exp.date || new Date(exp.timestamp).toLocaleDateString('en-CA');
                    return expDate >= start && expDate <= end;
                });
            }
        } else if (filterType === 'category') {
            results = results.filter(exp => exp.category === selectedCategory);
        } else if (filterType === 'type') {
            results = results.filter(exp => exp.type === selectedType);
        }

        setFilteredExpenses(results);
    };

    const handleAddExpense = async (e) => {
        e.preventDefault();
        try {
            if (window.api) {
                const expenseData = {
                    description: newExpense.description,
                    amount: parseFloat(newExpense.amount) || 0,
                    category: newExpense.category || 'Other',
                    expenseDate: newExpense.expenseDate,
                    paymentDate: newExpense.paymentDate || new Date().toLocaleDateString('en-CA'),
                    dueDate: newExpense.dueDate || null,
                    paymentMethod: newExpense.paymentMethod || 'cash',
                    paymentStatus: (newExpense.paymentStatus || 'unpaid').toLowerCase(),
                    vendor: newExpense.vendor || '',
                    attachmentPath: newExpense.attachmentPath || null,
                    type: newExpense.type || 'daily'
                };

                let success;
                if (isEditing) {
                    success = await window.api.updateExpense(editingId, expenseData);
                } else {
                    success = await window.api.addExpense(expenseData);
                }

                if (success) {
                    setIsModalOpen(false);
                    resetNewExpense();
                    loadExpenses();
                }
            }
        } catch (error) {
            console.error("Error saving expense:", error);
        }
    };

    const handleEditClick = (expense) => {
        // Normalize Dates for HTML5 inputs
        let eDate = expense.expenseDate || expense.date || '';
        let pDate = expense.paymentDate || '';
        let dDate = expense.dueDate || '';

        // If date is in ISO or full format, slice it
        if (eDate.includes('T')) eDate = eDate.split('T')[0];
        if (pDate.includes('T')) pDate = pDate.split('T')[0];
        if (dDate.includes('T')) dDate = dDate.split('T')[0];

        // Specific trimming for scope types
        if (expense.type === 'monthly' && eDate.length > 7) {
            eDate = eDate.slice(0, 7); // YYYY-MM
        } else if (expense.type === 'annual' && eDate.length > 4) {
            eDate = eDate.slice(0, 4); // YYYY
        } else if (expense.type === 'daily' && eDate.length > 10) {
            eDate = eDate.slice(0, 10); // YYYY-MM-DD
        }

        // Ensure we have strings for all fields
        setNewExpense({
            description: expense.description || '',
            amount: (expense.amount || 0).toString(),
            category: expense.category || 'Other',
            expenseDate: eDate || new Date().toLocaleDateString('en-CA'),
            paymentDate: pDate || new Date().toLocaleDateString('en-CA'),
            dueDate: dDate,
            paymentStatus: (expense.paymentStatus || 'unpaid').toLowerCase(),
            paymentMethod: expense.paymentMethod || 'cash',
            vendor: expense.vendor || '',
            attachmentPath: expense.attachmentPath || null,
            type: expense.type || 'daily'
        });
        setIsEditing(true);
        setEditingId(expense.id);
        setIsModalOpen(true);
    };

    const handleOpenAttachment = (fileName) => {
        if (window.api && fileName) {
            window.api.openAttachment(fileName);
        }
    };

    const handleDeleteExpense = async (id) => {
        if (window.confirm(t('confirmDeleteExpense'))) {
            try {
                if (window.api) {
                    await window.api.deleteExpense(id);
                    loadExpenses();
                }
            } catch (error) {
                console.error("Error deleting expense:", error);
            }
        }
    };

    const totalAmount = filteredExpenses.reduce((sum, exp) => sum + exp.amount, 0);

    const categoryTotals = useMemo(() => {
        const totals = {
            Rent: 0,
            Utilities: 0,
            Salaries: 0,
            Marketing: 0,
            Other: 0
        };
        filteredExpenses.forEach(exp => {
            const cat = exp.category || 'Other';
            if (totals[cat] !== undefined) {
                totals[cat] += exp.amount;
            } else {
                totals['Other'] += exp.amount;
            }
        });
        return totals;
    }, [filteredExpenses]);

    return (
        <div className="p-6 space-y-6 h-full flex flex-col overflow-hidden">
            <div className="flex justify-between items-center">
                <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    <Briefcase className="text-blue-600" />
                    {t('expenses')}
                </h1>
                <button
                    onClick={() => {
                        resetNewExpense();
                        setIsModalOpen(true);
                    }}
                    className="flex items-center gap-2 px-6 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all active:scale-95"
                >
                    <Plus size={20} />
                    {t('addExpense')}
                </button>
            </div>

            {/* Expense Summary Cards */}
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-4 shrink-0">
                <ExpenseStatCard
                    title={t('totalExpenses')}
                    value={totalAmount}
                    icon={<TrendingDown size={24} />}
                    color="bg-red-50 text-red-600"
                />
                <ExpenseStatCard
                    title={t('rent')}
                    value={categoryTotals.Rent}
                    icon={<Home size={24} />}
                    color="bg-blue-50 text-blue-600"
                />
                <ExpenseStatCard
                    title={t('utilities')}
                    value={categoryTotals.Utilities}
                    icon={<Zap size={24} />}
                    color="bg-amber-50 text-amber-600"
                />
                <ExpenseStatCard
                    title={t('salaries')}
                    value={categoryTotals.Salaries}
                    icon={<Users size={24} />}
                    color="bg-green-50 text-green-600"
                />
                <ExpenseStatCard
                    title={t('marketing')}
                    value={categoryTotals.Marketing}
                    icon={<Megaphone size={24} />}
                    color="bg-purple-50 text-purple-600"
                />
                <ExpenseStatCard
                    title={t('other')}
                    value={categoryTotals.Other}
                    icon={<Tag size={24} />}
                    color="bg-gray-50 text-gray-600"
                />
            </div>

            {/* Filter Bar */}
            <div className="bg-white p-4 rounded-2xl shadow-sm border border-gray-100 flex flex-wrap items-center gap-4">
                <div className="flex-1 min-w-[300px] relative">
                    <Search className="absolute left-4 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                    <input
                        type="text"
                        placeholder={t('searchExpenses')}
                        value={searchTerm}
                        onChange={(e) => setSearchTerm(e.target.value)}
                        className="w-full pl-12 pr-4 py-3 bg-gray-50 border-2 border-transparent focus:border-blue-500 focus:bg-white rounded-xl outline-none transition-all font-bold"
                    />
                </div>

                <div className="flex items-center gap-3 bg-gray-50 p-1 rounded-xl border-2 border-transparent">
                    <Filter size={18} className="ml-2 text-gray-400" />
                    <select
                        value={filterType}
                        onChange={(e) => setFilterType(e.target.value)}
                        className="bg-transparent border-none outline-none py-2 pr-4 font-bold text-gray-700 cursor-pointer"
                    >
                        <option value="all">{t('allExpenses')}</option>
                        <option value="date">{t('byDate')}</option>
                        <option value="month">{t('byMonth')}</option>
                        <option value="year">{t('byYear')}</option>
                        <option value="range">{t('byRange')}</option>
                        <option value="category">{t('byCategory')}</option>
                        <option value="type">{t('byType')}</option>
                    </select>
                </div>

                <button
                    type="button"
                    onClick={() => setShowUnpaidOnly(!showUnpaidOnly)}
                    className={`px-4 py-2.5 rounded-xl font-bold text-xs transition-all flex items-center gap-2 border-2 ${
                        showUnpaidOnly 
                            ? 'bg-red-50 text-red-600 border-red-200 hover:bg-red-100 shadow-sm' 
                            : 'bg-gray-50 text-gray-500 border-transparent hover:bg-gray-100'
                    }`}
                >
                    <AlertCircle size={16} />
                    Unpaid Only ({allExpenses.filter(e => e.paymentStatus === 'unpaid').length})
                </button>

                {filterType === 'category' && (
                    <select
                        value={selectedCategory}
                        onChange={(e) => setSelectedCategory(e.target.value)}
                        className="px-4 py-2.5 bg-gray-50 border-2 border-transparent focus:border-blue-500 rounded-xl outline-none font-bold text-gray-700"
                    >
                        {categories.map(cat => (
                            <option key={cat} value={cat}>{t(cat.toLowerCase()) || cat}</option>
                        ))}
                    </select>
                )}

                {filterType === 'type' && (
                    <select
                        value={selectedType}
                        onChange={(e) => setSelectedType(e.target.value)}
                        className="px-4 py-2.5 bg-gray-50 border-2 border-transparent focus:border-blue-500 rounded-xl outline-none font-bold text-gray-700"
                    >
                        <option value="daily">Daily</option>
                        <option value="monthly">Monthly</option>
                        <option value="annual">Annual</option>
                    </select>
                )}

                {filterType === 'date' && (
                    <input
                        type="date"
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="px-4 py-2.5 bg-gray-50 border-2 border-transparent focus:border-blue-500 rounded-xl outline-none font-bold text-gray-700"
                    />
                )}

                {filterType === 'month' && (
                    <input
                        type="month"
                        value={selectedMonth}
                        onChange={(e) => setSelectedMonth(e.target.value)}
                        className="px-4 py-2.5 bg-gray-50 border-2 border-transparent focus:border-blue-500 rounded-xl outline-none font-bold text-gray-700"
                    />
                )}

                {filterType === 'year' && (
                    <select
                        value={selectedYear}
                        onChange={(e) => setSelectedYear(e.target.value)}
                        className="px-4 py-2.5 bg-gray-50 border-2 border-transparent focus:border-blue-500 rounded-xl outline-none font-bold text-gray-700"
                    >
                        {[...Array(5)].map((_, i) => {
                            const y = new Date().getFullYear() - i;
                            return <option key={y} value={y.toString()}>{y}</option>;
                        })}
                    </select>
                )}

                {filterType === 'range' && (
                    <div className="flex items-center gap-2">
                        <input
                            type="date"
                            value={startDate}
                            onChange={(e) => setStartDate(e.target.value)}
                            className="px-4 py-2.5 bg-gray-50 border-2 border-transparent focus:border-blue-500 rounded-xl outline-none font-bold text-gray-700"
                            placeholder={t('startDate')}
                        />
                        <span className="text-gray-400 font-bold">→</span>
                        <input
                            type="date"
                            value={endDate}
                            onChange={(e) => setEndDate(e.target.value)}
                            className="px-4 py-2.5 bg-gray-50 border-2 border-transparent focus:border-blue-500 rounded-xl outline-none font-bold text-gray-700"
                            placeholder={t('endDate')}
                        />
                    </div>
                )}
            </div>

            {/* Expense List Table */}
            <div className="bg-white rounded-2xl shadow-sm border border-gray-100 flex-1 overflow-hidden flex flex-col">
                <div className="overflow-auto flex-1">
                    <table className="w-full text-left border-collapse">
                        <thead className="bg-gray-50 border-b border-gray-100 sticky top-0 z-10">
                            <tr>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">{t('date')}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">{t('expenseCategory')}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">{t('expenseDescription')}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">{t('paymentMethod')}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider">{t('paymentStatus')}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-right">{t('expenseAmount')}</th>
                                <th className="p-4 text-xs font-bold text-gray-500 uppercase tracking-wider text-center">{t('actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {loading ? (
                                <tr><td colSpan="8" className="p-10 text-center text-gray-400">{t('loading')}</td></tr>
                            ) : filteredExpenses.length > 0 ? (
                                filteredExpenses.map(expense => (
                                    <tr key={expense.id} className="hover:bg-gray-50 transition-colors group">
                                        <td className="p-4 text-sm text-gray-600">
                                            <div className="flex flex-col">
                                                <div className="flex items-center gap-2 font-bold text-gray-800">
                                                    <Calendar size={14} className="text-gray-400" />
                                                    {expense.expenseDate || expense.date || new Date(expense.timestamp).toLocaleDateString()}
                                                </div>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex flex-col gap-1">
                                                <span className="px-3 py-1 bg-gray-100 text-gray-600 text-[10px] font-black rounded-full uppercase tracking-widest inline-block w-fit">
                                                    {t(expense.category.toLowerCase()) || expense.category}
                                                </span>
                                                <span className={`px-2 py-0.5 text-[9px] font-black rounded-md uppercase tracking-tighter w-fit ${expense.type === 'monthly' ? 'bg-purple-100 text-purple-600' :
                                                    expense.type === 'annual' ? 'bg-orange-100 text-orange-600' :
                                                        'bg-blue-100 text-blue-600'
                                                    }`}>
                                                    {expense.type || 'daily'}
                                                </span>
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex flex-col">
                                                <span className="font-bold text-gray-800">{expense.description}</span>
                                                {expense.vendor && (
                                                    <span className="text-[10px] text-gray-500 font-medium">
                                                        {t('vendor')}: <span className="text-blue-600">{expense.vendor}</span>
                                                    </span>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex items-center gap-2 text-sm text-gray-600 font-medium capitalize">
                                                {t(expense.paymentMethod || 'cash')}
                                            </div>
                                        </td>
                                        <td className="p-4">
                                            <div className="flex flex-col items-center gap-1">
                                                <span className={`px-3 py-1 text-[10px] font-black rounded-full uppercase tracking-widest ${expense.paymentStatus === 'unpaid' ? 'bg-red-100 text-red-600' : 'bg-green-100 text-green-600'}`}>
                                                    {t(expense.paymentStatus || 'paid')}
                                                </span>
                                                {expense.paymentStatus === 'unpaid' && expense.dueDate && (
                                                    <div className="px-2 py-0.5 bg-red-600 text-white text-[9px] font-black rounded-md uppercase animate-pulse flex items-center gap-1">
                                                        <AlertCircle size={10} /> {t('due')} {expense.dueDate}
                                                    </div>
                                                )}
                                            </div>
                                        </td>
                                        <td className="p-4 text-right font-black text-red-600">{formatCurrency(expense.amount)}</td>
                                        <td className="p-4 text-center">
                                            <div className="flex items-center justify-center gap-1">
                                                {expense.attachmentPath && (
                                                    <button
                                                        onClick={() => handleOpenAttachment(expense.attachmentPath)}
                                                        className="p-2 text-blue-500 hover:bg-blue-50 rounded-lg transition-all"
                                                        title={t('viewInvoice')}
                                                    >
                                                        <FileText size={18} />
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => handleEditClick(expense)}
                                                    className="p-2 text-gray-400 hover:text-blue-600 hover:bg-blue-50 rounded-lg transition-all"
                                                >
                                                    <Pencil size={18} />
                                                </button>
                                                <button
                                                    onClick={() => handleDeleteExpense(expense.id)}
                                                    className="p-2 text-gray-400 hover:text-red-600 hover:bg-red-50 rounded-lg transition-all"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </td>
                                    </tr>
                                ))
                            ) : (
                                <tr><td colSpan="6" className="p-10 text-center text-gray-400">No expenses recorded yet.</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Add Expense Modal */}
            {isModalOpen && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[1000] p-4 animate-in fade-in duration-200">
                    <div className="bg-white rounded-xl shadow-lg w-full max-w-2xl p-6 animate-in zoom-in duration-200 overflow-y-auto max-h-[90vh]">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold text-gray-800">
                                {isEditing ? t('editExpense') : t('addExpense')}
                            </h3>
                            <button
                                onClick={() => setIsModalOpen(false)}
                                className="text-gray-400 hover:text-gray-600"
                            >
                                <X size={24} />
                            </button>
                        </div>
                        <form onSubmit={handleAddExpense} className="space-y-6">
                            {/* Row 1: Type & Expense Date */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">{t('byType')}</label>
                                    <div className="grid grid-cols-3 gap-2">
                                        {['daily', 'monthly', 'annual'].map(type => (
                                            <button
                                                key={type}
                                                type="button"
                                                onClick={() => setNewExpense({ ...newExpense, type })}
                                                className={`py-2 rounded-lg text-[10px] font-bold uppercase transition-all ${newExpense.type === type
                                                    ? 'bg-blue-600 text-white shadow-sm'
                                                    : 'bg-gray-100 text-gray-500 hover:bg-gray-200'
                                                    }`}
                                            >
                                                {type}
                                            </button>
                                        ))}
                                    </div>
                                    <div className="mt-2">
                                        <input
                                            required
                                            type={newExpense.type === 'daily' ? 'date' : newExpense.type === 'monthly' ? 'month' : 'number'}
                                            min={newExpense.type === 'annual' ? '2000' : undefined}
                                            max={newExpense.type === 'annual' ? '2100' : undefined}
                                            placeholder={newExpense.type === 'annual' ? 'YYYY' : undefined}
                                            value={newExpense.expenseDate}
                                            onChange={e => setNewExpense({ ...newExpense, expenseDate: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-medium text-sm"
                                        />
                                    </div>
                                </div>
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">{t('vendor')}</label>
                                    <div className="relative">
                                        <select
                                            value={vendors.some(v => v.toLowerCase() === (newExpense.vendor || '').toLowerCase())
                                                ? vendors.find(v => v.toLowerCase() === (newExpense.vendor || '').toLowerCase())
                                                : 'custom'}
                                            onChange={e => {
                                                const val = e.target.value;
                                                setNewExpense({ ...newExpense, vendor: val === 'custom' ? (newExpense.vendor || '') : val });
                                            }}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm appearance-none pr-10"
                                        >
                                            <option value="">Select Vendor</option>
                                            {vendors.map(v => <option key={v} value={v}>{v}</option>)}
                                            <option value="custom">Other (Specify below)</option>
                                        </select>
                                        <ChevronDown className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 pointer-events-none" size={16} />
                                    </div>
                                    {(newExpense.vendor === '' || !vendors.some(v => v.toLowerCase() === (newExpense.vendor || '').toLowerCase())) && (
                                        <input
                                            type="text"
                                            placeholder="Enter vendor name..."
                                            value={newExpense.vendor}
                                            onChange={e => setNewExpense({ ...newExpense, vendor: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm mt-2"
                                        />
                                    )}
                                </div>
                            </div>

                            {/* Row 2: Description & Category */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">{t('expenseDescription')}</label>
                                    <input
                                        required
                                        type="text"
                                        placeholder="Rent, Electricity, etc."
                                        value={newExpense.description}
                                        onChange={e => setNewExpense({ ...newExpense, description: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">{t('expenseCategory')}</label>
                                    <select
                                        value={newExpense.category}
                                        onChange={e => setNewExpense({ ...newExpense, category: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                                    >
                                        {categories.map(cat => <option key={cat} value={cat}>{cat}</option>)}
                                    </select>
                                </div>
                            </div>

                            {/* Row 3: Amount, Method, Status */}
                            <div className="grid grid-cols-3 gap-4">
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">{t('expenseAmount')} (LKR)</label>
                                    <input
                                        required
                                        type="number"
                                        step="0.01"
                                        placeholder="0.00"
                                        value={newExpense.amount}
                                        onChange={e => setNewExpense({ ...newExpense, amount: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none font-semibold text-red-600 text-sm"
                                    />
                                </div>
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">{t('paymentMethod')}</label>
                                    <select
                                        value={newExpense.paymentMethod}
                                        onChange={e => setNewExpense({ ...newExpense, paymentMethod: e.target.value })}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                                    >
                                        {paymentMethods.map(m => <option key={m} value={m}>{t(m)}</option>)}
                                    </select>
                                </div>
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">{t('paymentStatus')}</label>
                                    <div className="flex bg-gray-100 rounded-lg p-1">
                                        <button
                                            type="button"
                                            onClick={() => setNewExpense({ ...newExpense, paymentStatus: 'paid' })}
                                            className={`flex-1 py-1 text-xs font-bold rounded-md transition-all ${newExpense.paymentStatus === 'paid' ? 'bg-green-600 text-white shadow-sm' : 'text-gray-500'}`}
                                        >
                                            {t('paid')}
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setNewExpense({ ...newExpense, paymentStatus: 'unpaid' })}
                                            className={`flex-1 py-1 text-xs font-bold rounded-md transition-all ${newExpense.paymentStatus === 'unpaid' ? 'bg-red-600 text-white shadow-sm' : 'text-gray-500'}`}
                                        >
                                            {t('unpaid')}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Row 4: Payment Date & Due Date & Attachment */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-4">
                                    <div className="space-y-2">
                                        <label className="block text-sm font-medium text-gray-700">{t('paymentDate')}</label>
                                        <input
                                            type="date"
                                            value={newExpense.paymentDate}
                                            onChange={e => setNewExpense({ ...newExpense, paymentDate: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-sm"
                                        />
                                    </div>
                                    {newExpense.paymentStatus === 'unpaid' && (
                                        <div className="space-y-2 animate-in slide-in-from-top-2">
                                            <label className="block text-sm font-medium text-red-600 flex items-center gap-1">
                                                <Clock size={14} /> {t('dueDate')}
                                            </label>
                                            <input
                                                type="date"
                                                value={newExpense.dueDate}
                                                onChange={e => setNewExpense({ ...newExpense, dueDate: e.target.value })}
                                                className="w-full px-4 py-2 border-red-200 border bg-red-50 text-red-700 rounded-lg focus:ring-2 focus:ring-red-500 outline-none text-sm"
                                            />
                                        </div>
                                    )}
                                </div>
                                <div className="space-y-2">
                                    <label className="block text-sm font-medium text-gray-700">{t('attachment')}</label>
                                    <div
                                        onClick={handleFileUpload}
                                        className={`border-2 border-dashed rounded-lg p-6 flex flex-col items-center justify-center cursor-pointer transition-all ${newExpense.attachmentPath ? 'border-green-400 bg-green-50' : 'border-gray-300 bg-gray-50 hover:border-blue-400 hover:bg-blue-50'}`}
                                    >
                                        {newExpense.attachmentPath ? (
                                            <>
                                                <CheckCircle2 className="text-green-500 mb-2" size={24} />
                                                <span className="text-xs font-medium text-green-700">{newExpense.attachmentPath}</span>
                                            </>
                                        ) : (
                                            <>
                                                <Upload className="text-gray-400 mb-2" size={24} />
                                                <span className="text-xs font-medium text-gray-500">{t('uploadInvoice')}</span>
                                                <span className="text-[10px] text-gray-400 mt-1">(Image or PDF)</span>
                                            </>
                                        )}
                                    </div>
                                </div>
                            </div>

                            <div className="flex justify-end gap-3 mt-6 pt-6 border-t">
                                <button
                                    type="button"
                                    onClick={() => setIsModalOpen(false)}
                                    className="px-6 py-2 text-gray-700 hover:bg-gray-100 rounded-lg text-sm font-medium"
                                >
                                    {t('cancel')}
                                </button>
                                <button
                                    type="submit"
                                    className="px-8 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-2 text-sm font-semibold shadow-md active:scale-95 transition-all"
                                >
                                    <Save size={18} />
                                    {isEditing ? t('update') : t('addExpense')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Expenses;
