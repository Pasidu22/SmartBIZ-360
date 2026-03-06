import React, { useEffect, useState, useMemo } from 'react';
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
    const [loading, setLoading] = useState(true);
    const [stats, setStats] = useState({
        todayRevenue: 0,
        todayCOGS: 0,
        todayExpenses: 0,
        todayNetProfit: 0,
        lowStockCount: 0
    });
    const [recentSales, setRecentSales] = useState([]);
    const [topProducts, setTopProducts] = useState([]);
    const [salesTrend, setSalesTrend] = useState([]);
    const [lowStockItems, setLowStockItems] = useState([]);

    useEffect(() => {
        const fetchData = async () => {
            try {
                const products = await window.api.getProducts();
                const sales = await window.api.getSales();
                const expenses = await window.api.getExpenses();

                processDashboardData(products, sales, expenses);
            } catch (error) {
                console.error("Failed to fetch dashboard data", error);
            } finally {
                setLoading(false);
            }
        };

        fetchData();
    }, []);

    const processDashboardData = (products, sales, expenses) => {
        const today = new Date();
        const currentMonth = today.toISOString().slice(0, 7);
        const todayStr = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;

        // 1. KPIs (Daily focus)
        let todayRev = 0;
        let todayCOGS = 0;
        let todayTax = 0;
        let todayDeliveryFee = 0;
        let todayExpenses = (expenses || []).filter(exp => (exp.expenseDate || exp.date) === todayStr && (!exp.type || exp.type === 'daily')).reduce((sum, exp) => sum + (exp.amount || 0), 0);
        let monthlyExpenses = (expenses || []).filter(exp => (exp.expenseDate || exp.date || '').slice(0, 7) === currentMonth && (!exp.type || exp.type === 'daily' || exp.type === 'monthly')).reduce((sum, exp) => sum + (exp.amount || 0), 0);

        // Group sales by date for Trend Chart (Last 7 Days)
        const last7Days = [...Array(7)].map((_, i) => {
            const d = new Date();
            d.setDate(d.getDate() - i);
            return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
        }).reverse();

        const trendMap = {};
        last7Days.forEach(date => trendMap[date] = 0);

        // Product Sales Map for Top Selling
        const productSales = {};

        sales.forEach(sale => {
            // Only process completed sales for revenue (skip voided/reversed)
            if (sale.status && sale.status !== 'completed') return;

            const saleDate = new Date(sale.timestamp);
            const saleDateStr = `${saleDate.getFullYear()}-${String(saleDate.getMonth() + 1).padStart(2, '0')}-${String(saleDate.getDate()).padStart(2, '0')}`;
            const saleMonthStr = saleDate.toISOString().slice(0, 7);

            if (saleDateStr === todayStr) {
                todayRev += sale.total;
                todayTax += (parseFloat(sale.taxAmount) || 0);
                todayDeliveryFee += (parseFloat(sale.deliveryFee) || 0);

                sale.items.forEach(item => {
                    todayCOGS += (item.cost || 0) * item.quantity;
                });
            }

            if (trendMap.hasOwnProperty(saleDateStr)) {
                trendMap[saleDateStr] += sale.total;
            }

            sale.items.forEach(item => {
                // Track product sales for Top List
                if (!productSales[item.id]) {
                    productSales[item.id] = { name: item.name, quantity: 0, revenue: 0 };
                }
                productSales[item.id].quantity += item.quantity;
                productSales[item.id].revenue += item.quantity * item.price; // Approximate revenue contribution
            });
        });

        // 2. Low Stock Logic
        const lowStock = products.filter(p => p.trackStock === true && p.stock <= 5);

        // 3. Format Data for State
        setStats({
            todayRevenue: todayRev,
            todayCOGS: todayCOGS,
            todayExpenses: todayExpenses,
            todayNetProfit: (todayRev - todayTax - todayDeliveryFee) - todayCOGS - todayExpenses,
            lowStockCount: lowStock.length
        });

        setRecentSales([...sales].sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp)).slice(0, 5));

        setTopProducts(Object.values(productSales).sort((a, b) => b.quantity - a.quantity).slice(0, 5));

        setSalesTrend(last7Days.map(date => ({
            date: new Date(date).toLocaleDateString(undefined, { weekday: 'short' }),
            total: trendMap[date]
        })));

        setLowStockItems(lowStock.slice(0, 5)); // Show top 5 low stock items
    };

    if (loading) return <div className="p-10 text-center">{t('loading')}</div>;

    return (
        <div className="space-y-6 h-full overflow-y-auto pr-2">
            <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-800 flex items-center gap-2">
                    {t('dashboard')}
                    <span className="text-sm font-normal text-gray-500 bg-gray-100 px-2 py-1 rounded-full">
                        {new Date().toLocaleDateString(t('dateFormat') === 'si-LK' ? 'si-LK' : (t('dateFormat') === 'ta-LK' ? 'ta-LK' : 'en-US'), { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
                    </span>
                </h2>
            </div>

            {/* KPI Cards */}
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-5 gap-6">
                <StatCard
                    title={t('todayRevenue')}
                    value={formatCompactCurrency(stats.todayRevenue)}
                    icon={<LkrIcon className="text-green-600" size={24} />}
                    color="bg-green-100"
                    trend="up"
                    subValue={t('dailyPerformance')}
                />
                <StatCard
                    title={t('todayCOGS')}
                    value={formatCompactCurrency(stats.todayCOGS)}
                    icon={<TrendingDown className="text-orange-600" size={24} />}
                    color="bg-orange-100"
                    subValue={t('cost')}
                />
                <StatCard
                    title={t('todayExpenses')}
                    value={formatCompactCurrency(stats.todayExpenses)}
                    icon={<AlertTriangle className="text-red-600" size={24} />}
                    color="bg-red-100"
                    subValue={t('expenses')}
                />
                <StatCard
                    title={t('todayNetProfit')}
                    value={formatCompactCurrency(stats.todayNetProfit)}
                    icon={<LkrIcon className={`text-purple-600`} size={24} />}
                    color="bg-purple-100"
                    subValue={t('profit')}
                />
                <StatCard
                    title={t('lowStockAlert')}
                    value={stats.lowStockCount}
                    icon={<Package className="text-red-500" size={24} />}
                    color="bg-red-50"
                    subValue={t('itemsBelow5')}
                />
            </div>

            <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
                {/* Sales Trend Chart */}
                <div className="lg:col-span-2 bg-white p-6 rounded-xl shadow-sm border border-gray-100 h-[350px]">
                    <h3 className="text-lg font-bold text-gray-800 mb-4 flex items-center gap-2">
                        <TrendingUp size={20} className="text-blue-500" />
                        {t('salesTrend')}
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
                            <div key={item.id} className="flex items-center justify-between p-3 border border-orange-100 bg-orange-50 rounded-lg">
                                <div className="flex items-center gap-3">
                                    <div className="w-2 h-2 rounded-full bg-orange-500"></div>
                                    <span className="font-medium text-gray-800">{item.name}</span>
                                </div>
                                <span className="font-bold text-orange-700 bg-orange-200 px-2 py-1 rounded text-xs">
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
