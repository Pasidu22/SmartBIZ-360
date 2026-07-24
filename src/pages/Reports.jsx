import React, { useState, useEffect, useMemo } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import {
    FileBarChart, Filter, Calendar, Download, Printer, Eye, X, Check,
    TrendingUp, TrendingDown, DollarSign, ShoppingCart, Package, Briefcase,
    Truck, AlertTriangle, FileSpreadsheet, RefreshCw
} from 'lucide-react';
import { getSales, getExpenses, getPurchaseOrders, getStockAdjustments, getProducts, getAllUsers } from '../services/db';
import { saveAndShareFile, showToast, printReceipt } from '../services/nativeService';
import { formatCurrency, formatCompactCurrency, getDynamicFontSize } from '../utils/formatters';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';
import defaultLogo from '../assets/smartbiz_logo.png';

const Reports = () => {
    const { t } = useLanguage();
    const { businessProfile } = useAuth();

    const [loading, setLoading] = useState(true);
    const [sales, setSales] = useState([]);
    const [expenses, setExpenses] = useState([]);
    const [purchaseOrders, setPurchaseOrders] = useState([]);
    const [adjustments, setAdjustments] = useState([]);
    const [products, setProducts] = useState([]);

    // Module & Filter State
    const [reportType, setReportType] = useState('sales'); // sales, pnl, expenses, po, stock, wastage
    const [dateFilter, setDateFilter] = useState('thisMonth'); // today, yesterday, thisWeek, thisMonth, lastMonth, thisYear, all, custom
    const [startDate, setStartDate] = useState('');
    const [endDate, setEndDate] = useState('');
    const [cashierFilter, setCashierFilter] = useState('all');
    const [adminUsername, setAdminUsername] = useState('Admin');
    const [poStatusFilter, setPoStatusFilter] = useState('all'); // all, Pending, Received
    const [poPaymentFilter, setPoPaymentFilter] = useState('all'); // all, Paid, Credit
    const [paymentMethodFilter, setPaymentMethodFilter] = useState('all'); // all, cash, card, credit
    const [expenseCategoryFilter, setExpenseCategoryFilter] = useState('all'); // all, Utilities, Raw Materials etc
    const [stockTypeFilter, setStockTypeFilter] = useState('all'); // all, finished, raw
    const [wastageFilter, setWastageFilter] = useState('all'); // all, wastage, adjustment

    // Preview Modal State
    const [showPreviewModal, setShowPreviewModal] = useState(false);

    useEffect(() => {
        loadAllData();
    }, []);

    const loadAllData = async () => {
        setLoading(true);
        try {
            const [sData, eData, poData, adjData, pData, uData] = await Promise.all([
                getSales(),
                getExpenses(),
                getPurchaseOrders(),
                getStockAdjustments(),
                getProducts(),
                getAllUsers()
            ]);
            setSales(sData || []);
            setExpenses(eData || []);
            setPurchaseOrders(poData || []);
            setAdjustments(adjData || []);
            setProducts(pData || []);
            const admin = (uData || []).find(u => u.role === 'Admin' || !u.permissions) || (uData || [])[0];
            if (admin) {
                setAdminUsername(admin.username);
            }
        } catch (err) {
            console.error("Error loading report data:", err);
            showToast("Error", "Failed to load report data");
        } finally {
            setLoading(false);
        }
    };

    // Filter helper
    const filterByDateRange = (itemTimestamp) => {
        if (!itemTimestamp) return false;
        const itemDate = new Date(itemTimestamp);
        const now = new Date();

        if (dateFilter === 'all') return true;

        if (dateFilter === 'today') {
            return itemDate.toDateString() === now.toDateString();
        }

        if (dateFilter === 'yesterday') {
            const yesterday = new Date(now);
            yesterday.setDate(yesterday.getDate() - 1);
            return itemDate.toDateString() === yesterday.toDateString();
        }

        if (dateFilter === 'thisWeek') {
            const firstDayOfWeek = new Date(now);
            firstDayOfWeek.setDate(now.getDate() - now.getDay());
            firstDayOfWeek.setHours(0, 0, 0, 0);
            return itemDate >= firstDayOfWeek;
        }

        if (dateFilter === 'thisMonth') {
            return itemDate.getMonth() === now.getMonth() && itemDate.getFullYear() === now.getFullYear();
        }

        if (dateFilter === 'lastMonth') {
            const lastMonth = new Date(now.getFullYear(), now.getMonth() - 1, 1);
            return itemDate.getMonth() === lastMonth.getMonth() && itemDate.getFullYear() === lastMonth.getFullYear();
        }

        if (dateFilter === 'thisYear') {
            return itemDate.getFullYear() === now.getFullYear();
        }

        if (dateFilter === 'custom') {
            if (!startDate && !endDate) return true;
            const start = startDate ? new Date(startDate) : new Date(0);
            const end = endDate ? new Date(endDate) : new Date();
            end.setHours(23, 59, 59, 999);
            return itemDate >= start && itemDate <= end;
        }

        return true;
    };

    // Filtered Datasets
    const cashierNames = useMemo(() => {
        const names = sales.map(s => s.cashier || adminUsername).filter(Boolean);
        return ['all', ...Array.from(new Set(names))];
    }, [sales, adminUsername]);

    const filteredSales = useMemo(() => {
        let list = sales.filter(s => filterByDateRange(s.timestamp));
        if (cashierFilter && cashierFilter !== 'all') {
            list = list.filter(s => (s.cashier || adminUsername) === cashierFilter);
        }
        if (paymentMethodFilter && paymentMethodFilter !== 'all') {
            list = list.filter(s => (s.paymentMethod || '').trim().toLowerCase() === paymentMethodFilter.trim().toLowerCase());
        }
        return list;
    }, [sales, dateFilter, startDate, endDate, cashierFilter, adminUsername, paymentMethodFilter]);

    const expenseCategories = useMemo(() => {
        const cats = new Set(expenses.map(e => e.category || 'Other'));
        return ['all', ...Array.from(cats)];
    }, [expenses]);

    const filteredExpenses = useMemo(() => {
        return expenses.filter(e => {
            if (!filterByDateRange(e.timestamp || e.date)) return false;
            if (expenseCategoryFilter !== 'all' && (e.category || 'Other') !== expenseCategoryFilter) return false;
            return true;
        });
    }, [expenses, dateFilter, startDate, endDate, expenseCategoryFilter]);
    const filteredPOs = useMemo(() => {
        return purchaseOrders.filter(po => {
            if (!filterByDateRange(po.timestamp)) return false;
            if (poStatusFilter !== 'all' && po.status !== poStatusFilter) return false;
            if (poPaymentFilter !== 'all') {
                const payStatus = po.paymentStatus || 'Paid';
                if (payStatus !== poPaymentFilter) return false;
            }
            return true;
        });
    }, [purchaseOrders, dateFilter, startDate, endDate, poStatusFilter, poPaymentFilter]);
    const filteredAdjustments = useMemo(() => {
        return adjustments.filter(a => {
            if (!filterByDateRange(a.timestamp)) return false;
            if (wastageFilter === 'wastage' && a.action !== 'remove') return false;
            if (wastageFilter === 'adjustment' && a.action !== 'add') return false;
            return true;
        });
    }, [adjustments, dateFilter, startDate, endDate, wastageFilter]);

    // Financial Metrics Calculation
    const totalSalesRevenue = useMemo(() => filteredSales.reduce((sum, s) => sum + (parseFloat(s.total) || 0), 0), [filteredSales]);
    const totalExpensesAmount = useMemo(() => filteredExpenses.reduce((sum, e) => sum + (parseFloat(e.amount) || 0), 0), [filteredExpenses]);
    const totalPOsAmount = useMemo(() => filteredPOs.reduce((sum, po) => sum + (parseFloat(po.totalCost) || 0), 0), [filteredPOs]);

    // Estimated COGS & Profit
    const totalCOGS = useMemo(() => {
        return filteredSales.reduce((total, sale) => {
            if (!sale.items) return total;
            const saleCOGS = sale.items.reduce((itemSum, item) => {
                const product = products.find(p => p.id === item.productId || p.name === item.name);
                const costPrice = product ? (parseFloat(product.cost) || 0) : 0;
                return itemSum + (costPrice * (parseFloat(item.quantity) || 1));
            }, 0);
            return total + saleCOGS;
        }, 0);
    }, [filteredSales, products]);

    const grossProfit = totalSalesRevenue - totalCOGS;
    const netProfit = grossProfit - totalExpensesAmount;

    // Stock Valuation Metrics
    const stockValuation = useMemo(() => {
        let fgValue = 0;
        let rawValue = 0;
        let totalItems = 0;

        products.forEach(p => {
            const qty = parseFloat(p.stock) || 0;
            const cost = parseFloat(p.cost) || 0;
            const val = qty * cost;
            totalItems += qty;

            if (p.isRawMaterial) {
                rawValue += val;
            } else {
                fgValue += val;
            }
        });

        return { fgValue, rawValue, totalValue: fgValue + rawValue, totalItems };
    }, [products]);

    // Wastage Metrics
    const wastageMetrics = useMemo(() => {
        const removals = filteredAdjustments.filter(a => a.action === 'remove');
        const additions = filteredAdjustments.filter(a => a.action === 'add');
        const wastageCost = removals.reduce((sum, a) => sum + ((parseFloat(a.qty) || 0) * (parseFloat(a.cost) || 0)), 0);
        const additionCost = additions.reduce((sum, a) => sum + ((parseFloat(a.qty) || 0) * (parseFloat(a.cost) || 0)), 0);

        return { removalsCount: removals.length, additionsCount: additions.length, wastageCost, additionCost };
    }, [filteredAdjustments]);

    // Get Active Date Range Text Header
    const getDateFilterLabel = () => {
        if (dateFilter === 'today') return 'Today';
        if (dateFilter === 'yesterday') return 'Yesterday';
        if (dateFilter === 'thisWeek') return 'This Week';
        if (dateFilter === 'thisMonth') return 'This Month';
        if (dateFilter === 'lastMonth') return 'Last Month';
        if (dateFilter === 'thisYear') return 'This Year';
        if (dateFilter === 'all') return 'All Time';
        if (dateFilter === 'custom') return `${startDate || 'Start'} to ${endDate || 'End'}`;
        return dateFilter;
    };

    const getActiveFiltersText = () => {
        const filters = [];

        // Cashier filter
        if ((reportType === 'sales' || reportType === 'pnl') && cashierFilter !== 'all') {
            filters.push(`Cashier: ${cashierFilter}`);
        }
        // Payment method filter
        if ((reportType === 'sales' || reportType === 'pnl') && paymentMethodFilter !== 'all') {
            filters.push(`Payment: ${paymentMethodFilter.toUpperCase()}`);
        }
        // Expense Category filter
        if (reportType === 'expenses' && expenseCategoryFilter !== 'all') {
            filters.push(`Category: ${expenseCategoryFilter}`);
        }
        // PO Status filter
        if (reportType === 'po' && poStatusFilter !== 'all') {
            filters.push(`Status: ${poStatusFilter}`);
        }
        // PO Payment filter
        if (reportType === 'po' && poPaymentFilter !== 'all') {
            filters.push(`Payment Status: ${poPaymentFilter}`);
        }
        // Stock Type filter
        if (reportType === 'stock' && stockTypeFilter !== 'all') {
            filters.push(`Stock Type: ${stockTypeFilter === 'finished' ? 'Finished Goods' : 'Raw Materials'}`);
        }
        // Wastage Filter
        if (reportType === 'wastage' && wastageFilter !== 'all') {
            filters.push(`Type: ${wastageFilter === 'wastage' ? 'Wastage Only' : 'Adjustments Only'}`);
        }

        return filters.length > 0 ? ` [${filters.join(' | ')}]` : '';
    };

    // Report Export Methods (PDF & Excel)
    const exportPDF = () => {
        try {
            const doc = new jsPDF();
            const businessName = businessProfile?.name || 'SmartBIZ 360';
            const address = businessProfile?.address || 'Sri Lanka';
            const phone = businessProfile?.phone1 || '';

            // Branding Header
            doc.setFontSize(18);
            doc.setFont("helvetica", "bold");
            doc.text(businessName, 14, 20);

            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text(address, 14, 26);
            if (phone) doc.text(`Tel: ${phone}`, 14, 31);

            // Title
            let title = 'BUSINESS REPORT';
            if (reportType === 'sales') title = 'SALES & REVENUE REPORT';
            if (reportType === 'pnl') title = 'PROFIT & LOSS (PnL) STATEMENT';
            if (reportType === 'expenses') title = 'EXPENSES REPORT';
            if (reportType === 'po') title = 'PURCHASE ORDERS REPORT';
            if (reportType === 'stock') title = 'STOCK & INVENTORY VALUATION REPORT';
            if (reportType === 'wastage') title = 'WASTAGE & ADJUSTMENTS REPORT';

            doc.setFontSize(14);
            doc.setFont("helvetica", "bold");
            doc.text(title, 14, 42);

            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text(`Generated: ${new Date().toLocaleString()}`, 14, 48);
            doc.text(`Timeframe: ${getDateFilterLabel()}${getActiveFiltersText()}`, 14, 53);

            let startY = 62;

            // Generate Content according to report type
            if (reportType === 'sales') {
                const cols = ['Date', 'Sale ID', 'Cashier', 'Payment Method', 'Items Count', 'Total (LKR)'];
                const rows = filteredSales.map(s => [
                    new Date(s.timestamp).toLocaleString(),
                    `#${new Date(s.timestamp).getTime().toString().slice(-6)}`,
                    s.cashier || adminUsername,
                    (s.paymentMethod || 'Cash').toUpperCase(),
                    s.items?.length || 0,
                    `LKR ${(parseFloat(s.total) || 0).toFixed(2)}`
                ]);

                autoTable(doc, {
                    startY,
                    head: [cols],
                    body: rows,
                    theme: 'striped',
                    headStyles: { fillColor: [37, 99, 235] }
                });

                const finalY = (doc.lastAutoTable?.finalY || startY) + 12;
                doc.setFontSize(12);
                doc.setFont("helvetica", "bold");
                doc.text(`TOTAL REVENUE: LKR ${totalSalesRevenue.toFixed(2)} (${filteredSales.length} Transactions)`, 14, finalY);

            } else if (reportType === 'pnl') {
                const pnlRows = [
                    ['Total Revenue / Sales', `LKR ${totalSalesRevenue.toFixed(2)}`],
                    ['Cost of Goods Sold (COGS)', `LKR ${totalCOGS.toFixed(2)}`],
                    ['Gross Profit', `LKR ${grossProfit.toFixed(2)}`],
                    ['Total Operating Expenses', `LKR ${totalExpensesAmount.toFixed(2)}`],
                    ['NET PROFIT / LOSS', `LKR ${netProfit.toFixed(2)}`]
                ];

                autoTable(doc, {
                    startY,
                    head: [['Financial Metric', 'Amount (LKR)']],
                    body: pnlRows,
                    theme: 'grid',
                    headStyles: { fillColor: [16, 185, 129] },
                    styles: { fontSize: 10, cellPadding: 4 }
                });

            } else if (reportType === 'expenses') {
                const cols = ['Date', 'Category', 'Payment Method', 'Description', 'Amount (LKR)'];
                const rows = filteredExpenses.map(e => [
                    new Date(e.timestamp || e.date).toLocaleDateString(),
                    e.category || 'Other',
                    (e.paymentMethod || 'Cash').toUpperCase(),
                    e.description || '-',
                    `LKR ${(parseFloat(e.amount) || 0).toFixed(2)}`
                ]);

                autoTable(doc, {
                    startY,
                    head: [cols],
                    body: rows,
                    theme: 'striped',
                    headStyles: { fillColor: [239, 68, 68] }
                });

                const finalY = (doc.lastAutoTable?.finalY || startY) + 12;
                doc.setFontSize(12);
                doc.setFont("helvetica", "bold");
                doc.text(`TOTAL EXPENSES: LKR ${totalExpensesAmount.toFixed(2)}`, 14, finalY);

            } else if (reportType === 'po') {
                const cols = ['Date', 'PO ID', 'Supplier', 'Status', 'Payment', 'Items', 'Total Cost (LKR)'];
                const rows = filteredPOs.map(po => [
                    new Date(po.timestamp).toLocaleDateString(),
                    `#${po.id}`,
                    po.supplierName || 'Unknown',
                    po.status.toUpperCase(),
                    (po.paymentStatus || 'Paid').toUpperCase(),
                    po.items?.map(it => `${it.name} (x${it.qty})`).join(', ') || '-',
                    `LKR ${(parseFloat(po.totalCost) || 0).toFixed(2)}`
                ]);

                autoTable(doc, {
                    startY,
                    head: [cols],
                    body: rows,
                    theme: 'striped',
                    headStyles: { fillColor: [147, 51, 234] }
                });

                const finalY = (doc.lastAutoTable?.finalY || startY) + 12;
                doc.setFontSize(12);
                doc.setFont("helvetica", "bold");
                doc.text(`TOTAL PURCHASE ORDERS VALUE: LKR ${totalPOsAmount.toFixed(2)}`, 14, finalY);

            } else if (reportType === 'stock') {
                const cols = ['Item Name', 'Category', 'Stock Level', 'Unit Cost', 'Valuation (LKR)'];
                const rows = [];
                
                const finishedGoods = (stockTypeFilter === 'all' || stockTypeFilter === 'finished')
                    ? products.filter(p => !p.isRawMaterial)
                    : [];
                if (finishedGoods.length > 0) {
                    rows.push([{ content: 'FINISHED GOODS (නිමි භාණ්ඩ)', colSpan: 5, styles: { fillColor: [219, 234, 254], fontStyle: 'bold' } }]);
                    finishedGoods.forEach(p => {
                        const qty = parseFloat(p.stock) || 0;
                        const cost = parseFloat(p.cost) || 0;
                        rows.push([
                            p.name,
                            'Finished Good',
                            `${qty} ${p.unit || 'units'}`,
                            `LKR ${cost.toFixed(2)}`,
                            `LKR ${(qty * cost).toFixed(2)}`
                        ]);
                    });
                }

                const rawMaterials = (stockTypeFilter === 'all' || stockTypeFilter === 'raw')
                    ? products.filter(p => p.isRawMaterial)
                    : [];
                if (rawMaterials.length > 0) {
                    rows.push([{ content: 'RAW MATERIALS (අමුද්‍රව්‍ය)', colSpan: 5, styles: { fillColor: [254, 243, 199], fontStyle: 'bold' } }]);
                    rawMaterials.forEach(p => {
                        const qty = parseFloat(p.stock) || 0;
                        const cost = parseFloat(p.cost) || 0;
                        rows.push([
                            p.name,
                            'Raw Material',
                            `${qty} ${p.unit || 'units'}`,
                            `LKR ${cost.toFixed(2)}`,
                            `LKR ${(qty * cost).toFixed(2)}`
                        ]);
                    });
                }

                autoTable(doc, {
                    startY,
                    head: [cols],
                    body: rows,
                    theme: 'striped',
                    headStyles: { fillColor: [79, 70, 229] }
                });

                const finalY = (doc.lastAutoTable?.finalY || startY) + 12;
                doc.setFontSize(12);
                doc.setFont("helvetica", "bold");
                doc.text(`TOTAL INVENTORY VALUATION: LKR ${stockValuation.totalValue.toFixed(2)}`, 14, finalY);

            } else if (reportType === 'wastage') {
                const cols = ['Date', 'Item', 'Action', 'Qty', 'Reason', 'Cost (LKR)'];
                const rows = filteredAdjustments.map(a => [
                    new Date(a.timestamp).toLocaleString(),
                    a.productName || 'Item',
                    a.action === 'add' ? 'RESTOCK (+)' : 'WASTAGE (-)',
                    `${a.qty} ${a.unit || 'units'}`,
                    a.reason || '-',
                    `LKR ${((parseFloat(a.qty) || 0) * (parseFloat(a.cost) || 0)).toFixed(2)}`
                ]);

                autoTable(doc, {
                    startY,
                    head: [cols],
                    body: rows,
                    theme: 'striped',
                    headStyles: { fillColor: [245, 158, 11] }
                });

                const finalY = (doc.lastAutoTable?.finalY || startY) + 12;
                doc.setFontSize(12);
                doc.setFont("helvetica", "bold");
                doc.text(`TOTAL WASTAGE COST: LKR ${wastageMetrics.wastageCost.toFixed(2)}`, 14, finalY);
            }

            const filename = `Business_Report_${reportType}_${new Date().toISOString().slice(0, 10)}.pdf`;
            saveAndShareFile(doc.output('blob'), filename);
            showToast('Success', 'PDF Report downloaded successfully!');
        } catch (e) {
            console.error("PDF Export error:", e);
            alert("Error exporting PDF: " + e.message);
        }
    };

    const exportExcel = () => {
        try {
            let dataRows = [];
            if (reportType === 'sales') {
                dataRows = filteredSales.map(s => ({
                    'Date & Time': new Date(s.timestamp).toLocaleString(),
                    'Cashier': s.cashier || adminUsername,
                    'Payment Method': (s.paymentMethod || 'Cash').toUpperCase(),
                    'Items Count': s.items?.length || 0,
                    'Total Amount (LKR)': parseFloat(s.total) || 0
                }));
            } else if (reportType === 'pnl') {
                dataRows = [
                    { 'Metric': 'Total Revenue', 'Amount (LKR)': totalSalesRevenue },
                    { 'Metric': 'COGS', 'Amount (LKR)': totalCOGS },
                    { 'Metric': 'Gross Profit', 'Amount (LKR)': grossProfit },
                    { 'Metric': 'Operating Expenses', 'Amount (LKR)': totalExpensesAmount },
                    { 'Metric': 'Net Profit', 'Amount (LKR)': netProfit }
                ];
            } else if (reportType === 'expenses') {
                dataRows = filteredExpenses.map(e => ({
                    'Date': new Date(e.timestamp || e.date).toLocaleDateString(),
                    'Category': e.category || 'Other',
                    'Payment Method': (e.paymentMethod || 'Cash').toUpperCase(),
                    'Description': e.description || '-',
                    'Amount (LKR)': parseFloat(e.amount) || 0
                }));
            } else if (reportType === 'po') {
                dataRows = filteredPOs.map(po => ({
                    'Date': new Date(po.timestamp).toLocaleDateString(),
                    'PO ID': po.id,
                    'Supplier': po.supplierName || 'Unknown',
                    'Status': po.status,
                    'Payment Status': po.paymentStatus || 'Paid',
                    'Total Cost (LKR)': parseFloat(po.totalCost) || 0
                }));
            } else if (reportType === 'stock') {
                const fgs = (stockTypeFilter === 'all' || stockTypeFilter === 'finished')
                    ? products.filter(p => !p.isRawMaterial).map(p => ({
                        'Item Name': p.name,
                        'Type': 'Finished Good',
                        'Stock Level': parseFloat(p.stock) || 0,
                        'Unit': p.unit || 'units',
                        'Unit Cost (LKR)': parseFloat(p.cost) || 0,
                        'Valuation (LKR)': (parseFloat(p.stock) || 0) * (parseFloat(p.cost) || 0)
                    }))
                    : [];
                const raws = (stockTypeFilter === 'all' || stockTypeFilter === 'raw')
                    ? products.filter(p => p.isRawMaterial).map(p => ({
                        'Item Name': p.name,
                        'Type': 'Raw Material',
                        'Stock Level': parseFloat(p.stock) || 0,
                        'Unit': p.unit || 'units',
                        'Unit Cost (LKR)': parseFloat(p.cost) || 0,
                        'Valuation (LKR)': (parseFloat(p.stock) || 0) * (parseFloat(p.cost) || 0)
                    }))
                    : [];
                dataRows = [...fgs, ...raws];
            } else if (reportType === 'wastage') {
                dataRows = filteredAdjustments.map(a => ({
                    'Date & Time': new Date(a.timestamp).toLocaleString(),
                    'Item': a.productName,
                    'Action': a.action,
                    'Qty': a.qty,
                    'Reason': a.reason,
                    'Cost (LKR)': (parseFloat(a.qty) || 0) * (parseFloat(a.cost) || 0)
                }));
            }

            const ws = XLSX.utils.json_to_sheet(dataRows);
            const wb = XLSX.utils.book_new();
            XLSX.utils.book_append_sheet(wb, ws, "Report");
            const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
            const blob = new Blob([wbout], { type: 'application/octet-stream' });
            const filename = `Report_${reportType}_${new Date().toISOString().slice(0, 10)}.xlsx`;
            saveAndShareFile(blob, filename);
            showToast('Success', 'Excel Report downloaded successfully!');
        } catch (e) {
            console.error("Excel Export error:", e);
            alert("Error exporting Excel: " + e.message);
        }
    };

    if (loading) {
        return (
            <div className="p-8 flex flex-col items-center justify-center min-h-[60vh]">
                <div className="w-12 h-12 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mb-4"></div>
                <p className="text-gray-500 font-bold">{t('loading')}</p>
            </div>
        );
    }

    return (
        <div className="p-4 md:p-8 max-w-7xl mx-auto space-y-6">
            {/* Header */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 bg-white p-6 rounded-3xl border border-gray-100 shadow-sm">
                <div className="flex items-center gap-4">
                    <div className="w-14 h-14 bg-blue-600/10 text-blue-600 rounded-2xl flex items-center justify-center shrink-0">
                        <FileBarChart size={30} />
                    </div>
                    <div>
                        <h1 className="text-2xl font-black text-gray-900">{t('reports') || 'Reports Hub'}</h1>
                        <p className="text-sm text-gray-500 font-medium">{t('reportsDesc') || 'Comprehensive Business Reports & Analytics'}</p>
                    </div>
                </div>
                <div className="flex items-center gap-3">
                    <button onClick={loadAllData} className="p-3 bg-gray-100 hover:bg-gray-200 text-gray-700 rounded-2xl transition-all" title="Refresh Data">
                        <RefreshCw size={18} />
                    </button>
                    <button onClick={() => setShowPreviewModal(true)} className="btn-premium px-6 py-3 text-white rounded-2xl flex items-center gap-2 font-bold shadow-lg shadow-blue-500/20 text-sm">
                        <Eye size={18} /> {t('previewAndPrint') || 'Preview & Print'}
                    </button>
                </div>
            </div>

            {/* Report Category Selector Tabs */}
            <div className="flex items-center gap-2 overflow-x-auto pb-2 scrollbar-none">
                <button
                    onClick={() => setReportType('sales')}
                    className={`px-5 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 shrink-0 transition-all ${
                        reportType === 'sales'
                            ? 'bg-blue-600 text-white shadow-lg shadow-blue-500/20'
                            : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
                    }`}
                >
                    <ShoppingCart size={18} /> {t('salesReport') || 'Sales & Revenue'}
                </button>
                <button
                    onClick={() => setReportType('pnl')}
                    className={`px-5 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 shrink-0 transition-all ${
                        reportType === 'pnl'
                            ? 'bg-emerald-600 text-white shadow-lg shadow-emerald-500/20'
                            : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
                    }`}
                >
                    <TrendingUp size={18} /> {t('pnlReport') || 'Profit & Loss'}
                </button>
                <button
                    onClick={() => setReportType('expenses')}
                    className={`px-5 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 shrink-0 transition-all ${
                        reportType === 'expenses'
                            ? 'bg-rose-600 text-white shadow-lg shadow-rose-500/20'
                            : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
                    }`}
                >
                    <Briefcase size={18} /> {t('expensesReport') || 'Expenses'}
                </button>
                <button
                    onClick={() => setReportType('po')}
                    className={`px-5 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 shrink-0 transition-all ${
                        reportType === 'po'
                            ? 'bg-purple-600 text-white shadow-lg shadow-purple-500/20'
                            : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
                    }`}
                >
                    <Truck size={18} /> {t('poReport') || 'Purchase Orders'}
                </button>
                <button
                    onClick={() => setReportType('stock')}
                    className={`px-5 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 shrink-0 transition-all ${
                        reportType === 'stock'
                            ? 'bg-indigo-600 text-white shadow-lg shadow-indigo-500/20'
                            : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
                    }`}
                >
                    <Package size={18} /> {t('stockReport') || 'Stock Valuation'}
                </button>
                <button
                    onClick={() => setReportType('wastage')}
                    className={`px-5 py-3 rounded-2xl font-bold text-sm flex items-center gap-2 shrink-0 transition-all ${
                        reportType === 'wastage'
                            ? 'bg-amber-600 text-white shadow-lg shadow-amber-500/20'
                            : 'bg-white text-gray-600 hover:bg-gray-50 border border-gray-100'
                    }`}
                >
                    <AlertTriangle size={18} /> {t('wastageReport') || 'Wastage & Adjustments'}
                </button>
            </div>

            {/* Date Filter Bar */}
            <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm space-y-4">
                <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
                    <div className="flex items-center gap-2">
                        <Filter size={18} className="text-gray-400" />
                        <span className="font-bold text-gray-700 text-sm">Timeframe Filter:</span>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {[
                            { id: 'today', label: 'Today' },
                            { id: 'yesterday', label: 'Yesterday' },
                            { id: 'thisWeek', label: 'This Week' },
                            { id: 'thisMonth', label: 'This Month' },
                            { id: 'lastMonth', label: 'Last Month' },
                            { id: 'thisYear', label: 'This Year' },
                            { id: 'all', label: 'All Time' },
                            { id: 'custom', label: 'Custom Range' }
                        ].map(f => (
                            <button
                                key={f.id}
                                onClick={() => setDateFilter(f.id)}
                                className={`px-4 py-2 rounded-xl text-xs font-bold transition-all ${
                                    dateFilter === f.id
                                        ? 'bg-gray-900 text-white'
                                        : 'bg-gray-100 text-gray-600 hover:bg-gray-200'
                                }`}
                            >
                                {f.label}
                            </button>
                        ))}
                    </div>
                </div>

                {dateFilter === 'custom' && (
                    <div className="flex flex-wrap items-center gap-4 pt-3 border-t border-gray-100">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500">From:</span>
                            <input
                                type="date"
                                value={startDate}
                                onChange={(e) => setStartDate(e.target.value)}
                                className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500">To:</span>
                            <input
                                type="date"
                                value={endDate}
                                onChange={(e) => setEndDate(e.target.value)}
                                className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none"
                            />
                        </div>
                    </div>
                )}

                {(reportType === 'sales' || reportType === 'pnl') && (
                    <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-gray-100">
                        {cashierNames.length > 1 && (
                            <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-gray-500">Filter by Cashier:</span>
                                <select
                                    value={cashierFilter}
                                    onChange={(e) => setCashierFilter(e.target.value)}
                                    className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none bg-white min-w-[160px]"
                                >
                                    {cashierNames.map(name => (
                                        <option key={name} value={name}>
                                            {name === 'all' ? 'All Cashiers' : name}
                                        </option>
                                    ))}
                                </select>
                            </div>
                        )}
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500">Payment Method:</span>
                            <select
                                value={paymentMethodFilter}
                                onChange={(e) => setPaymentMethodFilter(e.target.value)}
                                className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none bg-white min-w-[160px]"
                            >
                                <option value="all">All Methods</option>
                                <option value="cash">Cash</option>
                                <option value="card">Card</option>
                                <option value="credit">Credit / Debtors</option>
                            </select>
                        </div>
                    </div>
                )}

                {reportType === 'expenses' && (
                    <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-gray-100">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500">Expense Category:</span>
                            <select
                                value={expenseCategoryFilter}
                                onChange={(e) => setExpenseCategoryFilter(e.target.value)}
                                className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none bg-white min-w-[160px]"
                            >
                                {expenseCategories.map(cat => (
                                    <option key={cat} value={cat}>
                                        {cat === 'all' ? 'All Categories' : cat}
                                    </option>
                                ))}
                            </select>
                        </div>
                    </div>
                )}

                {reportType === 'stock' && (
                    <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-gray-100">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500">Stock Type:</span>
                            <select
                                value={stockTypeFilter}
                                onChange={(e) => setStockTypeFilter(e.target.value)}
                                className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none bg-white min-w-[160px]"
                            >
                                <option value="all">All Items</option>
                                <option value="finished">Finished Goods</option>
                                <option value="raw">Raw Materials</option>
                            </select>
                        </div>
                    </div>
                )}

                {reportType === 'po' && (
                    <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-gray-100">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500">{t('poStatus') || 'PO Status'}:</span>
                            <select
                                value={poStatusFilter}
                                onChange={(e) => setPoStatusFilter(e.target.value)}
                                className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none bg-white min-w-[140px]"
                            >
                                <option value="all">{t('allStatuses') || 'All Statuses'}</option>
                                <option value="Pending">{t('pending') || 'Pending'}</option>
                                <option value="Received">{t('received') || 'Received'}</option>
                            </select>
                        </div>
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500">{t('paymentStatus') || 'Payment Status'}:</span>
                            <select
                                value={poPaymentFilter}
                                onChange={(e) => setPoPaymentFilter(e.target.value)}
                                className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none bg-white min-w-[140px]"
                            >
                                <option value="all">{t('allPayments') || 'All Payments'}</option>
                                <option value="Paid">{t('paid') || 'Paid (Immediate)'}</option>
                                <option value="Credit">{t('onCredit') || 'Credit (Outstanding)'}</option>
                            </select>
                        </div>
                    </div>
                )}

                {reportType === 'wastage' && (
                    <div className="flex flex-wrap items-center gap-6 pt-3 border-t border-gray-100">
                        <div className="flex items-center gap-2">
                            <span className="text-xs font-bold text-gray-500">Action Type:</span>
                            <select
                                value={wastageFilter}
                                onChange={(e) => setWastageFilter(e.target.value)}
                                className="px-3 py-1.5 border border-gray-200 rounded-xl text-xs font-medium focus:ring-2 focus:ring-blue-500 outline-none bg-white min-w-[160px]"
                            >
                                <option value="all">All Adjustments</option>
                                <option value="wastage">Wastage Only (Removals)</option>
                                <option value="adjustment">Adjustments Only (Additions)</option>
                            </select>
                        </div>
                    </div>
                )}
            </div>

            {/* Summary KPI Cards Grid */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
                {reportType === 'sales' && (
                    <>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Total Revenue</p>
                            <h3 className="text-2xl font-black text-blue-600 mt-1">{formatCompactCurrency(totalSalesRevenue)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Total Orders</p>
                            <h3 className="text-2xl font-black text-gray-800 mt-1">{filteredSales.length}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Est. Cost of Goods</p>
                            <h3 className="text-2xl font-black text-amber-600 mt-1">{formatCompactCurrency(totalCOGS)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Gross Margin</p>
                            <h3 className="text-2xl font-black text-emerald-600 mt-1">{formatCompactCurrency(grossProfit)}</h3>
                        </div>
                    </>
                )}

                {reportType === 'pnl' && (
                    <>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Revenue</p>
                            <h3 className="text-2xl font-black text-blue-600 mt-1">{formatCompactCurrency(totalSalesRevenue)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Gross Profit</p>
                            <h3 className="text-2xl font-black text-emerald-600 mt-1">{formatCompactCurrency(grossProfit)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Total Expenses</p>
                            <h3 className="text-2xl font-black text-rose-600 mt-1">{formatCompactCurrency(totalExpensesAmount)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Net Profit</p>
                            <h3 className={`text-2xl font-black mt-1 ${netProfit >= 0 ? 'text-emerald-600' : 'text-rose-600'}`}>
                                {formatCompactCurrency(netProfit)}
                            </h3>
                        </div>
                    </>
                )}

                {reportType === 'expenses' && (
                    <>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Total Expenses</p>
                            <h3 className="text-2xl font-black text-rose-600 mt-1">{formatCompactCurrency(totalExpensesAmount)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Records Count</p>
                            <h3 className="text-2xl font-black text-gray-800 mt-1">{filteredExpenses.length}</h3>
                        </div>
                    </>
                )}

                {reportType === 'po' && (
                    <>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Total PO Value</p>
                            <h3 className="text-2xl font-black text-purple-600 mt-1">{formatCompactCurrency(totalPOsAmount)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Total POs</p>
                            <h3 className="text-2xl font-black text-gray-800 mt-1">{filteredPOs.length}</h3>
                        </div>
                    </>
                )}

                {reportType === 'stock' && (
                    <>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Total Inventory Value</p>
                            <h3 className="text-2xl font-black text-indigo-600 mt-1">{formatCompactCurrency(stockValuation.totalValue)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Finished Goods Value</p>
                            <h3 className="text-2xl font-black text-blue-600 mt-1">{formatCompactCurrency(stockValuation.fgValue)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Raw Materials Value</p>
                            <h3 className="text-2xl font-black text-amber-600 mt-1">{formatCompactCurrency(stockValuation.rawValue)}</h3>
                        </div>
                    </>
                )}

                {reportType === 'wastage' && (
                    <>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Wastage Cost</p>
                            <h3 className="text-2xl font-black text-amber-600 mt-1">{formatCompactCurrency(wastageMetrics.wastageCost)}</h3>
                        </div>
                        <div className="bg-white p-5 rounded-3xl border border-gray-100 shadow-sm">
                            <p className="text-xs font-bold text-gray-400 uppercase">Removals Count</p>
                            <h3 className="text-2xl font-black text-gray-800 mt-1">{wastageMetrics.removalsCount}</h3>
                        </div>
                    </>
                )}
            </div>

            {/* Table Display */}
            <div className="bg-white rounded-3xl border border-gray-100 shadow-sm overflow-hidden">
                <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50/50">
                    <h3 className="font-bold text-gray-800 text-sm">Detailed Data Table<span className="text-blue-600 ml-2 font-medium">{getActiveFiltersText()}</span></h3>
                    <div className="flex items-center gap-2">
                        <button onClick={exportPDF} className="px-4 py-2 bg-rose-50 text-rose-700 border border-rose-200 font-bold rounded-xl hover:bg-rose-100 transition-all text-xs flex items-center gap-1.5">
                            <Download size={14} /> PDF
                        </button>
                        <button onClick={exportExcel} className="px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold rounded-xl hover:bg-emerald-100 transition-all text-xs flex items-center gap-1.5">
                            <FileSpreadsheet size={14} /> Excel
                        </button>
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left border-collapse text-xs">
                        <thead>
                            <tr className="bg-gray-50 text-gray-400 font-bold border-b border-gray-100 uppercase">
                                {reportType === 'sales' && (
                                    <>
                                        <th className="p-4">Date & Time</th>
                                        <th className="p-4">Order ID</th>
                                        <th className="p-4">Cashier</th>
                                        <th className="p-4">Payment</th>
                                        <th className="p-4">Items</th>
                                        <th className="p-4 text-right">Total Amount</th>
                                    </>
                                )}
                                {reportType === 'pnl' && (
                                    <>
                                        <th className="p-4">Statement Line</th>
                                        <th className="p-4 text-right">Amount (LKR)</th>
                                    </>
                                )}
                                {reportType === 'expenses' && (
                                    <>
                                        <th className="p-4">Date</th>
                                        <th className="p-4">Category</th>
                                        <th className="p-4">Payment Method</th>
                                        <th className="p-4">Description</th>
                                        <th className="p-4 text-right">Amount</th>
                                    </>
                                )}
                                {reportType === 'po' && (
                                    <>
                                        <th className="p-4">Date</th>
                                        <th className="p-4">PO ID</th>
                                        <th className="p-4">Supplier</th>
                                        <th className="p-4">Status</th>
                                        <th className="p-4">Payment</th>
                                        <th className="p-4 text-right">Total Cost</th>
                                    </>
                                )}
                                {reportType === 'stock' && (
                                    <>
                                        <th className="p-4">Item Name</th>
                                        <th className="p-4">Category</th>
                                        <th className="p-4">Stock Level</th>
                                        <th className="p-4">Unit Cost</th>
                                        <th className="p-4 text-right">Valuation</th>
                                    </>
                                )}
                                {reportType === 'wastage' && (
                                    <>
                                        <th className="p-4">Date & Time</th>
                                        <th className="p-4">Item</th>
                                        <th className="p-4">Action</th>
                                        <th className="p-4">Qty</th>
                                        <th className="p-4">Reason</th>
                                        <th className="p-4 text-right">Valuation</th>
                                    </>
                                )}
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100 font-medium text-gray-700">
                            {reportType === 'sales' && filteredSales.map((s, idx) => (
                                <tr key={idx} className="hover:bg-gray-50/50">
                                    <td className="p-4">{new Date(s.timestamp).toLocaleString()}</td>
                                    <td className="p-4 font-mono font-bold">#{new Date(s.timestamp).getTime().toString().slice(-6)}</td>
                                    <td className="p-4 font-semibold text-gray-600">{s.cashier || adminUsername}</td>
                                    <td className="p-4 uppercase">{s.paymentMethod || 'Cash'}</td>
                                    <td className="p-4">{s.items?.length || 0} items</td>
                                    <td className="p-4 text-right font-bold text-gray-900">Rs {(parseFloat(s.total) || 0).toFixed(2)}</td>
                                </tr>
                            ))}

                            {reportType === 'pnl' && (
                                <>
                                    <tr className="hover:bg-gray-50/50">
                                        <td className="p-4 font-bold text-blue-600">Total Sales Revenue</td>
                                        <td className="p-4 text-right font-bold text-blue-600">Rs {totalSalesRevenue.toFixed(2)}</td>
                                    </tr>
                                    <tr className="hover:bg-gray-50/50">
                                        <td className="p-4 font-bold text-amber-600">Cost of Goods Sold (COGS)</td>
                                        <td className="p-4 text-right font-bold text-amber-600">Rs {totalCOGS.toFixed(2)}</td>
                                    </tr>
                                    <tr className="hover:bg-gray-50/50 bg-gray-50">
                                        <td className="p-4 font-bold text-gray-900">Gross Profit</td>
                                        <td className="p-4 text-right font-bold text-gray-900">Rs {grossProfit.toFixed(2)}</td>
                                    </tr>
                                    <tr className="hover:bg-gray-50/50">
                                        <td className="p-4 font-bold text-rose-600">Operating Expenses</td>
                                        <td className="p-4 text-right font-bold text-rose-600">Rs {totalExpensesAmount.toFixed(2)}</td>
                                    </tr>
                                    <tr className="hover:bg-gray-50/50 bg-blue-50/30">
                                        <td className="p-4 font-extrabold text-base text-emerald-700">NET PROFIT</td>
                                        <td className="p-4 text-right font-extrabold text-base text-emerald-700">Rs {netProfit.toFixed(2)}</td>
                                    </tr>
                                </>
                            )}

                            {reportType === 'expenses' && filteredExpenses.map((e, idx) => (
                                <tr key={idx} className="hover:bg-gray-50/50">
                                    <td className="p-4">{new Date(e.timestamp || e.date).toLocaleDateString()}</td>
                                    <td className="p-4 font-bold">{e.category || 'Other'}</td>
                                    <td className="p-4 uppercase">{e.paymentMethod || 'Cash'}</td>
                                    <td className="p-4">{e.description || '-'}</td>
                                    <td className="p-4 text-right font-bold text-rose-600">Rs {(parseFloat(e.amount) || 0).toFixed(2)}</td>
                                </tr>
                            ))}

                            {reportType === 'po' && filteredPOs.map((po, idx) => (
                                <tr key={idx} className="hover:bg-gray-50/50">
                                    <td className="p-4">{new Date(po.timestamp).toLocaleDateString()}</td>
                                    <td className="p-4 font-mono font-bold">#{po.id}</td>
                                    <td className="p-4 font-bold">{po.supplierName || 'Unknown'}</td>
                                    <td className="p-4">
                                        <span className={`px-2 py-1 rounded-md font-bold text-[10px] ${
                                            po.status === 'Received' ? 'bg-green-100 text-green-700' : 'bg-amber-100 text-amber-700'
                                        }`}>
                                            {po.status}
                                        </span>
                                    </td>
                                    <td className="p-4">
                                        <span className={`px-2 py-1 rounded-md font-bold text-[10px] ${
                                            (po.paymentStatus || 'Paid') === 'Paid' ? 'bg-emerald-100 text-emerald-700' : 'bg-red-100 text-red-700'
                                        }`}>
                                            {po.paymentStatus || 'Paid'}
                                        </span>
                                    </td>
                                    <td className="p-4 text-right font-bold text-gray-900">Rs {(parseFloat(po.totalCost) || 0).toFixed(2)}</td>
                                </tr>
                            ))}

                            {reportType === 'stock' && (
                                <>
                                    {/* Finished Goods Header */}
                                    {(stockTypeFilter === 'all' || stockTypeFilter === 'finished') && (
                                        <>
                                            <tr className="bg-blue-50/30 font-bold"><td colSpan="5" className="p-3 text-blue-800">Finished Goods (නිමි භාණ්ඩ)</td></tr>
                                            {products.filter(p => !p.isRawMaterial).map((p, idx) => (
                                                <tr key={`fg-${idx}`} className="hover:bg-gray-50/50">
                                                    <td className="p-4 pl-6 font-bold">{p.name}</td>
                                                    <td className="p-4">Finished Good</td>
                                                    <td className="p-4 font-mono">{p.stock} {p.unit || 'units'}</td>
                                                    <td className="p-4 font-mono">Rs {(parseFloat(p.cost) || 0).toFixed(2)}</td>
                                                    <td className="p-4 text-right font-bold text-indigo-600">Rs {((parseFloat(p.stock) || 0) * (parseFloat(p.cost) || 0)).toFixed(2)}</td>
                                                </tr>
                                            ))}
                                        </>
                                    )}
                                    {/* Raw Materials Header */}
                                    {(stockTypeFilter === 'all' || stockTypeFilter === 'raw') && (
                                        <>
                                            <tr className="bg-amber-50/30 font-bold"><td colSpan="5" className="p-3 text-amber-800">Raw Materials (අමුද්‍රව්‍ය)</td></tr>
                                            {products.filter(p => p.isRawMaterial).map((p, idx) => (
                                                <tr key={`raw-${idx}`} className="hover:bg-gray-50/50">
                                                    <td className="p-4 pl-6 font-bold">{p.name}</td>
                                                    <td className="p-4">Raw Material</td>
                                                    <td className="p-4 font-mono">{p.stock} {p.unit || 'units'}</td>
                                                    <td className="p-4 font-mono">Rs {(parseFloat(p.cost) || 0).toFixed(2)}</td>
                                                    <td className="p-4 text-right font-bold text-indigo-600">Rs {((parseFloat(p.stock) || 0) * (parseFloat(p.cost) || 0)).toFixed(2)}</td>
                                                </tr>
                                            ))}
                                        </>
                                    )}
                                </>
                            )}

                            {reportType === 'wastage' && filteredAdjustments.map((a, idx) => (
                                <tr key={idx} className="hover:bg-gray-50/50">
                                    <td className="p-4">{new Date(a.timestamp).toLocaleString()}</td>
                                    <td className="p-4 font-bold">{a.productName}</td>
                                    <td className="p-4"><span className={`px-2 py-1 rounded font-bold text-[10px] ${a.action === 'add' ? 'bg-emerald-100 text-emerald-700' : 'bg-amber-100 text-amber-700'}`}>{a.action.toUpperCase()}</span></td>
                                    <td className="p-4 font-mono">{a.qty} {a.unit || 'units'}</td>
                                    <td className="p-4">{a.reason || '-'}</td>
                                    <td className="p-4 text-right font-bold">Rs {((parseFloat(a.qty) || 0) * (parseFloat(a.cost) || 0)).toFixed(2)}</td>
                                </tr>
                            ))}
                        </tbody>
                    </table>
                </div>
            </div>

            {/* Print Preview Modal */}
            {showPreviewModal && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[2000] flex items-center justify-center p-4 no-print">
                    <div className="bg-white rounded-3xl w-full max-w-5xl overflow-hidden shadow-2xl flex flex-col h-[90vh]">
                        {/* Header */}
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-gray-800 flex items-center gap-2">
                                <Eye size={18} className="text-blue-600" /> Report Document Print Preview
                            </h3>
                            <button onClick={() => setShowPreviewModal(false)} className="text-gray-400 hover:text-red-500">
                                <X size={24} />
                            </button>
                        </div>

                        {/* Document Content */}
                        <div className="flex-1 overflow-y-auto p-8 bg-gray-100 custom-scrollbar">
                            <div className="w-full max-w-[210mm] mx-auto bg-white p-8 shadow-lg rounded-xl text-black font-sans printable-area text-xs space-y-6 h-auto min-h-fit">
                                {/* Branding */}
                                <div className="flex justify-between items-start border-b border-gray-300 pb-4">
                                    <div>
                                        <h1 className="text-2xl font-black uppercase text-gray-900">{businessProfile?.name || 'SmartBIZ 360'}</h1>
                                        <p className="text-gray-600">{businessProfile?.address || 'Sri Lanka'}</p>
                                        <p className="text-gray-600">Tel: {businessProfile?.phone1 || ''}</p>
                                    </div>
                                    <img src={businessProfile?.logo || defaultLogo} alt="Logo" className="h-12 object-contain" />
                                </div>

                                {/* Report Header */}
                                <div>
                                    <h2 className="text-lg font-black uppercase text-gray-800">
                                        {reportType === 'sales' && 'SALES & REVENUE REPORT'}
                                        {reportType === 'pnl' && 'PROFIT & LOSS (PnL) STATEMENT'}
                                        {reportType === 'expenses' && 'EXPENSES REPORT'}
                                        {reportType === 'po' && 'PURCHASE ORDERS REPORT'}
                                        {reportType === 'stock' && 'STOCK & INVENTORY VALUATION REPORT'}
                                        {reportType === 'wastage' && 'WASTAGE & ADJUSTMENTS REPORT'}
                                    </h2>
                                    <div className="flex justify-between text-gray-500 text-[11px] mt-1">
                                        <span>Timeframe: <b>{getDateFilterLabel()}</b><span className="text-blue-600 font-bold ml-2">{getActiveFiltersText()}</span></span>
                                        <span>Generated: {new Date().toLocaleString()}</span>
                                    </div>
                                </div>

                                {/* Document Table Preview */}
                                <table className="w-full text-left border-collapse text-[11px]">
                                    <thead>
                                        <tr className="bg-gray-100 border-b border-gray-400 font-bold uppercase">
                                            {reportType === 'sales' && (
                                                <>
                                                    <th className="p-2">Date</th>
                                                    <th className="p-2">Order</th>
                                                    <th className="p-2">Cashier</th>
                                                    <th className="p-2">Payment</th>
                                                    <th className="p-2 text-right">Amount (LKR)</th>
                                                </>
                                            )}
                                            {reportType === 'pnl' && (
                                                <>
                                                    <th className="p-2">Statement Line</th>
                                                    <th className="p-2 text-right">Amount (LKR)</th>
                                                </>
                                            )}
                                            {reportType === 'expenses' && (
                                                <>
                                                    <th className="p-2">Date</th>
                                                    <th className="p-2">Category</th>
                                                    <th className="p-2">Desc</th>
                                                    <th className="p-2 text-right">Amount</th>
                                                </>
                                            )}
                                            {reportType === 'po' && (
                                                <>
                                                    <th className="p-2">Date</th>
                                                    <th className="p-2">Supplier</th>
                                                    <th className="p-2">Status</th>
                                                    <th className="p-2">Payment</th>
                                                    <th className="p-2 text-right">Total</th>
                                                </>
                                            )}
                                            {reportType === 'stock' && (
                                                <>
                                                    <th className="p-2">Item Name</th>
                                                    <th className="p-2">Category</th>
                                                    <th className="p-2">Stock Level</th>
                                                    <th className="p-2">Unit Cost</th>
                                                    <th className="p-2 text-right">Valuation (LKR)</th>
                                                </>
                                            )}
                                            {reportType === 'wastage' && (
                                                <>
                                                    <th className="p-2">Date & Time</th>
                                                    <th className="p-2">Item</th>
                                                    <th className="p-2">Action</th>
                                                    <th className="p-2">Qty</th>
                                                    <th className="p-2 text-right">Valuation (LKR)</th>
                                                </>
                                            )}
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-200">
                                        {reportType === 'sales' && filteredSales.map((s, idx) => (
                                            <tr key={idx}>
                                                <td className="p-2">{new Date(s.timestamp).toLocaleDateString()}</td>
                                                <td className="p-2">#{new Date(s.timestamp).getTime().toString().slice(-6)}</td>
                                                <td className="p-2">{s.cashier || adminUsername}</td>
                                                <td className="p-2">{s.paymentMethod || 'Cash'}</td>
                                                <td className="p-2 text-right font-bold">Rs {(parseFloat(s.total) || 0).toFixed(2)}</td>
                                            </tr>
                                        ))}

                                        {reportType === 'pnl' && (
                                            <>
                                                <tr><td className="p-2 font-bold">Revenue</td><td className="p-2 text-right font-bold">Rs {totalSalesRevenue.toFixed(2)}</td></tr>
                                                <tr><td className="p-2 font-bold">COGS</td><td className="p-2 text-right font-bold">Rs {totalCOGS.toFixed(2)}</td></tr>
                                                <tr className="bg-gray-50"><td className="p-2 font-bold">Gross Profit</td><td className="p-2 text-right font-bold">Rs {grossProfit.toFixed(2)}</td></tr>
                                                <tr><td className="p-2 font-bold">Expenses</td><td className="p-2 text-right font-bold">Rs {totalExpensesAmount.toFixed(2)}</td></tr>
                                                <tr className="bg-blue-50 font-black"><td className="p-2">NET PROFIT</td><td className="p-2 text-right">Rs {netProfit.toFixed(2)}</td></tr>
                                            </>
                                        )}

                                        {reportType === 'expenses' && filteredExpenses.map((e, idx) => (
                                            <tr key={idx}>
                                                <td className="p-2">{new Date(e.timestamp || e.date).toLocaleDateString()}</td>
                                                <td className="p-2 font-bold">{e.category || 'Other'}</td>
                                                <td className="p-2">{e.description || '-'}</td>
                                                <td className="p-2 text-right font-bold text-rose-600">Rs {(parseFloat(e.amount) || 0).toFixed(2)}</td>
                                            </tr>
                                        ))}

                                        {reportType === 'po' && filteredPOs.map((po, idx) => (
                                            <tr key={idx}>
                                                <td className="p-2">{new Date(po.timestamp).toLocaleDateString()}</td>
                                                <td className="p-2">{po.supplierName || 'Unknown'}</td>
                                                <td className="p-2"><span className="uppercase text-[9px] font-bold">{po.status}</span></td>
                                                <td className="p-2"><span className="uppercase text-[9px] font-bold">{po.paymentStatus || 'Paid'}</span></td>
                                                <td className="p-2 text-right font-bold">Rs {(parseFloat(po.totalCost) || 0).toFixed(2)}</td>
                                            </tr>
                                        ))}

                                        {reportType === 'stock' && (
                                            <>
                                                {/* Finished Goods Header */}
                                                {(stockTypeFilter === 'all' || stockTypeFilter === 'finished') && (
                                                    <>
                                                        <tr className="bg-blue-50/50 font-bold"><td colSpan="5" className="p-2 text-blue-800">Finished Goods (නිමි භාණ්ඩ)</td></tr>
                                                        {products.filter(p => !p.isRawMaterial).map((p, idx) => (
                                                            <tr key={`preview-fg-${idx}`}>
                                                                <td className="p-2 pl-4 font-bold">{p.name}</td>
                                                                <td className="p-2">Finished Good</td>
                                                                <td className="p-2">{p.stock} {p.unit || 'units'}</td>
                                                                <td className="p-2">Rs {(parseFloat(p.cost) || 0).toFixed(2)}</td>
                                                                <td className="p-2 text-right font-bold">Rs {((parseFloat(p.stock) || 0) * (parseFloat(p.cost) || 0)).toFixed(2)}</td>
                                                            </tr>
                                                        ))}
                                                    </>
                                                )}
                                                {/* Raw Materials Header */}
                                                {(stockTypeFilter === 'all' || stockTypeFilter === 'raw') && (
                                                    <>
                                                        <tr className="bg-amber-50/50 font-bold"><td colSpan="5" className="p-2 text-amber-800">Raw Materials (අමුද්‍රව්‍ය)</td></tr>
                                                        {products.filter(p => p.isRawMaterial).map((p, idx) => (
                                                            <tr key={`preview-raw-${idx}`}>
                                                                <td className="p-2 pl-4 font-bold">{p.name}</td>
                                                                <td className="p-2">Raw Material</td>
                                                                <td className="p-2">{p.stock} {p.unit || 'units'}</td>
                                                                <td className="p-2">Rs {(parseFloat(p.cost) || 0).toFixed(2)}</td>
                                                                <td className="p-2 text-right font-bold">Rs {((parseFloat(p.stock) || 0) * (parseFloat(p.cost) || 0)).toFixed(2)}</td>
                                                            </tr>
                                                        ))}
                                                    </>
                                                )}
                                            </>
                                        )}

                                        {reportType === 'wastage' && filteredAdjustments.map((a, idx) => (
                                            <tr key={idx}>
                                                <td className="p-2">{new Date(a.timestamp).toLocaleDateString()}</td>
                                                <td className="p-2 font-bold">{a.productName}</td>
                                                <td className="p-2 font-bold">{a.action.toUpperCase()}</td>
                                                <td className="p-2">{a.qty} {a.unit || 'units'}</td>
                                                <td className="p-2 text-right font-bold">Rs {((parseFloat(a.qty) || 0) * (parseFloat(a.cost) || 0)).toFixed(2)}</td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>

                                <div className="border-t border-gray-300 pt-4 text-right text-xs font-bold">
                                    Report Total: Rs {
                                        reportType === 'sales' ? totalSalesRevenue.toFixed(2) :
                                        reportType === 'pnl' ? netProfit.toFixed(2) :
                                        reportType === 'expenses' ? totalExpensesAmount.toFixed(2) :
                                        reportType === 'po' ? totalPOsAmount.toFixed(2) :
                                        reportType === 'stock' ? stockValuation.totalValue.toFixed(2) :
                                        wastageMetrics.wastageCost.toFixed(2)
                                    }
                                </div>
                            </div>
                        </div>

                        {/* Footer Controls */}
                        <div className="p-4 border-t border-gray-100 flex justify-between items-center bg-white shrink-0">
                            <button onClick={() => setShowPreviewModal(false)} className="px-5 py-2.5 text-gray-600 font-bold hover:bg-gray-100 rounded-xl transition-colors text-sm">
                                {t('close')}
                            </button>
                            <div className="flex items-center gap-3">
                                <button onClick={exportPDF} className="px-5 py-2.5 bg-rose-50 text-rose-700 border border-rose-200 font-bold rounded-xl hover:bg-rose-100 transition-all text-sm flex items-center gap-2">
                                    <Download size={16} /> PDF
                                </button>
                                <button onClick={exportExcel} className="px-5 py-2.5 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold rounded-xl hover:bg-emerald-100 transition-all text-sm flex items-center gap-2">
                                    <FileSpreadsheet size={16} /> Excel
                                </button>
                                <button onClick={() => printReceipt()} className="btn-premium px-6 py-2.5 text-white rounded-xl flex items-center gap-2 font-bold shadow-lg shadow-blue-500/20 text-sm">
                                    <Printer size={16} /> {t('print') || 'Print'}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Reports;
