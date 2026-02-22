import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import {
    Calendar, Filter, Download, TrendingUp, TrendingDown,
    BarChart2, FileText, FileSpreadsheet, AlertTriangle
} from 'lucide-react';
import LkrIcon from '../components/LkrIcon';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { formatCurrency, getDynamicFontSize } from '../utils/formatters';
import {
    LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer
} from 'recharts';

const PnL = () => {
    const { t } = useLanguage();
    const [allSales, setAllSales] = useState([]);
    const [filteredSales, setFilteredSales] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filterType, setFilterType] = useState('month'); // Default to current month

    // Filter Inputs
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
    const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7));
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');

    useEffect(() => {
        loadSales();
    }, []);

    useEffect(() => {
        applyFilters();
    }, [allSales, filterType, selectedDate, selectedMonth, selectedYear, startDate, endDate]);

    const loadSales = async () => {
        try {
            const data = await window.api.getSales();
            // Sort by date ascending for charts
            const sorted = (data || []).sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
            setAllSales(sorted);
        } catch (error) {
            console.error("Error loading sales:", error);
        } finally {
            setLoading(false);
        }
    };

    const applyFilters = () => {
        let result = allSales.filter(sale => !sale.status || sale.status === 'completed');

        if (filterType === 'date') {
            result = result.filter(sale => {
                return new Date(sale.timestamp).toISOString().split('T')[0] === selectedDate;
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

        setFilteredSales(result);
    };

    // Calculations
    const metrics = useMemo(() => {
        let totalRevenue = 0;
        let totalCost = 0;
        let totalDiscount = 0;
        let totalTax = 0;

        filteredSales.forEach(sale => {
            totalRevenue += sale.total;
            totalTax += (parseFloat(sale.taxAmount) || 0);

            sale.items.forEach(item => {
                const cost = item.cost || 0;
                totalCost += cost * item.quantity;
                totalDiscount += (item.discount || 0) * item.quantity;
            });
        });

        // Net Profit = (Total Revenue - Total Tax) - Total Cost
        // Because Tax is not our income
        const netProfit = (totalRevenue - totalTax) - totalCost;
        const netRevenue = totalRevenue - totalTax;
        const margin = netRevenue > 0 ? (netProfit / netRevenue) * 100 : 0;

        return { totalRevenue, totalCost, totalDiscount, totalTax, netProfit, margin, netRevenue };
    }, [filteredSales]);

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
            const saleTax = (parseFloat(sale.taxAmount) || 0);

            dataMap[key].Revenue += sale.total;
            dataMap[key].Cost += saleCost;
            dataMap[key].Profit += (sale.total - saleTax - saleCost);
        });

        return Object.values(dataMap);
    }, [filteredSales, filterType]);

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
        const ws = XLSX.utils.json_to_sheet(filteredSales.map(sale => {
            let saleCost = 0;
            sale.items.forEach(i => saleCost += (i.cost || 0) * i.quantity);
            const saleTax = (parseFloat(sale.taxAmount) || 0);
            return {
                Date: new Date(sale.timestamp).toLocaleDateString(),
                Time: new Date(sale.timestamp).toLocaleTimeString(),
                'Gross Revenue': sale.total,
                'Tax (VAT)': saleTax,
                Cost: saleCost,
                Profit: (sale.total - saleTax) - saleCost,
                Items: sale.items.map(i => `${i.name} (x${i.quantity})`).join(', ')
            };
        }));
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
            safeT('vat', 'Tax'),
            safeT('cost', 'Cost'),
            safeT('profit', 'Profit'),
            'Margin'
        ];
        const tableRows = filteredSales.map(sale => {
            let saleCost = 0;
            sale.items.forEach(i => saleCost += (i.cost || 0) * i.quantity);
            const saleTax = (parseFloat(sale.taxAmount) || 0);
            const profit = (sale.total - saleTax) - saleCost;
            const netRev = sale.total - saleTax;
            const margin = netRev > 0 ? (profit / netRev) * 100 : 0;

            return [
                new Date(sale.timestamp).toLocaleDateString(),
                sale.total.toFixed(2),
                saleTax.toFixed(2),
                saleCost.toFixed(2),
                profit.toFixed(2),
                margin.toFixed(1) + '%'
            ];
        });

        // Add Summary Row
        tableRows.push([
            safeT('total', 'TOTAL'),
            metrics.totalRevenue.toFixed(2),
            metrics.totalTax.toFixed(2),
            metrics.totalCost.toFixed(2),
            metrics.netProfit.toFixed(2),
            metrics.margin.toFixed(1) + '%'
        ]);

        autoTable(doc, {
            head: [tableColumn],
            body: tableRows,
            startY: 35, // Adjusted for filter text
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

            {/* Summary Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 group">
                    <div className="p-4 rounded-full bg-blue-50 text-blue-600 flex-shrink-0">
                        <LkrIcon size={24} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm text-gray-500 font-medium truncate">{t('grossRevenue')}</p>
                        <h3 className={`font-bold text-gray-800 transition-all break-all ${getDynamicFontSize(formatCurrency(metrics.totalRevenue))}`}>
                            {formatCurrency(metrics.totalRevenue)}
                        </h3>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 group">
                    <div className="p-4 rounded-full bg-red-50 text-red-600 flex-shrink-0">
                        <AlertTriangle size={24} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm text-gray-500 font-medium truncate">{t('totalVat')}</p>
                        <h3 className={`font-bold text-red-600 transition-all break-all ${getDynamicFontSize(formatCurrency(metrics.totalTax))}`}>
                            {formatCurrency(metrics.totalTax)}
                        </h3>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 group">
                    <div className="p-4 rounded-full bg-indigo-50 text-indigo-600 flex-shrink-0">
                        <TrendingUp size={24} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm text-gray-500 font-medium truncate">{t('netRevenue')}</p>
                        <h3 className={`font-bold text-indigo-600 transition-all break-all ${getDynamicFontSize(formatCurrency(metrics.netRevenue))}`}>
                            {formatCurrency(metrics.netRevenue)}
                        </h3>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 group">
                    <div className="p-4 rounded-full bg-orange-50 text-orange-600 flex-shrink-0">
                        <TrendingDown size={24} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm text-gray-500 font-medium truncate">{t('totalCost')}</p>
                        <h3 className={`font-bold text-gray-800 transition-all break-all ${getDynamicFontSize(formatCurrency(metrics.totalCost))}`}>
                            {formatCurrency(metrics.totalCost)}
                        </h3>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 group">
                    <div className="p-4 rounded-full bg-purple-50 text-purple-600 flex-shrink-0">
                        <TrendingDown size={24} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm text-gray-500 font-medium truncate">{t('totalDiscounts')}</p>
                        <h3 className={`font-bold text-gray-800 transition-all break-all ${getDynamicFontSize(formatCurrency(metrics.totalDiscount))}`}>
                            {formatCurrency(metrics.totalDiscount)}
                        </h3>
                    </div>
                </div>

                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 flex items-center gap-4 group ring-2 ring-green-100">
                    <div className={`p-4 rounded-full flex-shrink-0 ${metrics.netProfit >= 0 ? 'bg-green-100 text-green-600' : 'bg-red-100 text-red-600'}`}>
                        <TrendingUp size={24} />
                    </div>
                    <div className="min-w-0 flex-1">
                        <p className="text-sm text-gray-500 font-medium truncate">{t('netProfit')}</p>
                        <h3 className={`font-bold transition-all break-all ${metrics.netProfit >= 0 ? 'text-green-600' : 'text-red-600'} ${getDynamicFontSize(formatCurrency(metrics.netProfit))}`}>
                            {formatCurrency(metrics.netProfit)}
                        </h3>
                        <p className="text-xs text-gray-400 font-semibold tracking-wider">MARGIN: {metrics.margin.toFixed(1)}%</p>
                    </div>
                </div>
            </div>

            {/* Charts */}
            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 h-[400px]">
                <h3 className="text-lg font-bold text-gray-800 mb-4">{t('performanceOverview')}</h3>
                <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="#e5e7eb" />
                        <XAxis
                            dataKey="name"
                            stroke="#6b7280"
                            tick={{ fill: '#6b7280' }}
                        />
                        <YAxis
                            stroke="#6b7280"
                            tick={{ fill: '#6b7280' }}
                        />
                        <Tooltip
                            contentStyle={{
                                backgroundColor: 'white',
                                border: '1px solid #e5e7eb',
                                borderRadius: '0.5rem',
                                boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)'
                            }}
                        />
                        <Legend />
                        <Line
                            type="monotone"
                            dataKey="Revenue"
                            stroke="#2563eb"
                            strokeWidth={3}
                            dot={{ fill: '#2563eb', strokeWidth: 2, r: 4 }}
                            activeDot={{ r: 6 }}
                        />
                        <Line
                            type="monotone"
                            dataKey="Cost"
                            stroke="#f97316"
                            strokeWidth={2}
                            dot={{ fill: '#f97316', strokeWidth: 2, r: 4 }}
                        />
                        <Line
                            type="monotone"
                            dataKey="Profit"
                            stroke="#22c55e"
                            strokeWidth={3}
                            dot={{ fill: '#22c55e', strokeWidth: 2, r: 4 }}
                            activeDot={{ r: 6 }}
                        />
                    </LineChart>
                </ResponsiveContainer>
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
                                        <td className="p-4 text-right text-red-500">{formatCurrency(saleTax)}</td>
                                        <td className="p-4 text-right text-orange-600">{formatCurrency(saleCost)}</td>
                                        <td className={`p-4 text-right font-bold ${profit >= 0 ? 'text-green-600' : 'text-red-600'}`}>
                                            {formatCurrency(profit)}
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
