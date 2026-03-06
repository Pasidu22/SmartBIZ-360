import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import {
    Calendar, Filter, Download, TrendingUp, TrendingDown,
    BarChart2, FileText, FileSpreadsheet, AlertTriangle, Package
} from 'lucide-react';
import LkrIcon from '../components/LkrIcon';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCurrency, formatCompactCurrency, getDynamicFontSize } from '../utils/formatters';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';

const PnL = () => {
    const { t } = useLanguage();
    const [allSales, setAllSales] = useState([]);
    const [allExpenses, setAllExpenses] = useState([]);
    const [filteredSales, setFilteredSales] = useState([]);
    const [filteredExpenses, setFilteredExpenses] = useState([]);
    const [filterType, setFilterType] = useState('month'); // Default to current month

    // Filter Inputs
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
    const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    useEffect(() => {
        loadData();
    }, []);

    useEffect(() => {
        applyFilters();
    }, [allSales, filterType, selectedDate, selectedMonth, selectedYear, startDate, endDate]);

    const loadData = async () => {
        try {
            const [salesData, expensesData] = await Promise.all([
                window.api.getSales(),
                window.api.getExpenses()
            ]);

            // Sort sales by date ascending for charts
            const sortedSales = (salesData || []).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
            setAllSales(sortedSales);
            setAllExpenses(expensesData || []);
        } catch (error) {
            console.error("Error loading data:", error);
        } finally {
            setLoading(false);
        }
    };

    const applyFilters = () => {
        let result = allSales.filter(sale => !sale.status || sale.status === 'completed');

        if (filterType === 'date') {
            result = result.filter(sale => {
                const d = new Date(sale.timestamp);
                const ds = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
                return ds === selectedDate;
            });
        } else if (filterType === 'month') {
            result = result.filter(sale => {
                return new Date(sale.timestamp).toISOString().slice(0, 7) === selectedMonth;
            });
        } else if (filterType === 'year') {
            result = result.filter(sale => {
                return new Date(sale.timestamp).getFullYear().toString() === selectedYear;
            });
        } else if (filterType === 'range') {
            if (startDate && endDate) {
                const start = new Date(startDate);
                const end = new Date(endDate);
                end.setHours(23, 59, 59, 999);
                result = result.filter(sale => {
                    const saleDate = new Date(sale.timestamp);
                    return saleDate >= start && saleDate <= end;
                });
            }
        }
        // Filter by Date/Month/etc
        let expenseResult = allExpenses;
        if (filterType === 'date') {
            expenseResult = expenseResult.filter(exp => {
                const ds = exp.expenseDate || exp.date;
                return ds === selectedDate && (!exp.type || exp.type === 'daily');
            });
        } else if (filterType === 'month') {
            expenseResult = expenseResult.filter(exp => {
                const month = (exp.expenseDate || exp.date || '').slice(0, 7);
                return month === selectedMonth && (!exp.type || exp.type === 'daily' || exp.type === 'monthly');
            });
        } else if (filterType === 'year') {
            expenseResult = expenseResult.filter(exp => {
                const year = (exp.expenseDate || exp.date || '').slice(0, 4);
                return year === selectedYear; // All types (daily, monthly, annual) included in year
            });
        } else if (filterType === 'range' && startDate && endDate) {
            const start = new Date(startDate);
            const end = new Date(endDate);
            end.setHours(23, 59, 59, 999);
            expenseResult = expenseResult.filter(exp => {
                const expDate = new Date(exp.expenseDate || exp.date || exp.timestamp);
                return expDate >= start && expDate <= end;
            });
        }

        setFilteredSales(result);
        setFilteredExpenses(expenseResult);
    };

    const metrics = useMemo(() => {
        let grossRevenue = 0;
        let totalCost = 0;
        let totalDiscount = 0;
        let totalTax = 0;
        let totalDeliveryFee = 0;

        // Group expenses by category
        const expenseCategories = {};
        let totalExpense = 0;
        filteredExpenses.forEach(exp => {
            const cat = exp.category || 'Other';
            expenseCategories[cat] = (expenseCategories[cat] || 0) + (exp.amount || 0);
            totalExpense += (exp.amount || 0);
        });

        filteredSales.forEach(sale => {
            grossRevenue += sale.total;
            totalTax += (parseFloat(sale.taxAmount) || 0);
            totalDeliveryFee += (parseFloat(sale.deliveryFee) || 0);
            totalDiscount += (parseFloat(sale.discount) || 0);

            sale.items.forEach(item => {
                const cost = item.cost || 0;
                totalCost += cost * item.quantity;
            });
        });

        // Professional Income Statement Logic
        // Net Revenue = Gross Sales - Discounts (Note: sale.total is usually Net of Item discounts but before Bill discount in this app's logic)
        // Adjusting based on DB structure: sale.total is the final amount paid.
        const netSales = grossRevenue; // This is actually the "Collected Revenue"
        const grossProfit = netSales - totalCost;
        const operatingIncome = grossProfit - totalExpense;
        const netProfit = operatingIncome - totalTax - totalDeliveryFee;
        const margin = netSales > 0 ? (netProfit / netSales) * 100 : 0;

        return {
            grossRevenue,
            totalCost,
            totalDiscount,
            totalTax,
            totalDeliveryFee,
            netProfit,
            margin,
            netSales,
            grossProfit,
            totalExpense,
            expenseCategories,
            operatingIncome
        };
    }, [filteredSales, filteredExpenses]);

    const chartData = useMemo(() => {
        const dataMap = {};

        filteredSales.forEach(sale => {
            let key = '';
            const date = new Date(sale.timestamp);

            if (filterType === 'date') {
                key = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            } else if (filterType === 'month') {
                key = date.getDate().toString();
            } else if (filterType === 'year') {
                key = date.toLocaleString('default', { month: 'short' });
            } else {
                key = date.toLocaleDateString();
            }

            if (!dataMap[key]) {
                dataMap[key] = { name: key, Revenue: 0, Cost: 0, Profit: 0 };
            }

            let saleCost = 0;
            sale.items.forEach(i => saleCost += (i.cost || 0) * i.quantity);
            const saleTax = (parseFloat(sale.taxAmount) || 0); // Define saleTax here
            dataMap[key].Revenue += sale.total;
            dataMap[key].Cost += saleCost;
            // Sales profit before expenses
            dataMap[key].Profit += (sale.total - saleTax - (parseFloat(sale.deliveryFee) || 0) - saleCost);
        });

        // Add expenses to chart data
        filteredExpenses.forEach(exp => {
            let key = '';
            const date = new Date(exp.timestamp);
            if (filterType === 'date') key = date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
            else if (filterType === 'month') key = date.getDate().toString();
            else if (filterType === 'year') key = date.toLocaleString('default', { month: 'short' });
            else key = date.toLocaleDateString();

            if (!dataMap[key]) {
                dataMap[key] = { name: key, Revenue: 0, Cost: 0, Profit: 0 };
            }
            dataMap[key].Profit -= exp.amount;
        });

        // Sort dataMap keys chronologically if needed (optional but good)
        return Object.values(dataMap);
    }, [filteredSales, filteredExpenses, filterType]);

    const getExportFilename = (extension) => {
        let suffix = '';
        if (filterType === 'date') suffix = `Daily_${selectedDate}`;
        else if (filterType === 'month') suffix = `Monthly_${selectedMonth}`;
        else if (filterType === 'year') suffix = `Yearly_${selectedYear}`;
        else if (filterType === 'range') suffix = `Range_${startDate}_to_${endDate}`;
        else suffix = `Report_${new Date().toISOString().split('T')[0]}`;

        return `PnL_${suffix}.${extension}`;
    };

    const exportToExcel = () => {
        // Create Summary Data
        const summaryData = [
            { [t('incomeStatement')]: '--- FINANCIAL SUMMARY ---' },
            { [t('incomeStatement')]: t('grossRevenue'), Value: metrics.grossRevenue },
            { [t('incomeStatement')]: t('totalDiscounts'), Value: -metrics.totalDiscount },
            { [t('incomeStatement')]: t('netSales'), Value: metrics.netSales },
            { [t('incomeStatement')]: t('cogs'), Value: -metrics.totalCost },
            { [t('incomeStatement')]: t('grossProfit'), Value: metrics.grossProfit },
            { [t('incomeStatement')]: '--- OPERATING EXPENSES ---' },
            ...Object.entries(metrics.expenseCategories).map(([cat, amt]) => ({ [t('incomeStatement')]: cat, Value: amt })),
            { [t('incomeStatement')]: t('totalOperatingExpenses'), Value: -metrics.totalExpense },
            { [t('incomeStatement')]: '--- TAX & LOGISTICS ---' },
            { [t('incomeStatement')]: t('vat'), Value: metrics.totalTax },
            { [t('incomeStatement')]: t('deliveryFee'), Value: metrics.totalDeliveryFee },
            { [t('incomeStatement')]: '------------------------' },
            { [t('incomeStatement')]: t('netProfit'), Value: metrics.netProfit },
            { [t('incomeStatement')]: t('netMargin'), Value: `${metrics.margin.toFixed(1)}%` },
            {}, // Spacer
            { [t('incomeStatement')]: '--- DETAILED TRANSACTIONS ---' }
        ];

        const saleData = filteredSales.map(sale => {
            let saleCost = 0;
            sale.items.forEach(i => saleCost += (i.cost || 0) * i.quantity);
            const saleTax = (parseFloat(sale.taxAmount) || 0);
            return {
                [t('date')]: new Date(sale.timestamp).toLocaleDateString(),
                [t('orderId')]: `#${new Date(sale.timestamp).getTime().toString().slice(-6)}`,
                [t('grossRevenue')]: sale.total,
                [t('deliveryFee')]: (parseFloat(sale.deliveryFee) || 0),
                [t('vat')]: saleTax,
                [t('cost')]: saleCost,
                [t('profit')]: (sale.total - (parseFloat(sale.deliveryFee) || 0) - saleTax) - saleCost,
                [t('items')]: sale.items.map(i => `${i.name} (x${i.quantity})`).join(', ')
            };
        });

        const fullData = [...summaryData, ...saleData];
        const ws = XLSX.utils.json_to_sheet(fullData);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "PnL Report");
        XLSX.writeFile(wb, getExportFilename('xlsx'));
    };

    const exportToPDF = () => {
        const doc = new jsPDF();

        // Helper for PDF labels to avoid Unicode errors in standard jsPDF fonts
        const safeT = (key, fallback) => {
            return t(key) === key ? fallback : (t(key).match(/[^\x00-\x7F]/) ? fallback : t(key));
        };

        doc.text("Profit & Loss Report", 14, 15);
        doc.setFontSize(10);
        doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 22);

        // Add Filter Info to PDF
        let filterText = "Filter: All";
        if (filterType === 'date') filterText = `Date: ${selectedDate}`;
        else if (filterType === 'month') filterText = `Month: ${selectedMonth}`;
        else if (filterType === 'year') filterText = `Year: ${selectedYear}`;
        else if (filterType === 'range') filterText = `Range: ${startDate} to ${endDate}`;
        doc.text(filterText, 14, 27);

        const tableColumn = [
            safeT('date', 'Date'),
            safeT('grossRevenue', 'Gross'),
            safeT('deliveryFee', 'Delivery'),
            safeT('vat', 'Tax'),
            safeT('cost', 'Cost'),
            safeT('profit', 'Profit'),
            'Margin'
        ];
        const tableRows = filteredSales.map(sale => {
            let saleCost = 0;
            sale.items.forEach(i => saleCost += (i.cost || 0) * i.quantity);
            const saleTax = (parseFloat(sale.taxAmount) || 0);
            const profit = (sale.total - (parseFloat(sale.deliveryFee) || 0) - saleTax) - saleCost;
            const netRev = sale.total - (parseFloat(sale.deliveryFee) || 0) - saleTax;
            const margin = netRev > 0 ? (profit / netRev) * 100 : 0;

            return [
                new Date(sale.timestamp).toLocaleDateString(),
                sale.total.toFixed(2),
                (parseFloat(sale.deliveryFee) || 0).toFixed(2),
                saleTax.toFixed(2),
                saleCost.toFixed(2),
                profit.toFixed(2),
                margin.toFixed(1) + '%'
            ];
        });

        // Add Summary Row
        tableRows.push([
            safeT('total', 'TOTAL'),
            metrics.grossRevenue.toFixed(2),
            metrics.totalDeliveryFee.toFixed(2),
            metrics.totalTax.toFixed(2),
            metrics.totalCost.toFixed(2),
            metrics.netProfit.toFixed(2),
            metrics.margin.toFixed(1) + '%'
        ]);

        autoTable(doc, {
            body: [
                [{ content: safeT('incomeStatement', 'Income Statement'), colSpan: 2, styles: { halign: 'center', fillColor: [59, 130, 246], textColor: 255, fontStyle: 'bold' } }],
                [safeT('grossRevenue', 'Gross Sales'), metrics.grossRevenue.toFixed(2)],
                [{ content: `${safeT('totalDiscounts', 'Discounts')}: (${metrics.totalDiscount.toFixed(2)})`, colSpan: 2, styles: { textColor: [220, 38, 38] } }],
                [{ content: safeT('netSales', 'Net Sales'), styles: { fontStyle: 'bold' } }, { content: metrics.netSales.toFixed(2), styles: { fontStyle: 'bold', textColor: [79, 70, 229] } }],
                [safeT('cogs', 'Cost of Goods (COGS)'), `(${metrics.totalCost.toFixed(2)})`],
                [{ content: safeT('grossProfit', 'Gross Profit'), styles: { fontStyle: 'bold' } }, { content: metrics.grossProfit.toFixed(2), styles: { fontStyle: 'bold', textColor: [37, 99, 235] } }],
                [{ content: safeT('operatingExpenses', 'Operating Expenses'), colSpan: 2, styles: { fillColor: [243, 244, 246], fontStyle: 'bold' } }],
                ...Object.entries(metrics.expenseCategories).map(([cat, amt]) => [cat, amt.toFixed(2)]),
                [{ content: safeT('totalOperatingExpenses', 'Total Expenses'), styles: { fontStyle: 'bold' } }, { content: `(${metrics.totalExpense.toFixed(2)})`, styles: { fontStyle: 'bold', textColor: [220, 38, 38] } }],
                [safeT('vat', 'VAT / Tax'), metrics.totalTax.toFixed(2)],
                [safeT('deliveryFees', 'Delivery Fees'), metrics.totalDeliveryFee.toFixed(2)],
                [{ content: safeT('netProfit', 'NET PROFIT'), styles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: 'bold', fontSize: 12 } }, { content: metrics.netProfit.toFixed(2), styles: { fillColor: [22, 163, 74], textColor: 255, fontStyle: 'bold', fontSize: 12 } }]
            ],
            startY: 35,
            theme: 'grid',
            styles: { fontSize: 9, cellPadding: 2 },
            columnStyles: { 1: { halign: 'right' } }
        });

        // Detailed Transactions Table
        doc.setFontSize(12);
        doc.text(safeT('recentTransactions', 'Detailed Transactions'), 14, doc.lastAutoTable.finalY + 15);

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: doc.lastAutoTable.finalY + 20,
            theme: 'striped',
            styles: { fontSize: 8 }
        });

        doc.save(getExportFilename('pdf'));
    };

    return (
        <div className="flex flex-col gap-6 h-full">
            {/* Header & Filters */}
            <div className="flex flex-col gap-4">
                <div className="flex justify-between items-center">
                    <h1 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                        <TrendingUp className="text-blue-600" />
                        {t('profitAndLoss')}
                    </h1>
                    <div className="flex gap-2">
                        <button onClick={exportToExcel} className="btn-secondary flex items-center gap-2 px-3 py-2 bg-white border rounded hover:bg-gray-50">
                            <FileSpreadsheet size={16} className="text-green-600" /> Excel
                        </button>
                        <button onClick={exportToPDF} className="btn-secondary flex items-center gap-2 px-3 py-2 bg-white border rounded hover:bg-gray-50">
                            <Download size={16} className="text-red-600" /> PDF
                        </button>
                    </div>
                </div>

                {/* Filters */}
                <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end">
                    <div className="min-w-[150px]">
                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase">{t('filterBy')}</label>
                        <div className="relative">
                            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <select
                                value={filterType}
                                onChange={(e) => setFilterType(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white"
                            >
                                <option value="date">{t('byDate')}</option>
                                <option value="month">{t('byMonth')}</option>
                                <option value="year">{t('byYear')}</option>
                                <option value="range">{t('byRange')}</option>
                            </select>
                        </div>
                    </div>
                    {/* Dynamic Date Inputs based on FilterType */}
                    {filterType === 'date' && (
                        <input type="date" value={selectedDate} onChange={(e) => setSelectedDate(e.target.value)} className="px-4 py-2 border rounded-lg" />
                    )}
                    {filterType === 'month' && (
                        <input type="month" value={selectedMonth} onChange={(e) => setSelectedMonth(e.target.value)} className="px-4 py-2 border rounded-lg" />
                    )}
                    {filterType === 'year' && (
                        <input type="number" value={selectedYear} onChange={(e) => setSelectedYear(e.target.value)} className="px-4 py-2 border rounded-lg w-24" />
                    )}
                    {filterType === 'range' && (
                        <>
                            <input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} className="px-4 py-2 border rounded-lg" />
                            <span className="text-gray-400">-</span>
                            <input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} className="px-4 py-2 border rounded-lg" />
                        </>
                    )}
                </div>
            </div>

            {/* Structured Income Statement */}
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 space-y-6">
                    <h3 className="text-xl font-black text-gray-800 border-b pb-4 flex items-center gap-2">
                        <FileText className="text-blue-600" />
                        {t('incomeStatement')}
                    </h3>

                    <div className="space-y-4">
                        {/* Revenue Section */}
                        <div className="space-y-2">
                            <p className="text-xs font-black text-gray-400 uppercase tracking-widest">{t('revenue')}</p>
                            <div className="flex justify-between items-center py-1">
                                <span className="text-gray-600 font-medium">{t('grossRevenue')}</span>
                                <span className="font-bold text-gray-800">{formatCurrency(metrics.grossRevenue)}</span>
                            </div>
                            <div className="flex justify-between items-center py-1 text-red-500">
                                <span className="font-medium">{t('totalDiscounts')}</span>
                                <span className="font-bold">({formatCurrency(metrics.totalDiscount)})</span>
                            </div>
                            <div className="flex justify-between items-center py-2 border-t border-gray-50 font-black text-indigo-600">
                                <span className="uppercase tracking-tighter text-sm">{t('netSales')}</span>
                                <span>{formatCurrency(metrics.netSales)}</span>
                            </div>
                        </div>

                        {/* Cost of Sales Section */}
                        <div className="space-y-2 pt-2">
                            <p className="text-xs font-black text-gray-400 uppercase tracking-widest">{t('cost')}</p>
                            <div className="flex justify-between items-center py-1 text-orange-600">
                                <span className="font-medium">{t('cogs')}</span>
                                <span className="font-bold">({formatCurrency(metrics.totalCost)})</span>
                            </div>
                            <div className="flex justify-between items-center py-2 border-t border-gray-50 font-black text-blue-600">
                                <span className="uppercase tracking-tighter text-sm">{t('grossProfit')}</span>
                                <span>{formatCurrency(metrics.grossProfit)}</span>
                            </div>
                        </div>

                        {/* Operating Expenses Section */}
                        <div className="space-y-2 pt-2">
                            <p className="text-xs font-black text-gray-400 uppercase tracking-widest">{t('operatingExpenses')}</p>
                            {Object.entries(metrics.expenseCategories).map(([cat, amount]) => (
                                <div key={cat} className="flex justify-between items-center py-1">
                                    <span className="text-gray-500 text-sm">{cat}</span>
                                    <span className="font-semibold text-gray-700">{formatCurrency(amount)}</span>
                                </div>
                            ))}
                            <div className="flex justify-between items-center py-2 border-t border-gray-50 font-black text-red-600">
                                <span className="uppercase tracking-tighter text-sm">{t('totalOperatingExpenses')}</span>
                                <span>({formatCurrency(metrics.totalExpense)})</span>
                            </div>
                        </div>

                        {/* Net Profit Section */}
                        <div className="space-y-2 pt-4 border-t-2 border-dashed border-gray-100">
                            <div className="flex justify-between items-center py-1 text-gray-500">
                                <span className="text-sm font-medium">{t('vat')}</span>
                                <span className="font-semibold">{formatCurrency(metrics.totalTax)}</span>
                            </div>
                            <div className="flex justify-between items-center py-1 text-gray-500">
                                <span className="text-sm font-medium">{t('deliveryFees')}</span>
                                <span className="font-semibold">{formatCurrency(metrics.totalDeliveryFee)}</span>
                            </div>
                            <div className={`flex justify-between items-center p-4 rounded-2xl mt-4 ${metrics.netProfit >= 0 ? 'bg-green-50 text-green-700' : 'bg-red-50 text-red-700'}`}>
                                <div>
                                    <p className="text-xs font-black uppercase tracking-widest opacity-70">{t('netProfit')}</p>
                                    <p className="text-2xl font-black">{formatCurrency(metrics.netProfit)}</p>
                                </div>
                                <div className="text-right">
                                    <p className="text-xs font-black uppercase tracking-widest opacity-70">{t('netMargin')}</p>
                                    <p className="text-xl font-black">{metrics.margin.toFixed(1)}%</p>
                                </div>
                            </div>
                        </div>
                    </div>
                </div>

                {/* Performance Chart Card */}
                <div className="bg-white p-8 rounded-2xl shadow-sm border border-gray-100 flex flex-col">
                    <h3 className="text-xl font-black text-gray-800 border-b pb-4 flex items-center gap-2 mb-6">
                        <BarChart2 className="text-purple-600" />
                        Performance Trend
                    </h3>
                    <div className="flex-1 min-h-[300px]">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={chartData} margin={{ top: 20, right: 30, left: 10, bottom: 5 }}>
                                <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#f3f4f6" />
                                <XAxis dataKey="name" stroke="#9ca3af" tick={{ fontSize: 10 }} />
                                <YAxis stroke="#9ca3af" tickFormatter={(val) => formatCompactCurrency(val)} tick={{ fontSize: 10 }} />
                                <Tooltip
                                    contentStyle={{ borderRadius: '1rem', border: 'none', boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
                                    formatter={(value) => [formatCurrency(value)]}
                                />
                                <Legend wrapperStyle={{ paddingTop: '20px', fontSize: '12px', fontWeight: 'bold' }} />
                                <Line type="monotone" dataKey="Revenue" stroke="#3b82f6" strokeWidth={4} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                                <Line type="monotone" dataKey="Profit" stroke="#10b981" strokeWidth={4} dot={{ r: 4 }} activeDot={{ r: 6 }} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </div>

            {/* Detailed Table */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 flex-1 overflow-hidden flex flex-col">
                <div className="overflow-auto flex-1">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 border-b border-gray-100 sticky top-0">
                            <tr>
                                <th className="p-4 text-gray-600">{t('date')}</th>
                                <th className="p-4 text-gray-600">{t('orderId')}</th>
                                <th className="p-4 text-right text-gray-600">{t('grossRevenue')}</th>
                                <th className="p-4 text-right text-gray-600">{t('deliveryFee')}</th>
                                <th className="p-4 text-right text-gray-600">{t('vat')}</th>
                                <th className="p-4 text-right text-gray-600">{t('cost')}</th>
                                <th className="p-4 text-right text-gray-600">{t('profit')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {filteredSales.map(sale => {
                                let saleCost = 0;
                                sale.items.forEach(i => saleCost += (i.cost || 0) * i.quantity);
                                const saleTax = (parseFloat(sale.taxAmount) || 0);
                                const profit = (sale.total - saleTax) - saleCost;
                                return (
                                    <tr key={sale.id} className="hover:bg-gray-50 border-b border-gray-50 last:border-0">
                                        <td className="p-4 text-gray-600">{new Date(sale.timestamp).toLocaleDateString()}</td>
                                        <td className="p-4 font-mono text-sm text-gray-500">#{new Date(sale.timestamp).getTime().toString().slice(-6)}</td>
                                        <td className="p-4 text-right font-medium text-blue-600">{formatCurrency(sale.total)}</td>
                                        <td className="p-4 text-right text-orange-600">{formatCurrency(sale.deliveryFee || 0)}</td>
                                        <td className="p-4 text-right text-red-500">{formatCurrency(saleTax)}</td>
                                        <td className="p-4 text-right text-gray-600">{formatCurrency(saleCost)}</td>
                                        <td className={`p-4 text-right font-bold ${profit - (sale.deliveryFee || 0) >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                            {formatCurrency(profit - (sale.deliveryFee || 0))}
                                        </td>
                                    </tr>
                                );
                            })}
                        </tbody>
                    </table>
                </div>
            </div>
        </div>
    );
};

export default PnL;
