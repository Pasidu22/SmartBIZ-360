import React, { useEffect, useState, useMemo, useRef } from 'react';
import * as db from '../services/db';
import {
    Package, ShoppingBag, TrendingUp, TrendingDown, AlertTriangle,
    ArrowUpRight, ArrowDownRight, Clock
} from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { formatCurrency, formatCompactCurrency, getDynamicFontSize } from '../utils/formatters';
import LkrIcon from '../components/LkrIcon';
import {
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer
} from 'recharts';

const StatCard = ({ title, value, subValue, icon, color, trend }) => {
    const fontSizeClass = getDynamicFontSize(value);

    return (
        <div className="bg-white p-5 rounded-xl shadow-sm border border-gray-100 flex items-center gap-3 hover:shadow-md transition-shadow group overflow-hidden">
            <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold text-gray-500 mb-1 truncate uppercase tracking-wider">{title}</p>
                <div className="flex items-baseline gap-1">
                    <h3 className={`font-bold text-gray-800 transition-all whitespace-nowrap overflow-hidden text-ellipsis leading-tight ${fontSizeClass}`}>
                        {value}
                    </h3>
                </div>
                {subValue && <p className={`text-[10px] mt-1 truncate font-medium ${trend === 'up' ? 'text-green-500' : 'text-gray-400'}`}>{subValue}</p>}
            </div>
            <div className={`p-3 rounded-xl flex-shrink-0 ${color}`}>
                {icon}
            </div>
        </div>
    );
};

