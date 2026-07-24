import React, { useState, useEffect, useRef, useMemo } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { generateReceiptPDF } from '../utils/receiptPDF';
import { Calendar, Filter, Printer, Search, Download, FileText, FileSpreadsheet, Trash2, ShieldAlert, Users } from 'lucide-react';
import Receipt from '../components/Receipt';
import { formatCurrency } from '../utils/formatters';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as db from '../services/db';

const Sales = () => {
    const { t } = useLanguage();
    const { user, businessProfile } = useAuth();
    
    const isCashier = user && user.role !== 'Admin' && !!user.permissions;
    const isAdmin = !isCashier;

    const [allSales, setAllSales] = useState([]);
    const [filteredSales, setFilteredSales] = useState([]);
    const [loading, setLoading] = useState(true);
    const [filterType, setFilterType] = useState('all'); // all, date, month, year, range
    const [activeTab, setActiveTab] = useState('completed'); // completed, reversed
    const [selectedCashierFilter, setSelectedCashierFilter] = useState('all');
    const [adminUsername, setAdminUsername] = useState('Admin');

    const cashierNames = useMemo(() => {
        const names = allSales.map(s => s.cashier || adminUsername).filter(Boolean);
        return ['all', ...Array.from(new Set(names))];
    }, [allSales, adminUsername]);

    // Filter Inputs
    const [selectedDate, setSelectedDate] = useState(new Date().toISOString().split('T')[0]);
    const [selectedMonth, setSelectedMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM
    const [selectedYear, setSelectedYear] = useState(new Date().getFullYear().toString());
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [searchTerm, setSearchTerm] = useState('');

    const [printSale, setPrintSale] = useState(null);
    const [showPreview, setShowPreview] = useState(false);

    // Reversal Modal State
    const [voidingSale, setVoidingSale] = useState(null);
    const [showVoidModal, setShowVoidModal] = useState(false);
    const [voidReason, setVoidReason] = useState('');
    const [isSubmittingVoid, setIsSubmittingVoid] = useState(false);

    useEffect(() => {
        const loadAdminUser = async () => {
            try {
                const users = await db.getAllUsers();
                const admin = users.find(u => u.role === 'Admin' || !u.permissions) || users[0];
                if (admin) {
                    setAdminUsername(admin.username);
                }
            } catch (e) {
                console.error(e);
            }
        };
        loadAdminUser();
    }, []);

    useEffect(() => {
        if (user) {
            loadSales();
        }
    }, [user]);

    useEffect(() => {
        applyFilters();
    }, [allSales, filterType, selectedDate, selectedMonth, selectedYear, startDate, endDate, searchTerm, activeTab, selectedCashierFilter]);


    const loadSales = async () => {
        try {
            let data = await window.api.getSales();
            
            // If cashier (non-admin), restrict to their own sales only
            if (isCashier) {
                const loggedInUser = (user?.username || '').trim().toLowerCase();
                data = (data || []).filter(s => (s.cashier || '').trim().toLowerCase() === loggedInUser);
            }

            // Sort by date descending (newest first)
            const sorted = (data || []).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
            setAllSales(sorted);
        } catch (error) {
            console.error("Error loading sales:", error);
        } finally {
            setLoading(false);
        }
    };

    const applyFilters = () => {
        let results = [...allSales];

        // First filter by Tab Status
        if (activeTab === 'completed') {
            results = results.filter(s => !s.status || s.status === 'completed');
        } else {
            results = results.filter(s => s.status === 'voided' || s.status === 'credit_note');
        }

        // 1. Text Search (Order ID or Cashier)
        if (searchTerm) {
            results = results.filter(sale =>
                (sale.id && sale.id.toString().includes(searchTerm)) ||
                (new Date(sale.timestamp).getTime().toString().includes(searchTerm)) ||
                ((sale.cashier || adminUsername).toLowerCase().includes(searchTerm.toLowerCase()))
            );
        }

        // Cashier filter for Admin
        if (isAdmin && selectedCashierFilter !== 'all') {
            results = results.filter(sale => (sale.cashier || adminUsername) === selectedCashierFilter);
        }

        // 2. Date Filters
        if (filterType === 'date') {
            results = results.filter(sale => {
                const saleDate = new Date(sale.timestamp).toISOString().split('T')[0];
                return saleDate === selectedDate;
            });
        } else if (filterType === 'month') {
            results = results.filter(sale => {
                const saleMonth = new Date(sale.timestamp).toISOString().slice(0, 7);
                return saleMonth === selectedMonth;
            });
        } else if (filterType === 'year') {
            results = results.filter(sale => {
                const saleYear = new Date(sale.timestamp).getFullYear().toString();
                return saleYear === selectedYear;
            });
        } else if (filterType === 'range') {
            if (startDate && endDate) {
                const start = new Date(startDate);
                const end = new Date(endDate);
                // Set end date to end of day
                end.setHours(23, 59, 59, 999);

                results = results.filter(sale => {
                    const saleDate = new Date(sale.timestamp);
                    return saleDate >= start && saleDate <= end;
                });
            }
        }

        setFilteredSales(results);
    };

    // ==========================================
    // Export Functions
    // ==========================================

    const getExportDetails = () => {
        let filename = `Sales_Report_${new Date().toISOString().split('T')[0]}`;
        let title = "Sales History Report";
        let dateFilter = "";

        switch (filterType) {
            case 'date':
                filename = `Sales_Date_${selectedDate}`;
                title = `Sales Report - ${selectedDate}`;
                dateFilter = `Date: ${selectedDate}`;
                break;
            case 'month':
                filename = `Sales_Month_${selectedMonth}`;
                title = `Sales Report - ${selectedMonth}`;
                dateFilter = `Month: ${selectedMonth}`;
                break;
            case 'year':
                filename = `Sales_Year_${selectedYear}`;
                title = `Sales Report - ${selectedYear}`;
                dateFilter = `Year: ${selectedYear}`;
                break;
            case 'range':
                filename = `Sales_Range_${startDate}_to_${endDate}`;
                title = `Sales Report - ${startDate} to ${endDate}`;
                dateFilter = `Range: ${startDate} to ${endDate}`;
                break;
            default:
                filename = `Sales_All_History`;
                title = `Sales Report - All History`;
                break;
        }
        return { filename, title, dateFilter };
    };

    const getExportData = () => {
        let totalGross = 0;
        let totalDisc = 0;
        let totalNet = 0;

        const rows = filteredSales.map(sale => {
            const gross = sale.total + (parseFloat(sale.discount) || 0);
            const disc = (parseFloat(sale.discount) || 0);
            const net = sale.total;

            totalGross += gross;
            totalDisc += disc;
            totalNet += net;

            return {
                [t('date')]: new Date(sale.timestamp).toLocaleDateString(),
                [t('time')]: new Date(sale.timestamp).toLocaleTimeString(),
                [t('orderId')]: new Date(sale.timestamp).getTime().toString().slice(-6),
                [t('items')]: sale.items.map(i => `${i.name} (${i.quantity})`).join(', '),
                [t('paymentMethod')]: sale.paymentMethod || 'cash',
                [t('grossRevenue')]: gross.toFixed(2),
                [t('totalDiscounts')]: disc.toFixed(2),
                [t('netSales')]: net.toFixed(2)
            };
        });

        // Add Total row for Excel/CSV
        if (rows.length > 0) {
            rows.push({
                [t('date')]: t('total').toUpperCase(),
                [t('time')]: '',
                [t('orderId')]: '',
                [t('items')]: '',
                [t('paymentMethod')]: '',
                [t('grossRevenue')]: totalGross.toFixed(2),
                [t('totalDiscounts')]: totalDisc.toFixed(2),
                [t('netSales')]: totalNet.toFixed(2)
            });
        }

        return rows;
    };

    const exportToCSV = () => {
        const { filename } = getExportDetails();
        const data = getExportData();
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Sales");
        XLSX.writeFile(wb, `${filename}.csv`);
    };

    const exportToExcel = () => {
        const { filename } = getExportDetails();
        const data = getExportData();
        const ws = XLSX.utils.json_to_sheet(data);
        const wb = XLSX.utils.book_new();
        XLSX.utils.book_append_sheet(wb, ws, "Sales");
        XLSX.writeFile(wb, `${filename}.xlsx`);
    };

    const exportToPDF = () => {
        try {
            const { filename, title, dateFilter } = getExportDetails();
            const doc = new jsPDF();

            doc.text(title, 14, 15);
            doc.setFontSize(10);
            doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 22);
            if (dateFilter) {
                doc.text(dateFilter, 14, 28);
            }

            const tableColumn = [
                t('date'),
                t('time'),
                t('orderId'),
                t('items'),
                t('paymentMethod'),
                t('grossRevenue'),
                t('totalDiscounts'),
                t('netSales')
            ];

            let totalGross = 0;
            let totalDisc = 0;
            let totalNet = 0;

            const tableRows = filteredSales.map(sale => {
                const gross = sale.total + (parseFloat(sale.discount) || 0);
                const disc = (parseFloat(sale.discount) || 0);
                const net = sale.total;

                totalGross += gross;
                totalDisc += disc;
                totalNet += net;

                return [
                    new Date(sale.timestamp).toLocaleDateString(),
                    new Date(sale.timestamp).toLocaleTimeString(),
                    new Date(sale.timestamp).getTime().toString().slice(-6),
                    sale.items.map(i => i.name).join(', '),
                    sale.paymentMethod || 'cash',
                    gross.toFixed(2),
                    disc.toFixed(2),
                    net.toFixed(2)
                ];
            });

            // Add footer row
            const footerRow = [
                t('total').toUpperCase(),
                '',
                '',
                '',
                '',
                totalGross.toFixed(2),
                totalDisc.toFixed(2),
                totalNet.toFixed(2)
            ];

            autoTable(doc, {
                head: [tableColumn],
                body: tableRows,
                foot: [footerRow],
                startY: 35,
                theme: 'striped',
                headStyles: { fillColor: [37, 99, 235] }, // blue-600
                footStyles: { fillColor: [243, 244, 246], textColor: [0, 0, 0], fontStyle: 'bold' },
                styles: { fontSize: 8, cellPadding: 2, overflow: 'linebreak' },
                columnStyles: {
                    3: { cellWidth: 40 }, // Items column width
                    4: { cellWidth: 20 }, // Payment Method
                }
            });

            doc.save(`${filename}.pdf`);
        } catch (error) {
            console.error("PDF Export Error:", error);
            alert("Failed to export PDF: " + error.message);
        }
    };

    const handlePrint = (sale) => {
        setPrintSale(sale);
        // Allow state to update then print silently
        setTimeout(() => {
            window.api.printSilent();
        }, 100);
    };

    const handleViewReprint = (sale) => {
        setPrintSale(sale);
        setShowPreview(true);
    };

    const handleVoidSale = (sale) => {
        setVoidingSale(sale);
        setVoidReason('');
        setShowVoidModal(true);
    };

    const confirmVoidSale = async () => {
        if (!voidingSale || !window.api || isSubmittingVoid) return;
        if (!voidReason.trim()) {
            alert(t('enterReason') || 'Please enter a reason');
            return;
        }

        setIsSubmittingVoid(true);
        const sale = voidingSale;

        // Determine type based on date
        const saleDate = new Date(sale.timestamp);
        const today = new Date();
        const isSameDay = saleDate.toDateString() === today.toDateString();
        const type = isSameDay ? 'void' : 'credit';

        try {
            console.log('Commencing void for sale:', sale.id, 'Reason:', voidReason);
            const result = await window.api.voidSale(sale.id, false, type, voidReason);

            if (result && result.success) {
                const updatedSales = await window.api.getSales();
                const sorted = (updatedSales || []).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
                setAllSales(sorted);
                setShowVoidModal(false);
                setVoidingSale(null);
                alert(t('voidSuccess') || 'Sale reversed successfully.');
            } else if (result && result.error === 'missing_products') {
                const productList = result.missingItems.join(', ');
                const confirmRestore = window.confirm(`${t('voidErrorMissingProducts') || 'Cannot void sale because some products no longer exist.'}\n\n${t('missingProducts') || 'Missing'}: ${productList}\n\n${t('confirmAutoRestore') || 'Do you want to automatically re-add these products to allow the void to proceed?'}`);

                if (confirmRestore) {
                    const secondResult = await window.api.voidSale(sale.id, true, type, voidReason);
                    if (secondResult.success) {
                        const updatedSales = await window.api.getSales();
                        const sorted = (updatedSales || []).sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
                        setAllSales(sorted);
                        setShowVoidModal(false);
                        setVoidingSale(null);
                        alert(t('voidSuccess') || 'Sale reversed and products restored.');
                    } else {
                        alert(t('voidFailed') || 'Failed to void even after restoration.');
                    }
                }
            } else {
                alert(`${t('voidFailed') || 'Failed to void sale.'} (${result?.error || 'Unknown Error'})`);
            }
        } catch (error) {
            console.error("Void sale error:", error);
            alert("An error occurred while voiding the sale.");
        } finally {
            setIsSubmittingVoid(false);
        }
    };

    const handlePrintConfirmed = () => {
        if (window.api.printSilent) {
            window.api.printSilent();
        } else {
            window.print();
        }
    };

    const closePreview = () => {
        setShowPreview(false);
        setPrintSale(null);
    };

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && showPreview) {
                closePreview();
            }
            if (e.key === 'Enter' && showPreview) {
                const primaryBtn = document.getElementById('sales-primary-action');
                if (primaryBtn) primaryBtn.click();
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [showPreview, printSale]);

    return (
        <>
            <div className="h-full flex flex-col gap-6 no-print">
                {/* Header & Filters */}
                <div className="flex justify-between items-center">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800">{t('salesHistoryTitle')}</h1>
                        <div className="text-sm text-gray-500">
                            {filteredSales.length} {t('totalOrders')}
                        </div>
                    </div>
                </div>

                {/* Tabs */}
                <div className="flex border-b border-gray-200 mt-6">
                    <button
                        onClick={() => setActiveTab('completed')}
                        className={`px-6 py-3 text-sm font-bold transition-all border-b-2 ${activeTab === 'completed' ? 'border-green-600 text-green-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
                    >
                        {t('completedSales')}
                    </button>
                    <button
                        onClick={() => setActiveTab('reversed')}
                        className={`px-6 py-3 text-sm font-bold transition-all border-b-2 ${activeTab === 'reversed' ? 'border-red-600 text-red-600' : 'border-transparent text-gray-400 hover:text-gray-600'}`}
                    >
                        {t('reversedTransactions')}
                    </button>
                </div>

                {/* Filters Bar (Keep existing filters code) */}
                <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100 flex flex-wrap gap-4 items-end">
                    {/* Search */}
                    <div className="flex-1 min-w-[200px]">
                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wide">{t('orderId')}</label>
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                placeholder={t('searchIdCashier') || 'Search Order ID or Cashier...'}
                            />
                        </div>
                    </div>

                    {/* Filter Type Selector */}
                    <div className="min-w-[150px]">
                        <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wide">{t('filterBy')}</label>
                        <div className="relative">
                            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                            <select
                                value={filterType}
                                onChange={(e) => setFilterType(e.target.value)}
                                className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white"
                            >
                                <option value="all">{t('allSales')}</option>
                                <option value="date">{t('byDate')}</option>
                                <option value="month">{t('byMonth')}</option>
                                <option value="year">{t('byYear')}</option>
                                <option value="range">{t('byRange')}</option>
                            </select>
                        </div>
                    </div>

                    {/* Cashier Filter for Admin */}
                    {isAdmin && cashierNames.length > 1 && (
                        <div className="min-w-[160px]">
                            <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wide">Cashier</label>
                            <div className="relative">
                                <Users className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={16} />
                                <select
                                    value={selectedCashierFilter}
                                    onChange={(e) => setSelectedCashierFilter(e.target.value)}
                                    className="w-full pl-9 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 appearance-none bg-white font-medium text-gray-700"
                                >
                                    {cashierNames.map(name => (
                                        <option key={name} value={name}>
                                            {name === 'all' ? 'All Cashiers' : name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        </div>
                    )}

                    {/* Dynamic Inputs */}
                    {filterType === 'date' && (
                        <div className="min-w-[150px]">
                            <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wide">{t('selectDate')}</label>
                            <input
                                type="date"
                                value={selectedDate}
                                onChange={(e) => setSelectedDate(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                    )}

                    {filterType === 'month' && (
                        <div className="min-w-[150px]">
                            <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wide">{t('selectMonth')}</label>
                            <input
                                type="month"
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                    )}

                    {filterType === 'year' && (
                        <div className="min-w-[100px]">
                            <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wide">{t('selectYear')}</label>
                            <input
                                type="number"
                                min="2020"
                                max="2100"
                                value={selectedYear}
                                onChange={(e) => setSelectedYear(e.target.value)}
                                className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                        </div>
                    )}

                    {filterType === 'range' && (
                        <>
                            <div className="min-w-[140px]">
                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wide">{t('startDate')}</label>
                                <input
                                    type="date"
                                    value={startDate}
                                    onChange={(e) => setStartDate(e.target.value)}
                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                            <div className="min-w-[140px]">
                                <label className="block text-xs font-bold text-gray-500 mb-1 uppercase tracking-wide">{t('endDate')}</label>
                                <input
                                    type="date"
                                    value={endDate}
                                    onChange={(e) => setEndDate(e.target.value)}
                                    className="w-full px-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                                />
                            </div>
                        </>
                    )}
                </div>

                {/* Sales Table */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 flex-1 overflow-hidden flex flex-col">
                    <div className="overflow-auto flex-1">
                        <table className="w-full text-left">
                            <thead className="bg-gray-50 border-b border-gray-100">
                                <tr>
                                    <th className="p-4 font-semibold text-gray-600">{t('date')}</th>
                                    <th className="p-4 font-semibold text-gray-600">{t('orderId')}</th>
                                    <th className="p-4 font-semibold text-gray-600">{t('cashier') || 'Cashier'}</th>
                                    <th className="p-4 font-semibold text-gray-600">{t('items')}</th>
                                    <th className="p-4 font-semibold text-gray-600 text-right">{t('totalAmount')}</th>
                                    <th className="p-4 font-semibold text-gray-600 text-center">{t('status')}</th>
                                    {activeTab === 'reversed' && <th className="p-4 font-semibold text-gray-600">{t('reason')}</th>}
                                    <th className="p-4 font-semibold text-gray-600 text-center">{t('actions')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {loading ? (
                                    <tr>
                                        <td colSpan="11" className="p-8 text-center text-gray-500">{t('loading')}</td>
                                    </tr>
                                ) : filteredSales.length === 0 ? (
                                    <tr>
                                        <td colSpan="11" className="p-8 text-center text-gray-500">
                                            {t('noSalesFound')}
                                            <div className="text-xs mt-2 text-gray-400">
                                                (Total records: {allSales.length}, Active Tab: {activeTab})
                                            </div>
                                        </td>
                                    </tr>
                                ) : (
                                    filteredSales.map((sale) => {
                                        const isOnline = !!sale.customerInfo;
                                        return (
                                            <tr key={sale.id} className="hover:bg-gray-50 transition-colors">
                                                <td className="p-4 text-gray-600">
                                                    {new Date(sale.timestamp).toLocaleDateString()}
                                                    <span className="block text-xs text-gray-400">
                                                        {new Date(sale.timestamp).toLocaleTimeString()}
                                                    </span>
                                                    {isOnline && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold bg-blue-100 text-blue-700 mt-1">
                                                            <FileText size={10} /> {t('online')}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="p-4 font-mono text-sm text-gray-500">
                                                    #{new Date(sale.timestamp).getTime().toString().slice(-6)}
                                                    {isOnline && sale.customerInfo && sale.customerInfo.name && (
                                                        <div className="text-xs text-gray-800 font-semibold mt-1">
                                                            {sale.customerInfo.name}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="p-4 font-medium text-gray-700">
                                                    {sale.cashier || adminUsername}
                                                </td>
                                                <td className="p-4 text-gray-600">
                                                    {sale.items.length} {t('itemsCount')}
                                                    <span className="block text-xs text-gray-400 truncate max-w-[200px]">
                                                        {sale.items.map(i => i.name).join(', ')}
                                                    </span>
                                                </td>
                                                <td className="p-4 font-bold text-gray-800 text-right whitespace-nowrap">
                                                    {formatCurrency(sale.total)}
                                                    {sale.deliveryFee > 0 && !sale.customerInfo?.isDeliveryCOD && (
                                                        <div className="text-[10px] text-gray-500 font-normal">
                                                            ({t('inclDelivery')}: {formatCurrency(sale.deliveryFee)})
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="p-4 text-center">
                                                    {sale.status === 'voided' ? (
                                                        <span className="px-2 py-1 text-[10px] font-bold rounded bg-red-100 text-red-600 uppercase border border-red-200">
                                                            {t('voided') || 'Voided'}
                                                        </span>
                                                    ) : sale.status === 'credit_note' ? (
                                                        <span className="px-2 py-1 text-[10px] font-bold rounded bg-orange-100 text-orange-600 uppercase border border-orange-200">
                                                            {t('creditNote') || 'Credit Note'}
                                                        </span>
                                                    ) : (
                                                        <span className="px-2 py-1 text-[10px] font-bold rounded bg-green-100 text-green-600 uppercase border border-green-200">
                                                            {t('completed') || 'Completed'}
                                                        </span>
                                                    )}
                                                </td>
                                                {activeTab === 'reversed' && (
                                                    <td className="p-4 text-sm text-gray-500 italic">
                                                        {sale.voidReason || '-'}
                                                    </td>
                                                )}
                                                <td className="p-4 text-center">
                                                    <div className="flex items-center justify-center gap-1">
                                                        <button
                                                            onClick={() => handleViewReprint(sale)}
                                                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                            title={t('viewReprint')}
                                                        >
                                                            {isOnline ? <FileText size={18} /> : <Printer size={18} />}
                                                        </button>
                                                        {(!sale.status || sale.status === 'completed') && (
                                                            <button
                                                                onClick={() => handleVoidSale(sale)}
                                                                className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                                title={new Date(sale.timestamp).toDateString() === new Date().toDateString() ? t('voidSale') : t('creditNote')}
                                                            >
                                                                <Trash2 size={18} />
                                                            </button>
                                                        )}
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

            </div>

            {/* Receipt Preview Modal */}
            {showPreview && printSale && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                    <div className="bg-white rounded-lg shadow-xl w-[90mm] max-h-[90vh] flex flex-col overflow-hidden">
                        <div className="p-4 border-b flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-gray-800">{printSale.customerInfo ? t('viewOnlineOrder') : t('viewReprint')}</h3>
                            <button onClick={closePreview} className="text-gray-500 hover:text-gray-700">✕</button>
                        </div>

                        <div className="flex-1 overflow-auto p-4 flex justify-center bg-gray-100">
                            <div className="shadow-md">
                                <Receipt
                                    cart={printSale.items}
                                    total={printSale.total}
                                    subtotal={printSale.subtotal || printSale.total}
                                    discount={printSale.discount || 0}
                                    billDiscountPercentage={printSale.billDiscountPercentage || 0}
                                    taxAmount={printSale.taxAmount || 0}
                                    taxRate={printSale.taxRate || 0}
                                    deliveryFee={printSale.deliveryFee || 0}
                                    customer={printSale.customerInfo}
                                    paymentMethod={printSale.paymentMethod}
                                    date={printSale.timestamp}
                                    orderId={new Date(printSale.timestamp).getTime().toString().slice(-6)}
                                    cashier={printSale.cashier || adminUsername}
                                />
                            </div>
                        </div>

                        <div className="p-4 border-t bg-gray-50 flex justify-end gap-3">
                            <button
                                onClick={closePreview}
                                className="px-4 py-2 text-gray-600 hover:bg-gray-200 rounded-lg"
                            >
                                {t('close')}
                            </button>
                            {printSale.customerInfo ? (
                                <button
                                    id="sales-primary-action"
                                    onClick={() => {
                                        generateReceiptPDF(printSale, businessProfile, t);
                                    }}
                                    className="px-4 py-2 bg-purple-600 text-white rounded-lg hover:bg-purple-700 flex items-center gap-2"
                                >
                                    <FileText size={16} /> {t('downloadPDF')}
                                </button>
                            ) : (
                                <button
                                    id="sales-primary-action"
                                    onClick={handlePrintConfirmed}
                                    className="px-4 py-2 bg-blue-600 text-white rounded-lg hover:bg-blue-700 flex items-center gap-2"
                                >
                                    <Printer size={16} /> {t('print')}
                                </button>
                            )}
                        </div>
                    </div>
                </div >
            )}

            {/* Void/Credit Note Reason Modal */}
            {showVoidModal && voidingSale && (
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[60]">
                    <div className="bg-white rounded-xl shadow-2xl w-full max-w-md overflow-hidden animate-in fade-in zoom-in duration-200">
                        <div className="p-6 border-b border-gray-100 flex items-center gap-3 bg-red-50">
                            <div className="w-10 h-10 rounded-full bg-red-100 flex items-center justify-center flex-shrink-0">
                                <Trash2 className="text-red-600" size={20} />
                            </div>
                            <div>
                                <h3 className="text-lg font-bold text-gray-900">
                                    {new Date(voidingSale.timestamp).toDateString() === new Date().toDateString() ? t('voidSale') : t('creditNote')}
                                </h3>
                                <p className="text-xs text-red-600 font-medium">#{new Date(voidingSale.timestamp).getTime().toString().slice(-6)} • {formatCurrency(voidingSale.total)}</p>
                            </div>
                        </div>

                        <div className="p-6">
                            <p className="text-sm text-gray-600 mb-4 leading-relaxed">
                                {new Date(voidingSale.timestamp).toDateString() === new Date().toDateString()
                                    ? (t('confirmVoidSale') || 'Are you sure you want to VOID this transaction? This will restore stock levels.')
                                    : (t('confirmCreditNote') || 'This transaction is from a previous day. It will be reversed as a Credit Note.')}
                            </p>

                            <label className="block text-xs font-bold text-gray-500 mb-2 uppercase tracking-wide">
                                {t('reason')} <span className="text-red-500">*</span>
                            </label>
                            <textarea
                                value={voidReason}
                                onChange={(e) => setVoidReason(e.target.value)}
                                className="w-full px-4 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-red-500 min-h-[100px] text-sm resize-none"
                                placeholder={t('enterReason') || 'Why are you reversing this Sale?'}
                                autoFocus
                            />
                        </div>

                        <div className="p-4 bg-gray-50 flex justify-end gap-3 px-6">
                            <button
                                onClick={() => {
                                    setShowVoidModal(false);
                                    setVoidingSale(null);
                                }}
                                className="px-5 py-2.5 text-sm font-bold text-gray-600 hover:bg-gray-200 rounded-lg transition-colors"
                                disabled={isSubmittingVoid}
                            >
                                {t('cancel')}
                            </button>
                            <button
                                onClick={confirmVoidSale}
                                disabled={!voidReason.trim() || isSubmittingVoid}
                                className="px-6 py-2.5 text-sm font-bold bg-red-600 text-white rounded-lg hover:bg-red-700 disabled:opacity-50 disabled:cursor-not-allowed shadow-sm flex items-center gap-2 transition-all"
                            >
                                {isSubmittingVoid ? (
                                    <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin" />
                                ) : <Trash2 size={16} />}
                                {t('confirm')}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Hidden Print Container for Silent Printing when Modal is NOT open but we want to print */}
        </>
    );
};

export default Sales;
