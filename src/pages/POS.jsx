import React, { useState, useEffect, useRef, useCallback } from 'react';
import { Search, ShoppingCart, Trash2, Plus, Minus, Printer, Barcode, FileText, ChevronDown, ChevronUp } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import Receipt from '../components/Receipt';
import { generateReceiptPDF } from '../utils/receiptPDF';
import { formatCurrency, formatInputCurrency, unformatCurrency } from '../utils/formatters';

const POS = () => {
    const { t } = useLanguage();
    const { businessProfile } = useAuth();
    const [products, setProducts] = useState([]);
    const [cart, setCart] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(true);
    const [lastSale, setLastSale] = useState(null);
    const [discountModal, setDiscountModal] = useState({ open: false, itemId: null, currentPrice: 0, currentDiscount: 0, cost: 0 });
    const [isOnlineOrder, setIsOnlineOrder] = useState(false);
    const [isOnlineOrderExpanded, setIsOnlineOrderExpanded] = useState(true);
    const [billDiscountPercentage, setBillDiscountPercentage] = useState(0);
    const [applyTax, setApplyTax] = useState(false);
    const [showReceiptModal, setShowReceiptModal] = useState(false);
    const [quantityModal, setQuantityModal] = useState({ open: false, itemId: null, quantity: '', unit: 'units' });
    const searchInputRef = useRef(null);

    useEffect(() => {
        loadProducts();
        // Auto-focus search on load for barcode readiness
        if (searchInputRef.current) {
            searchInputRef.current.focus();
        }
    }, []);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape') {
                if (discountModal.open) setDiscountModal(prev => ({ ...prev, open: false }));
                if (showReceiptModal) setShowReceiptModal(false);
            }
            if (e.key === 'Enter') {
                // If receipt modal is open, trigger print/download
                if (showReceiptModal) {
                    const primaryBtn = document.getElementById('modal-primary-action');
                    if (primaryBtn) primaryBtn.click();
                }
                // Discount modal Enter is handled by input's onKeyDown
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [discountModal.open, showReceiptModal]);

    const loadProducts = async () => {
        try {
            const data = await window.api.getProducts();
            setProducts(data || []);
        } catch (error) {
            console.error("Error loading products:", error);
        } finally {
            setLoading(false);
        }
    };

    const addToCart = useCallback((product) => {
        setCart(prevCart => {
            const existingItem = prevCart.find(item => item.id === product.id);
            const currentQuantity = existingItem ? existingItem.quantity : 0;

            // Only check stock if tracking is enabled (default true)
            if (product.trackStock !== false && currentQuantity + 1 > product.stock) {
                alert(t('stockError') || 'Not enough stock!');
                return prevCart;
            }

            if (existingItem) {
                return prevCart.map(item =>
                    item.id === product.id
                        ? { ...item, quantity: item.quantity + 1 }
                        : item
                );
            }
            return [...prevCart, { ...product, quantity: 1, discount: 0 }];
        });
    }, [t]);

    const handleKeyDown = (e) => {
        if (e.key === 'Enter' && searchTerm) {
            const product = products.find(p => p.id.toString() === searchTerm || p.name.toLowerCase().includes(searchTerm.toLowerCase()));
            if (product) {
                addToCart(product);
                setSearchTerm('');
            } else {
                alert(t('productNotFound') || 'Product not found!');
            }
        }
    };

    const removeFromCart = (productId) => {
        setCart(prevCart => prevCart.filter(item => item.id !== productId));
    };

    const updateQuantity = (productId, change) => {
        setCart(prevCart => {
            return prevCart.map(item => {
                if (item.id === productId) {
                    const product = products.find(p => p.id === productId);
                    const isWeightBased = ['kg', 'l'].includes(item.unit);
                    const currentQty = parseFloat(item.quantity) || 0;
                    const newQuantity = isWeightBased
                        ? Math.max(0.001, currentQty + change)
                        : Math.max(1, Math.floor(currentQty + change));

                    // Only check stock if tracking is enabled
                    if (product.trackStock !== false && newQuantity > product.stock) {
                        alert(t('stockError') || 'Not enough stock!');
                        return item;
                    }
                    return { ...item, quantity: parseFloat(newQuantity.toFixed(3)) };
                }
                return item;
            });
        });
    };

    const setExactQuantity = (productId, value) => {
        const qty = parseFloat(value);
        if (isNaN(qty) || qty <= 0) return;

        setCart(prevCart => prevCart.map(item => {
            if (item.id === productId) {
                const product = products.find(p => p.id === productId);
                if (product.trackStock !== false && qty > product.stock) {
                    alert(t('stockError') || 'Not enough stock!');
                    return item;
                }
                return { ...item, quantity: qty };
            }
            return item;
        }));
    };

    const openDiscountModal = (item) => {
        setDiscountModal({
            open: true,
            itemId: item.id,
            currentPrice: item.price,
            currentDiscount: item.discount || 0,
            cost: item.cost || 0
        });
    };

    const applyDiscount = (discountValue) => {
        setCart(prevCart => prevCart.map(item => {
            if (item.id === discountModal.itemId) {
                return { ...item, discount: parseFloat(discountValue) || 0 };
            }
            return item;
        }));
        setDiscountModal({ ...discountModal, open: false });
    };

    const generatePDF = (sale) => {
        generateReceiptPDF(sale, businessProfile, t);
    };

    const [customerDetails, setCustomerDetails] = useState({ name: '', phone: '', address: '' });
    const [deliveryFee, setDeliveryFee] = useState(0);
    const [paymentMethod, setPaymentMethod] = useState('cash'); // cash, card, transfer, cod
    const [isDeliveryCOD, setIsDeliveryCOD] = useState(false); // If true, delivery fee is NOT added to bill total but shown as separate due

    const cartSubtotal = cart.reduce((sum, item) => sum + (item.price * item.quantity), 0);
    const itemTotalDiscount = cart.reduce((sum, item) => sum + ((item.discount || 0) * item.quantity), 0);
    const cartTotalAfterItemDiscounts = cartSubtotal - itemTotalDiscount;

    const billDiscountAmount = (cartTotalAfterItemDiscounts * (parseFloat(billDiscountPercentage) || 0)) / 100;
    const taxAmount = applyTax ? ((cartTotalAfterItemDiscounts - billDiscountAmount) * (businessProfile?.taxRate || 0)) / 100 : 0;
    const totalDiscount = itemTotalDiscount + billDiscountAmount;
    const totalCost = cart.reduce((sum, item) => sum + ((item.cost || 0) * item.quantity), 0);

    const grandTotal = cartTotalAfterItemDiscounts - billDiscountAmount + taxAmount + (isOnlineOrder && !isDeliveryCOD ? parseFloat(deliveryFee || 0) : 0);
    const isOverallLoss = cart.length > 0 && (cartTotalAfterItemDiscounts - billDiscountAmount) < totalCost;

    const handleCheckout = async () => {
        if (cart.length === 0) return;

        try {
            const saleData = {
                items: cart.map(item => ({
                    ...item,
                    finalPrice: item.price - (item.discount || 0)
                })),
                total: grandTotal,
                subtotal: cartTotalAfterItemDiscounts, // Changed from cartSubtotal to cartTotalAfterItemDiscounts
                discount: totalDiscount,
                billDiscountPercentage: parseFloat(billDiscountPercentage) || 0,
                taxAmount: taxAmount,
                taxRate: businessProfile?.taxRate || 0,
                deliveryFee: isOnlineOrder ? parseFloat(deliveryFee || 0) : 0,
                timestamp: new Date().toISOString(),
                customerInfo: isOnlineOrder ? { ...customerDetails, isDeliveryCOD } : null,
                paymentMethod: paymentMethod,
                status: 'completed'
            };

            // 1. Add Sale to DB
            if (window.api) {
                await window.api.addSale(saleData);
                // 2. Update Stock
                for (const item of cart) {
                    const product = products.find(p => p.id === item.id);
                    if (product) {
                        const newStock = Math.max(0, product.stock - item.quantity);
                        await window.api.updateProduct({ ...product, stock: newStock });
                    }
                }
            } else {
                // Mobile/Mock mode
                console.log("Mock Checkout:", saleData);
            }

            setLastSale(saleData);
            setShowReceiptModal(true); // Open the modal
            setCart([]);
            setCustomerDetails({ name: '', phone: '', address: '' });
            setBillDiscountPercentage(0);
            if (window.api) loadProducts();

            // 3. Printing logic will now be handled inside the Modal
        } catch (error) {
            console.error("Checkout failed:", error);
            alert(t('saleFailed') || 'Checkout failed. Please try again.');
        }
    };

    const handlePrintLastSale = () => {
        if (lastSale) {
            if (isOnlineOrder) {
                generatePDF(lastSale);
            } else {
                if (window.api && window.api.printSilent) {
                    window.api.printSilent();
                } else {
                    window.print();
                }
            }
        }
    };

    const filteredProducts = products.filter(product =>
        product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.id.toString().includes(searchTerm)
    );

    return (
        <>
            <div className="h-full flex flex-col lg:flex-row gap-6 no-print overflow-hidden">
                {/* Left Side: Product Grid */}
                <div className="flex-1 flex flex-col gap-6 overflow-hidden h-1/2 lg:h-full">
                    <div className="bg-white p-4 rounded-xl shadow-sm border border-gray-100">
                        <div className="relative">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                            <input
                                ref={searchInputRef}
                                type="text"
                                placeholder={t('searchPlaceholder')}
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={handleKeyDown}
                                className="w-full pl-10 pr-4 py-3 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-lg"
                                autoFocus
                            />
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 flex items-center gap-1">
                                <Barcode size={20} />
                                <span className="text-xs">Scan Mode</span>
                            </div>
                        </div>
                    </div>

                    <div className="flex-1 overflow-auto">
                        {loading ? (
                            <div className="flex items-center justify-center h-full text-gray-500">{t('loading')}</div>
                        ) : filteredProducts.length === 0 ? (
                            <div className="flex items-center justify-center h-full text-gray-500">{t('noProducts')}</div>
                        ) : (
                            <div className="grid grid-cols-2 lg:grid-cols-3 gap-4">
                                {filteredProducts.map(product => {
                                    const cartItem = cart.find(item => item.id === product.id);
                                    const quantityInCart = cartItem ? cartItem.quantity : 0;
                                    const availableStock = Math.max(0, product.stock - quantityInCart);
                                    const isOutOfStock = product.trackStock !== false && availableStock <= 0;

                                    return (
                                        <button
                                            key={product.id}
                                            onClick={() => addToCart(product)}
                                            disabled={isOutOfStock}
                                            className={`bg-white p-4 rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all text-left flex flex-col justify-between h-32 ${isOutOfStock ? 'opacity-50 cursor-not-allowed' : ''}`}
                                        >
                                            <div>
                                                <h3 className="font-semibold text-gray-800 line-clamp-2">{product.name}</h3>
                                                {product.trackStock !== false ? (
                                                    <p className={`text-sm ${availableStock === 0 ? 'text-red-500 font-bold' : 'text-gray-500'}`}>
                                                        {availableStock} {t(product.unit || 'units')} {t('inStock')}
                                                    </p>
                                                ) : (
                                                    <p className="text-sm text-blue-600 font-bold flex items-center gap-1">
                                                        <span className="text-lg">∞</span> Unlimited
                                                    </p>
                                                )}
                                            </div>
                                            <div className={`font-bold text-blue-600 ${product.price > 999999 ? 'text-sm' : 'text-lg'}`}>
                                                {formatCurrency(product.price)}
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                </div>

                {/* Right Side: Cart Sidebar */}
                <div className="w-full lg:w-96 bg-white rounded-xl shadow-lg border border-gray-100 flex flex-col h-full overflow-hidden">
                    <div className="p-6 border-b border-gray-100 flex justify-between items-center">
                        <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                            <ShoppingCart size={22} />
                            {t('currentOrder')}
                        </h2>
                    </div>

                    <div className="flex-1 overflow-auto p-4 space-y-4">
                        {cart.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-2">
                                <ShoppingCart size={48} className="opacity-20" />
                                <p>{t('cartEmpty')}</p>
                            </div>
                        ) : (
                            cart.map(item => {
                                const originalTotal = item.price * item.quantity;
                                const discount = (item.discount || 0) * item.quantity;
                                const finalPrice = originalTotal - discount;

                                return (
                                    <div key={item.id} className="relative group bg-gray-50 p-2 rounded-lg border border-gray-100 hover:border-blue-200 transition-colors">
                                        <div className="flex justify-between items-start">
                                            <div className="flex-1 cursor-pointer" onClick={() => openDiscountModal(item)}>
                                                <h4 className="font-bold text-sm text-gray-800 line-clamp-1 group-hover:text-blue-600">{item.name}</h4>
                                                <div className="flex items-center gap-2 text-xs">
                                                    <span className="text-gray-400 line-through font-medium">{formatCurrency(originalTotal)}</span>
                                                    <span className="font-black text-blue-600">{formatCurrency(finalPrice)}</span>
                                                    <button
                                                        onClick={(e) => { e.stopPropagation(); openDiscountModal(item); }}
                                                        className="ml-1 text-[10px] font-bold text-blue-500 hover:text-blue-700 bg-blue-50 px-1 rounded uppercase tracking-tighter"
                                                    >
                                                        + Discount
                                                    </button>
                                                </div>
                                                {item.discount > 0 && (
                                                    <div className="text-[10px] text-green-600 font-bold bg-green-50 inline-block px-1.5 rounded mt-0.5">
                                                        -{t('discount')}: {formatCurrency(discount)}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex flex-col items-end gap-1">
                                                <button
                                                    onClick={() => removeFromCart(item.id)}
                                                    className="text-red-400 hover:text-red-600 p-0.5"
                                                >
                                                    <Trash2 size={14} />
                                                </button>
                                                <div className="flex items-center gap-1.5 bg-white rounded-md border border-gray-200 p-0.5 scale-90 origin-right">
                                                    <button
                                                        onClick={() => updateQuantity(item.id, -1)}
                                                        className="p-0.5 hover:bg-gray-100 rounded text-gray-600"
                                                    >
                                                        <Minus size={12} />
                                                    </button>
                                                    <span
                                                        onClick={() => setQuantityModal({ open: true, itemId: item.id, quantity: item.quantity.toString(), unit: item.unit })}
                                                        className="w-16 text-center text-xs font-bold cursor-pointer hover:bg-white rounded transition-colors"
                                                    >
                                                        {item.quantity} {t(item.unit || 'units')}
                                                    </span>
                                                    <button
                                                        onClick={() => updateQuantity(item.id, 1)}
                                                        className="p-0.5 hover:bg-gray-100 rounded text-gray-600"
                                                    >
                                                        <Plus size={12} />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    </div>
                                )
                            })
                        )}
                    </div>

                    <div className="p-6 bg-gray-50 border-t border-gray-100 space-y-3">
                        {/* Checkbox for Online (PDF Only) Order */}
                        <div className="bg-blue-50 p-3 rounded-lg border border-blue-100 space-y-3">
                            <div className="flex items-center justify-between">
                                <label className="flex items-center gap-2 cursor-pointer group">
                                    <div className="relative">
                                        <input
                                            type="checkbox"
                                            id="pdfOnly"
                                            checked={isOnlineOrder}
                                            onChange={(e) => {
                                                const checked = e.target.checked;
                                                setIsOnlineOrder(checked);
                                                if (checked) setIsOnlineOrderExpanded(true);
                                            }}
                                            className="sr-only peer"
                                        />
                                        <div className="w-9 h-5 bg-gray-200 peer-focus:outline-none peer-focus:ring-4 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                                    </div>
                                    <span className="text-sm font-bold text-blue-800 select-none flex items-center gap-2">
                                        <FileText size={16} />
                                        {t('onlineOrderMode') || "Online Order Mode"}
                                    </span>
                                </label>
                                <button
                                    onClick={() => setIsOnlineOrderExpanded(!isOnlineOrderExpanded)}
                                    className="p-1 rounded-full hover:bg-blue-100 text-blue-600"
                                >
                                    {isOnlineOrderExpanded ? <ChevronUp size={20} /> : <ChevronDown size={20} />}
                                </button>
                            </div>

                            {/* Online Order Fields */}
                            {isOnlineOrder && (
                                <>
                                    {isOnlineOrderExpanded ? (
                                        <div className="space-y-2 pt-2 border-t border-blue-200 animate-in fade-in slide-in-from-top-2 duration-300">
                                            <input
                                                type="text"
                                                placeholder="Customer Name"
                                                value={customerDetails.name}
                                                onChange={(e) => setCustomerDetails({ ...customerDetails, name: e.target.value })}
                                                className="w-full p-2 text-sm border border-blue-200 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                                            />
                                            <input
                                                type="text"
                                                placeholder="Phone"
                                                value={customerDetails.phone}
                                                onChange={(e) => setCustomerDetails({ ...customerDetails, phone: e.target.value })}
                                                className="w-full p-2 text-sm border border-blue-200 rounded focus:ring-1 focus:ring-blue-500 outline-none"
                                            />
                                            <textarea
                                                placeholder="Delivery Address"
                                                value={customerDetails.address}
                                                onChange={(e) => setCustomerDetails({ ...customerDetails, address: e.target.value })}
                                                rows="2"
                                                className="w-full p-2 text-sm border border-blue-200 rounded focus:ring-1 focus:ring-blue-500 outline-none resize-none"
                                            />
                                            <div className="flex items-center justify-between bg-white p-2 rounded border border-blue-200">
                                                <span className="text-xs text-blue-800 font-semibold">{t('deliveryFee') || 'Delivery Fee'} (LKR)</span>
                                                <input
                                                    type="text"
                                                    value={formatInputCurrency(deliveryFee)}
                                                    onChange={(e) => {
                                                        setDeliveryFee(unformatCurrency(e.target.value));
                                                    }}
                                                    className="w-24 text-right p-1 text-sm border-b border-gray-300 focus:border-blue-500 outline-none"
                                                    placeholder="0"
                                                />
                                            </div>
                                        </div>
                                    ) : (
                                        <div className="pt-2 border-t border-blue-200 flex flex-col gap-1">
                                            <div className="flex justify-between items-center text-xs text-blue-800">
                                                <span className="font-semibold">{customerDetails.name || 'No Name'}</span>
                                                <span>{customerDetails.phone || 'No Phone'}</span>
                                            </div>
                                            {deliveryFee > 0 && (
                                                <div className="text-[10px] text-blue-600 italic">
                                                    {t('deliveryFee')}: {formatCurrency(deliveryFee)}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </>
                            )}
                        </div>

                        {/* Payment Method Selector */}
                        <div className="bg-white p-3 rounded-lg border border-gray-200 space-y-3">
                            <label className="block text-xs font-bold text-gray-500 uppercase tracking-wide">
                                {t('paymentMethod') || 'Payment Method'}
                            </label>
                            <div className="grid grid-cols-3 gap-2">
                                <button
                                    onClick={() => setPaymentMethod('cash')}
                                    className={`py-2 text-xs font-bold rounded-lg border transition-all ${paymentMethod === 'cash' ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-100' : 'bg-white border-gray-200 text-gray-600 hover:border-blue-300'}`}
                                >
                                    CASH
                                </button>
                                <button
                                    onClick={() => setPaymentMethod('card')}
                                    className={`py-2 text-xs font-bold rounded-lg border transition-all ${paymentMethod === 'card' ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-100' : 'bg-white border-gray-200 text-gray-600 hover:border-blue-300'}`}
                                >
                                    CARD
                                </button>
                                <button
                                    onClick={() => setPaymentMethod('transfer')}
                                    className={`py-2 text-xs font-bold rounded-lg border transition-all ${paymentMethod === 'transfer' ? 'bg-blue-600 border-blue-600 text-white shadow-md shadow-blue-100' : 'bg-white border-gray-200 text-gray-600 hover:border-blue-300'}`}
                                >
                                    TRANSFER
                                </button>
                            </div>
                        </div>

                        <div className="space-y-1">
                            <div className="flex justify-between items-center text-gray-700 text-sm font-bold border-b border-gray-100 pb-1 mb-2">
                                <span>{t('subtotal')}</span>
                                <span>{formatCurrency(cartTotalAfterItemDiscounts)}</span>
                            </div>

                            {/* Global Bill Discount Input */}
                            <div className="flex items-center justify-between bg-white p-2 rounded border border-blue-200 mt-2">
                                <span className="text-xs text-blue-800 font-semibold">{t('billDiscount') || 'Bill Discount (%)'}</span>
                                <div className="flex items-center gap-1">
                                    <input
                                        type="text"
                                        value={billDiscountPercentage || ''}
                                        onChange={(e) => {
                                            const val = e.target.value.replace(/[^\d.]/g, '');
                                            // Precluding multiple decimals
                                            const parts = val.split('.');
                                            if (parts.length <= 2) {
                                                setBillDiscountPercentage(val);
                                            }
                                        }}
                                        onKeyDown={(e) => {
                                            if (e.key === 'Enter') {
                                                e.target.blur();
                                            }
                                        }}
                                        className="w-20 text-right p-1 text-sm border-b border-blue-200 focus:border-blue-500 outline-none bg-transparent font-bold"
                                        placeholder="0"
                                    />
                                    <span className="text-xs text-gray-500">%</span>
                                </div>
                            </div>

                            {/* Tax Toggle */}
                            {businessProfile?.taxRate > 0 && (
                                <div className="flex items-center justify-between py-1 px-2">
                                    <span className="text-xs text-blue-800 font-semibold">{t('applyTax')} ({businessProfile?.taxRate || 0}%)</span>
                                    <label className="relative inline-flex items-center cursor-pointer scale-90">
                                        <input
                                            type="checkbox"
                                            checked={applyTax}
                                            onChange={(e) => setApplyTax(e.target.checked)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-8 h-4 bg-gray-200 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600"></div>
                                    </label>
                                </div>
                            )}

                            {/* Overall Loss Warning */}
                            {isOverallLoss && (
                                <div className="flex items-center gap-2 text-red-600 font-bold mt-2 bg-red-50 p-2 rounded text-xs animate-pulse">
                                    <span>⚠️</span>
                                    <span>{t('lossWarning')}</span>
                                </div>
                            )}



                            {billDiscountAmount > 0 && (
                                <div className="flex justify-between items-center text-green-600 text-sm font-medium">
                                    <span>{t('billDiscount')} ({billDiscountPercentage}%)</span>
                                    <span>- {formatCurrency(billDiscountAmount)}</span>
                                </div>
                            )}

                            {taxAmount > 0 && (
                                <div className="flex justify-between items-center text-gray-700 text-sm font-medium">
                                    <span>{t('tax')} ({businessProfile?.taxRate || 0}%)</span>
                                    <span>+ {formatCurrency(taxAmount)}</span>
                                </div>
                            )}

                            {isOnlineOrder && deliveryFee > 0 && (
                                <div className="flex justify-between items-center text-blue-600 text-sm font-medium">
                                    <span>{t('deliveryFee') || 'Delivery Fee'}</span>
                                    <span>+ {formatCurrency(deliveryFee)}</span>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-between items-center text-xl font-bold text-gray-800 pt-2 border-t border-gray-200">
                            <span>{t('total')}</span>
                            <span className={grandTotal > 9999999 ? 'text-lg' : 'text-xl'}>{formatCurrency(grandTotal)}</span>
                        </div>

                        <button
                            onClick={handleCheckout}
                            disabled={cart.length === 0}
                            className={`w-full py-4 text-white font-bold rounded-xl shadow-lg transition-all active:scale-[0.98] ${isOnlineOrder
                                ? 'bg-purple-600 hover:bg-purple-700 shadow-purple-200'
                                : 'bg-blue-600 hover:bg-blue-700 shadow-blue-200 disabled:bg-gray-300 disabled:cursor-not-allowed'
                                }`}
                        >
                            {isOnlineOrder ? (t('saveAndDownloadPDF') || 'Process Order & PDF') : t('checkout')}
                        </button>
                    </div>
                </div>
            </div >

            {/* Discount Modal (Keep as is) */}
            {
                discountModal.open && (
                    <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50">
                        <div className="bg-white p-6 rounded-xl shadow-2xl w-96 transform transition-all scale-100">
                            <h3 className="text-lg font-bold text-gray-800 mb-4">{t('applyDiscount')}</h3>

                            <div className="mb-4">
                                <label className="block text-sm font-medium text-gray-600 mb-1">{t('discountAmount')} (LKR)</label>
                                <input
                                    type="text"
                                    autoFocus
                                    value={formatInputCurrency(discountModal.currentDiscount)}
                                    onChange={(e) => setDiscountModal({ ...discountModal, currentDiscount: unformatCurrency(e.target.value) })}
                                    onKeyDown={(e) => {
                                        if (e.key === 'Enter') {
                                            applyDiscount(discountModal.currentDiscount);
                                        }
                                    }}
                                    className="w-full p-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none text-lg"
                                    placeholder="0.00"
                                />
                            </div>

                            {/* Cost & Profit Calculation Validation */}
                            <div className="bg-gray-50 p-3 rounded-lg mb-6 text-sm space-y-2">
                                <div className="flex justify-between text-gray-600">
                                    <span>{t('originalPrice')}:</span>
                                    <span>{formatCurrency(discountModal.currentPrice)}</span>
                                </div>
                                <div className="flex justify-between font-bold text-blue-600 border-t border-gray-200 pt-2 mt-2">
                                    <span>{t('finalPrice')}:</span>
                                    <span>{formatCurrency(discountModal.currentPrice - discountModal.currentDiscount)}</span>
                                </div>

                                {(discountModal.currentPrice - discountModal.currentDiscount) < discountModal.cost ? (
                                    <div className="flex items-center gap-2 text-red-600 font-bold mt-2 bg-red-50 p-2 rounded">
                                        <span>⚠️</span>
                                        <span>{t('lossWarning')}</span>
                                    </div>
                                ) : (
                                    <div className="text-green-600 text-xs mt-1">
                                        {t('profitCheck')}: OK (Margin: {(((discountModal.currentPrice - discountModal.currentDiscount) - discountModal.cost) / (discountModal.currentPrice - discountModal.currentDiscount || 1) * 100).toFixed(0)}%)
                                    </div>
                                )}
                            </div>

                            <div className="flex gap-3">
                                <button
                                    onClick={() => setDiscountModal({ ...discountModal, open: false })}
                                    className="flex-1 py-3 text-gray-600 font-medium hover:bg-gray-100 rounded-lg transition-colors"
                                >
                                    {t('cancel')}
                                </button>
                                <button
                                    onClick={() => applyDiscount(discountModal.currentDiscount)}
                                    className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-lg hover:bg-blue-700 shadow-lg shadow-blue-200 transition-all"
                                >
                                    {t('applyDiscount')}
                                </button>
                            </div>
                        </div>
                    </div>
                )
            }

            {/* Receipt Modal Overlay */}
            {showReceiptModal && lastSale && (
                <div className="fixed inset-0 z-[100] flex items-center justify-center bg-black/60 backdrop-blur-sm p-4 animate-in fade-in duration-300">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md flex flex-col max-h-[90vh] overflow-hidden animate-in zoom-in-95 duration-300">
                        {/* Modal Header */}
                        <div className="p-4 border-b flex justify-between items-center bg-gray-50">
                            <h3 className="text-lg font-bold text-gray-800 flex items-center gap-2">
                                <FileText className="text-blue-600" />
                                {t('saleSuccess') || 'Sale Completed'}
                            </h3>
                            <button
                                onClick={() => setShowReceiptModal(false)}
                                className="p-2 hover:bg-gray-200 rounded-full transition-colors"
                            >
                                <Plus size={24} className="rotate-45 text-gray-500" />
                            </button>
                        </div>

                        {/* Modal Content - Scrollable Receipt */}
                        <div className="flex-1 overflow-auto p-6 bg-gray-100 flex justify-center">
                            <div className="shadow-lg">
                                <Receipt
                                    cart={lastSale.items}
                                    total={lastSale.total}
                                    subtotal={lastSale.subtotal}
                                    discount={lastSale.discount}
                                    billDiscountPercentage={lastSale.billDiscountPercentage}
                                    taxAmount={lastSale.taxAmount}
                                    taxRate={lastSale.taxRate}
                                    deliveryFee={lastSale.deliveryFee}
                                    customer={lastSale.customerInfo}
                                    paymentMethod={lastSale.paymentMethod}
                                    date={lastSale.timestamp}
                                    orderId={new Date(lastSale.timestamp).getTime().toString().slice(-6)}
                                />
                            </div>
                        </div>

                        {/* Modal Footer - Actions */}
                        <div className="p-4 border-t bg-white flex gap-3">
                            <button
                                onClick={() => setShowReceiptModal(false)}
                                className="flex-1 py-3 text-gray-600 font-bold hover:bg-gray-100 rounded-xl transition-all"
                            >
                                {t('close') || 'Close'}
                            </button>
                            <button
                                id="modal-primary-action"
                                onClick={() => {
                                    if (lastSale.customerInfo) {
                                        generatePDF(lastSale);
                                    } else {
                                        if (window.api && window.api.printSilent) {
                                            window.api.printSilent();
                                        } else {
                                            window.print();
                                        }
                                    }
                                }}
                                className="flex-1 py-3 bg-blue-600 text-white font-bold rounded-xl hover:bg-blue-700 shadow-lg shadow-blue-200 flex items-center justify-center gap-2 transition-all active:scale-95"
                            >
                                {lastSale.customerInfo ? <FileText size={18} /> : <Printer size={18} />}
                                {lastSale.customerInfo ? (t('downloadPDF') || 'Download PDF') : (t('printReceipt') || 'Print Receipt')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
            {/* Manual Quantity Modal */}
            {quantityModal.open && (
                <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/50 backdrop-blur-sm animate-in fade-in duration-200">
                    <div className="bg-white rounded-2xl shadow-xl w-full max-w-sm overflow-hidden animate-in zoom-in-95 duration-200">
                        <div className="p-6">
                            <h3 className="text-xl font-bold text-gray-800 mb-4">Set Quantity ({t(quantityModal.unit)})</h3>
                            <input
                                type="number"
                                step="any"
                                autoFocus
                                value={quantityModal.quantity}
                                onChange={(e) => setQuantityModal({ ...quantityModal, quantity: e.target.value })}
                                onKeyDown={(e) => {
                                    if (e.key === 'Enter') {
                                        setExactQuantity(quantityModal.itemId, quantityModal.quantity);
                                        setQuantityModal({ ...quantityModal, open: false });
                                    }
                                    if (e.key === 'Escape') setQuantityModal({ ...quantityModal, open: false });
                                }}
                                className="w-full text-3xl font-bold text-center py-4 border-2 border-blue-100 rounded-xl focus:border-blue-500 focus:ring-4 focus:ring-blue-500/10 outline-none transition-all"
                            />
                            <div className="grid grid-cols-2 gap-3 mt-6">
                                <button
                                    onClick={() => setQuantityModal({ ...quantityModal, open: false })}
                                    className="py-3 px-4 rounded-xl border border-gray-200 font-bold text-gray-600 hover:bg-gray-50 transition-colors"
                                >
                                    Cancel
                                </button>
                                <button
                                    onClick={() => {
                                        setExactQuantity(quantityModal.itemId, quantityModal.quantity);
                                        setQuantityModal({ ...quantityModal, open: false });
                                    }}
                                    className="py-3 px-4 rounded-xl bg-blue-600 font-bold text-white hover:bg-blue-700 shadow-lg shadow-blue-200 transition-colors"
                                >
                                    Update
                                </button>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default POS;