const Dashboard = () => {
    const { t } = useLanguage();
    const [timeFilter, setTimeFilter] = useState('monthly'); // 'daily', 'weekly', 'monthly', 'yearly'
    const filterRef = useRef('daily');
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({
        revenue: 0,
        cogs: 0,
        expenses: 0,
        netProfit: 0,
        lowStockCount: 0
    });
    const [allData, setAllData] = useState({ products: [], sales: [], expenses: [] });
    const [recentSales, setRecentSales] = useState([]);
    const [topProducts, setTopProducts] = useState([]);
    const [salesTrend, setSalesTrend] = useState([]);
    const [lowStockItems, setLowStockItems] = useState([]);

    const fetchData = async (currentFilter) => {
        try {
            const products = await db.getProducts();
            const sales = await db.getSales();
            const expenses = await db.getExpenses();

            setAllData({ products, sales, expenses });
            processDashboardData(products, sales, expenses, currentFilter || filterRef.current);
        } catch (error) {
            console.error("Failed to fetch dashboard data", error);
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        const initDashboard = async () => {
            const savedFilter = await db.getSettings('dashboard_filter');
            if (savedFilter) {
                setTimeFilter(savedFilter);
                filterRef.current = savedFilter;
                fetchData(savedFilter);
            } else {
                fetchData('monthly');
            }
        };

        initDashboard();

        // Listen for database changes (from sync or local)
        const handleDbChange = () => {
            console.log("Re-fetching dashboard data due to DB change...");
            // Pass current filter to prevent reset on re-fetch
            fetchData();
        };

        window.addEventListener('db-change', handleDbChange);
        return () => window.removeEventListener('db-change', handleDbChange);
    }, []);

    useEffect(() => {
        filterRef.current = timeFilter;
        if (!loading) {
            processDashboardData(allData.products, allData.sales, allData.expenses, timeFilter);
            // Save preference to DB
            db.saveSettings('dashboard_filter', timeFilter);
        }
    }, [timeFilter]);

    const processDashboardData = (products, sales, expenses, filter) => {
        const now = new Date();
        const todayStr = now.toISOString().slice(0, 7) + '-' + String(now.getDate()).padStart(2, '0'); // Localized date string might be better but let's be consistent
        // Simple YYYY-MM-DD
        const getYYYYMMDD = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        const currentToday = getYYYYMMDD(now);
        const currentMonth = currentToday.slice(0, 7);
        const currentYear = currentToday.slice(0, 4);

        // Calculate Range for Cards
        let rangeRev = 0;
        let rangeCOGS = 0;
        let rangeTax = 0;
        let rangeDelivery = 0;
        let rangeExpenses = 0;

        // Filter Sales for Cards
        sales.forEach(sale => {
            if (sale.status && sale.status !== 'completed') return;
            const saleDate = new Date(sale.timestamp);
            const saleDateStr = getYYYYMMDD(saleDate);
            const saleMonthStr = saleDateStr.slice(0, 7);
            const saleYearStr = saleDateStr.slice(0, 4);

            let inRange = false;
            if (filter === 'daily' && saleDateStr === currentToday) inRange = true;
            else if (filter === 'weekly') {
                const diffTime = Math.abs(now - saleDate);
                const diffDays = Math.ceil(diffTime / (1000 * 60 * 60 * 24));
                if (diffDays <= 7) inRange = true;
            }
            else if (filter === 'monthly' && saleMonthStr === currentMonth) inRange = true;
            else if (filter === 'yearly' && saleYearStr === currentYear) inRange = true;

            if (inRange) {
                rangeRev += sale.total;
                rangeTax += (parseFloat(sale.taxAmount) || 0);
                rangeDelivery += (parseFloat(sale.deliveryFee) || 0);
                sale.items.forEach(item => {
                    rangeCOGS += (item.cost || 0) * item.quantity;
                });
            }
        });

        // Current Expenses for Cards
        expenses.forEach(exp => {
            const expDate = exp.expenseDate || exp.date || '';
            const expMonth = expDate.slice(0, 7);
            const expYear = expDate.slice(0, 4);

            let inRange = false;
            if (filter === 'daily' && expDate === currentToday) inRange = true;
            else if (filter === 'weekly') {
                const diffDays = Math.ceil(Math.abs(now - new Date(expDate)) / (1000 * 60 * 60 * 24));
                if (diffDays <= 7) inRange = true;
            }
            else if (filter === 'monthly' && expMonth === currentMonth) inRange = true;
            else if (filter === 'yearly' && expYear === currentYear) inRange = true;

            if (inRange) rangeExpenses += (exp.amount || 0);
        });

        // 2. Trend Chart Data
        let chartData = [];
        if (filter === 'daily') {
            const last7Days = [...Array(7)].map((_, i) => {
                const d = new Date();
                d.setDate(d.getDate() - i);
                return getYYYYMMDD(d);
            }).reverse();

            chartData = last7Days.map(date => {
                const total = sales.filter(s => (s.status === 'completed' || !s.status) && getYYYYMMDD(new Date(s.timestamp)) === date).reduce((sum, s) => sum + s.total, 0);
                return {
                    date: new Date(date).toLocaleDateString(undefined, { weekday: 'short' }),
                    total
                };
            });
        } else if (filter === 'weekly') {
            const last4Weeks = [...Array(4)].map((_, i) => {
                const end = new Date();
                end.setDate(end.getDate() - (i * 7));
                const start = new Date();
                start.setDate(start.getDate() - ((i + 1) * 7));
                return { start, end };
            }).reverse();

            chartData = last4Weeks.map((week, idx) => {
                const total = sales.filter(s => {
                    if (s.status && s.status !== 'completed') return false;
                    const d = new Date(s.timestamp);
                    return d >= week.start && d <= week.end;
                }).reduce((sum, s) => sum + s.total, 0);
                return {
                    date: `W${4 - idx}`,
                    total
                };
            });
        } else if (filter === 'monthly' || filter === 'yearly') {
            const monthsToShow = filter === 'monthly' ? 6 : 12;
            const lastMonths = [...Array(monthsToShow)].map((_, i) => {
                const d = new Date();
                d.setMonth(d.getMonth() - i);
                return d.toISOString().slice(0, 7);
            }).reverse();

            chartData = lastMonths.map(month => {
                const total = sales.filter(s => {
                    if (s.status && s.status !== 'completed') return false;
                    return new Date(s.timestamp).toISOString().slice(0, 7) === month;
                }).reduce((sum, s) => sum + s.total, 0);
                return {
                    date: new Date(month + '-01').toLocaleDateString(undefined, { month: 'short' }),
                    total
                };
            });
        }

        // 3. Top Products (By Quantity in current range)
        const productSales = {};
        sales.forEach(sale => {
            if (sale.status && sale.status !== 'completed') return;
            const saleDate = new Date(sale.timestamp);
            const saleDateStr = getYYYYMMDD(saleDate);
            const saleMonthStr = saleDateStr.slice(0, 7);
            const saleYearStr = saleDateStr.slice(0, 4);

            let inRange = false;
            if (filter === 'daily' && saleDateStr === currentToday) inRange = true;
            else if (filter === 'weekly') {
                const diffDays = Math.ceil(Math.abs(now - saleDate) / (1000 * 60 * 60 * 24));
                if (diffDays <= 7) inRange = true;
            }
            else if (filter === 'monthly' && saleMonthStr === currentMonth) inRange = true;
            else if (filter === 'yearly' && saleYearStr === currentYear) inRange = true;

            if (inRange) {
                sale.items.forEach(item => {
                    if (!productSales[item.id]) {
                        productSales[item.id] = { name: item.name, quantity: 0, revenue: 0 };
                    }
                    productSales[item.id].quantity += item.quantity;
                    productSales[item.id].revenue += item.quantity * item.price;
                });
            }
        });

        // 4. Update State
        const lowStock = products.filter(p => (p.trackStock === true || parseInt(p.trackStock) === 1) && Number(p.stock) <= 5);

        setStats({
            revenue: rangeRev,
            cogs: rangeCOGS,
            expenses: rangeExpenses,
            netProfit: (rangeRev - rangeTax - rangeDelivery) - rangeCOGS - rangeExpenses,
            lowStockCount: lowStock.length
        });

        setRecentSales([...sales].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 5));
        setTopProducts(Object.values(productSales).sort((a, b) => b.quantity - a.quantity).slice(0, 5));
        setSalesTrend(chartData);
        setLowStockItems(lowStock.slice(0, 5));
    };

    if (loading) return <div className="p-10 text-center">{t('loading')}</div>;

    return (
        <div className="space-y-6 h-full overflow-y-auto pr-2">
            <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    {t('dashboard')}
                    <span className="text-sm font-normal text-gray-500 bg-gray-100 px-2 py-1 rounded-full hidden sm:inline-block">
                        {new Date().toLocaleDateString(t('dateFormat') === 'si-LK' ? 'si-LK' : (t('dateFormat') === 'ta-LK' ? 'ta-LK' : 'en-US'), { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </span>
                </h2>

                <div className="flex bg-white p-1 rounded-xl border border-gray-200 shadow-sm w-full sm:w-auto overflow-x-auto scrollbar-hide">
                    <div className="flex min-w-full sm:min-w-0">
                        {['daily', 'weekly', 'monthly', 'yearly'].map((filter) => (
                            <button
                                key={filter}
                                onClick={() => setTimeFilter(filter)}
                                className={`flex-1 sm:flex-none px-4 py-2 rounded-lg text-xs font-bold transition-all whitespace-nowrap ${timeFilter === filter
                                    ? 'bg-blue-600 text-white shadow-md scale-[1.02]'
                                    : 'text-gray-500 hover:bg-gray-50 hover:text-gray-700'
                                    }`}
                            >
                                {t(filter)}
                            </button>
                        ))}
                    </div>
                </div>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
                <StatCard
                    title={t(`${timeFilter}Revenue`)}
                    value={formatCompactCurrency(stats.revenue)}
                    icon={<LkrIcon className="text-green-600" size={24} />}
                    color="bg-green-100"
                />
                <StatCard
                    title={t(`${timeFilter}COGS`)}
                    value={formatCompactCurrency(stats.cogs)}
                    icon={<TrendingDown className="text-orange-600" size={24} />}
                    color="bg-orange-100"
                />
                <StatCard
                    title={t(`${timeFilter}Expenses`)}
                    value={formatCompactCurrency(stats.expenses)}
                    icon={<AlertTriangle className="text-red-600" size={24} />}
                    color="bg-red-100"
                />
                <StatCard
                    title={t(`${timeFilter}NetProfit`)}
                    value={formatCompactCurrency(stats.netProfit)}
                    icon={<LkrIcon className={`text-purple-600`} size={24} />}
                    color="bg-purple-100"
                />
                <StatCard
                    title={t('lowStockAlert')}
                    value={stats.lowStockCount}
                    icon={<Package className="text-red-500" size={24} />}
                    color="bg-red-50"
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Sales Trend Chart */}
                <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100 h-[350px]">
                    <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <TrendingUp size={20} className="text-blue-500" />
                        {t(`salesTrend${timeFilter.charAt(0).toUpperCase() + timeFilter.slice(1)}`)}
                    </h3>
                    <ResponsiveContainer width="100%" height="90%">
                        <BarChart data={salesTrend} margin={{ top: 5, right: 30, left: 40, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} />
                            <XAxis dataKey="date" />
                            <YAxis
                                tickFormatter={(val) => val >= 1000000 ? `${(val / 1000000).toFixed(1)}M` : (val >= 1000 ? `${(val / 1000).toFixed(0)}k` : val)}
                                tick={{ fontSize: 12 }}
                            />
                            <Tooltip
                                formatter={(value) => [formatCurrency(value), t('revenue')]}
                                contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: '0 4px 6px -1px rgb(0 0 0 / 0.1)' }}
                            />
                            <Bar dataKey="total" fill="#3b82f6" radius={[4, 4, 0, 0]} barSize={40} />
                        </BarChart>
                    </ResponsiveContainer>
                </div>

                {/* Top Selling Products */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 h-[350px] flex flex-col">
                    <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <Package size={20} className="text-purple-500" />
                        {t('topSellingProducts')}
                    </h3>
                    <div className="space-y-4 overflow-y-auto pr-1 flex-1">
                        {topProducts.length > 0 ? topProducts.map((prod, idx) => (
                            <div key={idx} className="flex items-center justify-between p-3 bg-gray-50 rounded-lg">
                                <span className="font-medium text-gray-700 truncate max-w-[120px]" title={prod.name}>{prod.name}</span>
                                <div className="text-right">
                                    <span className="block text-sm font-bold text-gray-900">{prod.quantity} {t('sold')}</span>
                                    <span className="block text-xs text-gray-500">{formatCurrency(prod.revenue)}</span>
                                </div>
                            </div>
                        )) : (
                            <div className="text-center text-gray-400 py-10">{t('noSalesData')}</div>
                        )}
                    </div>
                </div>
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 pb-6">
                {/* Recent Transactions */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <Clock size={20} className="text-green-500" />
                        {t('recentTransactions')}
                    </h3>
                    <div className="overflow-x-auto">
                        <table className="w-full">
                            <thead className="text-left text-xs font-semibold text-gray-500 uppercase tracking-wider border-b border-gray-100">
                                <tr>
                                    <th className="pb-3">{t('orderId')}</th>
                                    <th className="pb-3">{t('time')}</th>
                                    <th className="pb-3 text-right">{t('totalAmount')}</th>
                                </tr>
                            </thead>
                            <tbody className="divide-y divide-gray-100">
                                {recentSales.length > 0 ? recentSales.map(sale => (
                                    <tr key={sale.id} className="group hover:bg-gray-50 transition-colors">
                                        <td className="py-3 font-mono text-sm text-gray-600">
                                            #{new Date(sale.timestamp).getTime().toString().slice(-6)}
                                        </td>
                                        <td className="py-3 text-sm text-gray-500">
                                            {new Date(sale.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                                        </td>
                                        <td className="py-3 text-right font-bold text-gray-800">
                                            {formatCurrency(sale.total)}
                                        </td>
                                    </tr>
                                )) : (
                                    <tr>
                                        <td colSpan="3" className="text-center text-gray-400 py-8">{t('noRecentTransactions')}</td>
                                    </tr>
                                )}
                            </tbody>
                        </table>
                    </div>
                </div>

                {/* Low Stock Alerts */}
                <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100">
                    <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <AlertTriangle size={20} className="text-orange-500" />
                        {t('lowStockAlert')}
                    </h3>
                    <div className="space-y-3">
                        {lowStockItems.length > 0 ? lowStockItems.map(item => (
                            <div 
                                key={item.id} 
                                className={`flex items-center justify-between p-3 border rounded-lg ${
                                    item.isRawMaterial 
                                        ? 'border-purple-100 bg-purple-50/45' 
                                        : 'border-orange-100 bg-orange-50'
                                }`}
                            >
                                <div className="flex items-center gap-3">
                                    <div className={`w-2 h-2 rounded-full ${item.isRawMaterial ? 'bg-purple-500' : 'bg-orange-500'}`}></div>
                                    <div className="flex flex-col">
                                        <span className="font-bold text-sm text-gray-800">{item.name}</span>
                                        {item.isRawMaterial && (
                                            <span className="text-[9px] font-black text-purple-600 uppercase tracking-widest mt-0.5">Raw Material</span>
                                        )}
                                    </div>
                                </div>
                                <span className={`font-black px-2.5 py-1 rounded text-xs ${
                                    item.isRawMaterial 
                                        ? 'text-purple-700 bg-purple-100' 
                                        : 'text-orange-700 bg-orange-200'
                                }`}>
                                    {item.stock} {t('left')}
                                </span>
                            </div>
                        )) : (
                            <div className="flex flex-col items-center justify-center h-40 text-green-500 bg-green-50 rounded-lg border border-green-100">
                                <Package size={32} className="mb-2 opacity-50" />
                                <span className="font-medium">{t('allStockGood')}</span>
                            </div>
                        )}
                    </div>
                </div>
            </div>
        </div>
    );
};

export default Dashboard;
