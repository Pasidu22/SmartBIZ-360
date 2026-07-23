import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { Search, Trash2, Plus, Minus, ShoppingCart, Eraser, Tag, AlertCircle, CreditCard, Wallet, Smartphone, CheckCircle2, FileText, Printer, ChevronDown, ChevronUp, Clock, Info, Barcode, Check, Share2, Download, Save, ClipboardCopy, Camera, UserPlus, Users, X, Minimize2, Maximize2 } from 'lucide-react';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import * as db from '../services/db';
import * as aiService from '../services/aiService';
import { useLanguage } from '../contexts/LanguageContext';
import { Brain, Star, AlertTriangle, Lightbulb, Percent } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';
import { showAlert, showConfirm, showToast, printReceipt, saveAndShareFile, copyFile } from '../services/nativeService';
import Receipt from '../components/Receipt';
import { generateReceiptPDF } from '../utils/receiptPDF';
import { formatCurrency, formatInputCurrency, unformatCurrency } from '../utils/formatters';

const POS = () => {
    const { t, tEn, language } = useLanguage();
    const { user, businessProfile } = useAuth();
    const [products, setProducts] = useState([]);
    const [cart, setCart] = useState([]);
    const [searchTerm, setSearchTerm] = useState('');
    const [loading, setLoading] = useState(true);
    const [lastSale, setLastSale] = useState(null);
    const [discountModal, setDiscountModal] = useState({ open: false, itemId: null, currentPrice: 0, currentDiscount: 0, cost: 0 });
    const [isOnlineOrder, setIsOnlineOrder] = useState(false);
    const [showOnlineOrderModal, setShowOnlineOrderModal] = useState(false);
    const [billDiscountPercentage, setBillDiscountPercentage] = useState(0);
    const [hasBillDiscount, setHasBillDiscount] = useState(false);
    const [applyTax, setApplyTax] = useState(false);
    const [showReceiptModal, setShowReceiptModal] = useState(false);
    const [quantityModal, setQuantityModal] = useState({ open: false, itemId: null, quantity: '', unit: 'units' });
    const [isScanMode, setIsScanMode] = useState(false);
    const [allCustomers, setAllCustomers] = useState([]);
    const [selectedCustomer, setSelectedCustomer] = useState(null);
    const [customerInsights, setCustomerInsights] = useState(null);
    const [recommendations, setRecommendations] = useState([]);
    const [showCustomerModal, setShowCustomerModal] = useState(false);
    const [customerSearch, setCustomerSearch] = useState('');
    const [cardSize, setCardSize] = useState(4);
    const [selectedCategory, setSelectedCategory] = useState('');
    const searchInputRef = useRef(null);
    const productsRef = useRef(products);
    const lastScannedRef = useRef({ code: null, time: 0 });

    useEffect(() => {
        productsRef.current = products;
    }, [products]);

    const startScan = async () => {
        try {
            document.body.classList.add('barcode-scanner-active');

            await BarcodeScanner.addListener('barcodeScanned', async result => {
                const scannedVal = result.barcode.displayValue;
                const now = Date.now();

                // Debounce logic: Ignore if same code scanned within 1.5 seconds
                if (lastScannedRef.current.code === scannedVal && (now - lastScannedRef.current.time) < 1500) {
                    return;
                }
                lastScannedRef.current = { code: scannedVal, time: now };

                const currentProducts = productsRef.current;
                const product = currentProducts.find(p => p.id.toString() === scannedVal || p.barcode === scannedVal);
                
                if (product) {
                    setCart(prevCart => {
                        const existingItem = prevCart.find(item => item.id === product.id);
                        
                        // If already in cart, do NOT increment quantity (user wants manual control for duplicates)
                        if (existingItem) {
                            showToast(`${product.name} ${t('alreadyInCart') || 'is already in cart'}`);
                            return prevCart;
                        }

                        // Check stock for new item
                        if (!!product.trackStock && product.stock < 1) {
                            showToast(t('notEnoughStock') || 'Not enough stock!');
                            return prevCart;
                        }

                        showToast(`Added: ${product.name}`);
                        return [...prevCart, { ...product, quantity: 1, discount: 0 }];
                    });
                } else {
                    showToast(`${t('productNotFound') || 'Product not found'}: ${scannedVal}`);
                }
            });

            await BarcodeScanner.startScan({
                formats: ['QR_CODE', 'EAN_13', 'EAN_8', 'CODE_128', 'UPC_A', 'UPC_E']
            });
        } catch (error) {
            console.error("Scanner Error:", error);
            setIsScanMode(false);
            stopScan();
        }
    };

    const stopScan = async () => {
        document.body.classList.remove('barcode-scanner-active');
        try {
            await BarcodeScanner.removeAllListeners();
            await BarcodeScanner.stopScan();
        } catch (e) {
            // Ignore error if not scanning
        }
    };

    useEffect(() => {
        if (isScanMode) {
            BarcodeScanner.requestPermissions().then(({ camera }) => {
                if (camera === 'granted' || camera === 'limited') {
                    startScan();
                } else {
                    showAlert('Permission Denied', 'Camera permission is required to scan barcodes.');
                    setIsScanMode(false);
                }
            }).catch(() => setIsScanMode(false));
        } else {
            stopScan();
        }
        return () => {
            stopScan();
        };
    }, [isScanMode]);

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

    useEffect(() => {
        if (selectedCustomer) {
            loadAIInsights(selectedCustomer.id);
        } else {
            setCustomerInsights(null);
            setRecommendations([]);
        }
    }, [selectedCustomer]);

    const loadAIInsights = async (customerId) => {
        try {
            const allInsights = await aiService.getAIInsights();
            const myInsight = allInsights?.customerStats.find(s => s.id === customerId);
            setCustomerInsights(myInsight);
            
            const recs = await aiService.getProductRecommendations(customerId);
            setRecommendations(recs);
        } catch (error) {
            console.error("AI Insights Error:", error);
        }
    };

    const loadProducts = async () => {
        try {
            const data = await db.getProducts();
            setProducts(data || []);
            const customersData = await db.getCustomers();
            setAllCustomers(customersData || []);
        } catch (error) {
            console.error("Error loading products/customers:", error);
        } finally {
            setLoading(false);
        }
    };

    const addToCart = useCallback((product) => {
        setCart(prevCart => {
            const existingItem = prevCart.find(item => item.id === product.id);
            const currentQuantity = existingItem ? existingItem.quantity : 0;

            // Only check stock if tracking is enabled (default true)
            if (!!product.trackStock && currentQuantity + 1 > product.stock) {
                showAlert(t('stockError') || 'Stock Error', t('notEnoughStock') || 'Not enough stock!');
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
            const product = products.find(p => 
                (p.barcode && p.barcode === searchTerm) || 
                p.id.toString() === searchTerm || 
                p.name.toLowerCase().includes(searchTerm.toLowerCase())
            );
            if (product) {
                addToCart(product);
                setSearchTerm('');
            } else {
                showAlert(t('error') || 'Error', t('productNotFound') || 'Product not found!');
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
                    if (!!product.trackStock && newQuantity > product.stock) {
                        showAlert(t('stockError') || 'Stock Error', t('notEnoughStock') || 'Not enough stock!');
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
                if (!!product.trackStock && qty > product.stock) {
                    showAlert(t('stockError') || 'Stock Error', t('notEnoughStock') || 'Not enough stock!');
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

    const handleWhatsAppShare = (sale) => {
        const businessName = businessProfile?.name || "SmartBIZ 360";
        const orderId = new Date(sale.timestamp).getTime().toString().slice(-6);
        const dateStr = new Date(sale.timestamp).toLocaleString();

        let message = `*${businessName}* - Bill Summary\n`;
        message += `Order ID: #${orderId}\n`;
        message += `Date: ${dateStr}\n`;
        message += `--------------------------\n`;

        sale.items.forEach(item => {
            const price = item.price - (item.discount || 0);
            message += `${item.name} x ${item.quantity} ${item.unit || ''}: ${formatCurrency(price * item.quantity)}\n`;
        });

        message += `--------------------------\n`;
        if (sale.discount > 0) message += `Disc.: ${formatCurrency(sale.discount)}\n`;
        if (sale.taxAmount > 0) message += `Tax: ${formatCurrency(sale.taxAmount)}\n`;
        if (sale.deliveryFee > 0) message += `Deliv. Fee: ${formatCurrency(sale.deliveryFee)}\n`;
        message += `*Total: ${formatCurrency(sale.total)}*`;

        if (sale.customerInfo) {
            message += `\n\n*Customer Details:*\n`;
            if (sale.customerInfo.name) message += `Name: ${sale.customerInfo.name}\n`;
            if (sale.customerInfo.phone) message += `Tel: ${sale.customerInfo.phone}\n`;
            if (sale.customerInfo.address) message += `Addr: ${sale.customerInfo.address}\n`;
        }

        message += `\n\n_Powered by SmartBIZ 360_`;

        const encodedMsg = encodeURIComponent(message);
        const whatsappUrl = `https://web.whatsapp.com/send?text=${encodedMsg}`;
        window.open(whatsappUrl, '_blank');
    };

    const [copyToast, setCopyToast] = useState(false);

    const handleCopyPDF = async (sale) => {
        const result = generateReceiptPDF(sale, businessProfile, t, tEn);
        if (result && result.doc) {
            const copyResult = await copyFile(result.doc.output('blob'), result.fileName);
            if (copyResult.success) {
                setCopyToast(true);
                setTimeout(() => setCopyToast(false), 3000);
            } else {
                console.error('Failed to copy PDF:', copyResult.error);
                showAlert(t('error') || 'Error', t('failedToCopyPDF') || 'Failed to copy PDF to clipboard.');
            }
        }
    };

    const generatePDF = async (sale) => {
        const result = generateReceiptPDF(sale, businessProfile, t, tEn);
        if (result && result.doc) {
            await saveAndShareFile(result.doc.output('blob'), result.fileName);
        }
    };

    const [customerDetails, setCustomerDetails] = useState({ name: '', phone: '', address: '' });
    const [deliveryFee, setDeliveryFee] = useState(0);
    const [paymentMethod, setPaymentMethod] = useState('cash'); // cash, card, transfer, cod
    const [isDeliveryCOD, setIsDeliveryCOD] = useState(false); // If true, delivery fee is NOT added to bill total but shown as separate due
    const [cashReceived, setCashReceived] = useState(0);
    const [isCartExpanded, setIsCartExpanded] = useState(false);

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

        if (paymentMethod === 'cash' && parseFloat(cashReceived || 0) < grandTotal) {
            showAlert(
                t('error') || 'Error',
                language === 'si'
                    ? `කරුණාකර ලැබුණු මුදල ඇතුළත් කරන්න! මුළු එකතුව LKR ${grandTotal.toFixed(2)} කි.`
                    : `Please enter the cash received amount! Grand total is LKR ${grandTotal.toFixed(2)}.`
            );
            return;
        }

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
                customerInfo: isOnlineOrder 
                    ? { ...customerDetails, isDeliveryCOD } 
                    : (selectedCustomer ? { name: selectedCustomer.name } : null),
                paymentMethod: paymentMethod,
                cashReceived: paymentMethod === 'cash' ? parseFloat(cashReceived || 0) : 0,
                changeAmount: paymentMethod === 'cash' ? Math.max(0, parseFloat(cashReceived || 0) - grandTotal) : 0,
                status: 'completed',
                cashier: user?.username || 'Admin'
            };

            // 1. Add Sale to DB
            if (paymentMethod === 'credit') {
                if (!selectedCustomer) {
                    showAlert(t('error'), 'Please select a customer for credit sales.');
                    return;
                }
                const saleWithCustomer = { ...saleData, customerId: selectedCustomer.id };
                await db.addCreditSale(selectedCustomer.id, saleWithCustomer);
            } else {
                await db.addSale(saleData);
            }

            // 2. Automated Printing / Saving (PC Only)
            if (!window.Capacitor) {
                if (isOnlineOrder) {
                    // For Online Orders, we wait for the user to click "Save & Share" 
                    // in the modal for a better consolidated experience
                } else {
                    // For Regular Sales on PC, try to print automatically
                    const printSuccess = await printReceipt();
                    if (!printSuccess) {
                        // If no printer, automatically trigger PDF save popup
                        await generatePDF(saleData);
                    }
                }
            }

            // 3. Update Stock
            for (const item of cart) {
                if (!!item.trackStock) {
                    const product = products.find(p => p.id === item.id);
                    if (product) {
                        const newStock = Math.max(0, product.stock - item.quantity);
                        await db.updateProduct({ ...product, stock: newStock });
                    }
                }
            }

            setLastSale(saleData);
            setShowReceiptModal(true); // Open the modal
            setCart([]);
            setCashReceived(0);
            setCustomerDetails({ name: '', phone: '', address: '' });
            setSelectedCustomer(null);
            setBillDiscountPercentage(0);
            setHasBillDiscount(false);
            setIsOnlineOrder(false);
            setDeliveryFee(0);
            loadProducts();

            // 3. Printing logic will now be handled inside the Modal
        } catch (error) {
            console.error("Checkout failed:", error);
            showAlert(t('error') || 'Error', t('saleFailed') || 'Checkout failed. Please try again.');
        }
    };

    const handlePrintLastSale = () => {
        if (lastSale) {
            if (isOnlineOrder) {
                generatePDF(lastSale);
            } else {
                if (printReceipt) {
                    printReceipt();
                } else {
                    window.print();
                }
            }
        }
    };

    const uniqueCategories = useMemo(() => {
        return Array.from(new Set(products.filter(p => !p.isRawMaterial).map(p => p.category).filter(Boolean)));
    }, [products]);

    const filteredProducts = products.filter(product =>
        !product.isRawMaterial &&
        (selectedCategory === '' || product.category === selectedCategory) &&
        (product.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
        product.id.toString().includes(searchTerm))
    );

    return (
        <>
            <div className={`h-full flex flex-col lg:flex-row gap-4 lg:gap-6 no-print overflow-y-auto lg:overflow-hidden pb-20 lg:pb-0 ${isScanMode ? 'scanner-hide' : 'opacity-100 transition-opacity duration-300'}`}>
                {/* Left Side: Product Grid */}
                <div className="flex-none lg:flex-1 flex flex-col gap-4 lg:gap-6 lg:overflow-hidden h-auto lg:h-full">

                    {window.Capacitor && window.innerWidth < 1024 && (
                        <div className="bg-white p-1.5 flex rounded-xl shadow-sm border border-gray-100 shrink-0">
                            <button onClick={() => setIsScanMode(false)} className={`flex-1 py-2 font-bold rounded-lg transition-colors ${!isScanMode ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:bg-gray-50'}`}>Manual Add</button>
                            <button onClick={() => setIsScanMode(true)} className={`flex-1 py-2 font-bold rounded-lg flex justify-center items-center gap-2 transition-colors ${isScanMode ? 'bg-blue-100 text-blue-700' : 'text-gray-500 hover:bg-gray-50'}`}>
                                <Camera size={18} /> Auto Scan
                            </button>
                        </div>
                    )}

                    <div className="bg-white p-3 rounded-xl shadow-sm border border-gray-100 shrink-0 flex items-center gap-4">
                        {/* Search Input (flexible width, left side) */}
                        <div className="relative flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                            <input
                                ref={searchInputRef}
                                type="text"
                                placeholder={window.innerWidth < 1024 ? t('searchPlaceholder') : (t('searchPlaceholder').split('/')[0].trim() + '...') }
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={handleKeyDown}
                                className="w-full pl-9 pr-12 sm:pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm font-bold"
                                autoFocus
                            />
                            <div className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 flex items-center gap-1 pointer-events-none">
                                <Barcode size={18} />
                                <span className="text-[9px] hidden sm:inline font-black uppercase">Scan</span>
                            </div>
                        </div>

                        {/* Card Size Slider (right side) */}
                        <div className="flex items-center gap-2 border-l border-gray-100 pl-4 shrink-0 select-none">
                            <span className="text-[10px] font-black text-gray-400 uppercase tracking-wider">Size</span>
                            <input
                                type="range"
                                min="1"
                                max="5"
                                value={cardSize}
                                onChange={(e) => setCardSize(parseInt(e.target.value))}
                                className="w-20 accent-blue-600 h-1 bg-gray-200 rounded-lg appearance-none cursor-pointer"
                                title="Adjust product card size"
                            />
                        </div>
                    </div>

                    {/* Scrollable Categories List */}
                    {uniqueCategories.length > 0 && (
                        <div 
                            className="flex items-center gap-1.5 overflow-x-auto pb-1 shrink-0 select-none -mt-2 px-1"
                            style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}
                        >
                            <button
                                onClick={() => setSelectedCategory('')}
                                className={`px-3 py-1 text-xs font-bold rounded-full border transition-all ${selectedCategory === '' ? 'bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-500/20' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'}`}
                            >
                                All
                            </button>
                            {uniqueCategories.map(cat => (
                                <button
                                    key={cat}
                                    onClick={() => setSelectedCategory(selectedCategory === cat ? '' : cat)}
                                    className={`px-3 py-1 text-xs font-bold rounded-full border transition-all whitespace-nowrap ${selectedCategory === cat ? 'bg-blue-600 text-white border-blue-600 shadow-sm shadow-blue-500/20' : 'bg-white text-gray-500 border-gray-200 hover:border-gray-300'}`}
                                >
                                    {cat}
                                </button>
                            ))}
                        </div>
                    )}

                    <div className="flex-1 overflow-y-auto min-h-0">
                        {loading ? (
                            <div className="flex items-center justify-center h-full text-gray-500">{t('loading')}</div>
                        ) : filteredProducts.length === 0 ? (
                            <div className="flex items-center justify-center h-full text-gray-500">{t('noProducts')}</div>
                        ) : (
                            (() => {
                                const cols = 7 - cardSize;
                                const getCardStyle = (colsCount) => {
                                    const stylesMap = {
                                        6: {
                                            padding: 'p-1.5',
                                            height: 'h-20 lg:h-22',
                                            title: 'text-[9px] leading-tight font-bold line-clamp-2',
                                            stock: 'text-[8px] mt-0.5 leading-none',
                                            price: 'text-[10px] font-extrabold text-blue-600'
                                        },
                                        5: {
                                            padding: 'p-2',
                                            height: 'h-22 lg:h-24',
                                            title: 'text-[10px] leading-tight font-bold line-clamp-2',
                                            stock: 'text-[9px] mt-0.5 leading-none',
                                            price: 'text-xs font-extrabold text-blue-600'
                                        },
                                        4: {
                                            padding: 'p-2.5',
                                            height: 'h-24 lg:h-26',
                                            title: 'text-[11px] leading-snug font-bold line-clamp-2',
                                            stock: 'text-[10px] mt-1',
                                            price: 'text-xs lg:text-sm font-extrabold text-blue-600'
                                        },
                                        3: {
                                            padding: 'p-3 lg:p-4',
                                            height: 'h-28 lg:h-32',
                                            title: 'font-bold text-sm text-gray-800 line-clamp-2',
                                            stock: 'text-xs text-gray-500 mt-1',
                                            price: 'text-base font-black text-blue-600'
                                        },
                                        2: {
                                            padding: 'p-4 lg:p-5',
                                            height: 'h-32 lg:h-36',
                                            title: 'font-bold text-base text-gray-800 line-clamp-2',
                                            stock: 'text-sm text-gray-500 mt-1',
                                            price: 'text-lg lg:text-xl font-black text-blue-600'
                                        }
                                    };
                                    return stylesMap[colsCount] || stylesMap[3];
                                };
                                const cardStyle = getCardStyle(cols);

                                return (
                                    <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
                                        {filteredProducts.map(product => {
                                            const cartItem = cart.find(item => item.id === product.id);
                                            const quantityInCart = cartItem ? cartItem.quantity : 0;
                                            const availableStock = Math.max(0, product.stock - quantityInCart);
                                            const isOutOfStock = !!product.trackStock && availableStock <= 0;

                                            return (
                                                <button
                                                    key={product.id}
                                                    onClick={() => addToCart(product)}
                                                    disabled={isOutOfStock}
                                                    className={`bg-white ${cardStyle.padding} rounded-xl shadow-sm border border-gray-100 hover:shadow-md transition-all text-left flex flex-col justify-between ${cardStyle.height} ${isOutOfStock ? 'opacity-50 cursor-not-allowed' : ''}`}
                                                >
                                                    <div className="w-full">
                                                        <h3 className={`${cardStyle.title}`}>{product.name}</h3>
                                                        {!!product.trackStock ? (
                                                            <p className={`${cardStyle.stock} ${availableStock === 0 ? 'text-red-500 font-bold' : 'text-gray-500'}`}>
                                                                {availableStock} {t(product.unit || 'units')} {t('inStock')}
                                                            </p>
                                                        ) : (
                                                            <p className={`${cardStyle.stock} text-blue-600 font-bold flex items-center gap-0.5`}>
                                                                <span className="text-xs">∞</span> {t('serviceUnlimited')}
                                                            </p>
                                                        )}
                                                    </div>
                                                    <div className={`font-bold text-blue-600 ${cardStyle.price}`}>
                                                        {formatCurrency(product.price)}
                                                    </div>
                                                </button>
                                            );
                                        })}
                                    </div>
                                );
                            })())}
                    </div>
                </div>

                {/* Right Side: Cart Sidebar */}
                <div className="w-full lg:w-96 bg-white rounded-xl shadow-lg border border-gray-100 flex flex-col h-auto lg:h-full lg:overflow-hidden">

                        <div className="p-4 lg:p-6 border-b border-gray-100 flex justify-between items-center w-full shrink-0">
                            <h2 className="text-xl font-bold text-gray-800 flex items-center gap-2">
                                <ShoppingCart size={22} />
                                {t('currentOrder')}
                            </h2>
                            <div className="flex items-center gap-2">
                                {/* Customer Quick Badge */}
                                {selectedCustomer && (
                                    <div className="flex bg-blue-50 px-3 py-1.5 rounded-xl border border-blue-100 items-center gap-2 animate-in zoom-in duration-300">
                                        <div className="p-1 bg-blue-600 text-white rounded-lg">
                                            <Users size={14} />
                                        </div>
                                        <div className="flex flex-col">
                                            <span className="text-[10px] font-black text-blue-600 leading-none">{selectedCustomer.name}</span>
                                            <span className="text-[9px] font-bold text-gray-500 leading-none mt-0.5">{t('creditBalance')}: {formatCurrency(selectedCustomer.creditBalance)}</span>
                                        </div>
                                        <button onClick={() => setSelectedCustomer(null)} className="ml-1 text-gray-300 hover:text-red-500">
                                            <X size={14} />
                                        </button>
                                    </div>
                                )}
                                {cart.length > 0 && (
                                    <button
                                        onClick={() => setIsCartExpanded(!isCartExpanded)}
                                        className="p-1.5 bg-gray-100 hover:bg-blue-50 hover:text-blue-600 rounded-lg text-gray-500 transition-all active:scale-90"
                                        title={isCartExpanded ? 'Minimize Cart List' : 'Expand Cart List'}
                                    >
                                        {isCartExpanded ? <Minimize2 size={16} /> : <Maximize2 size={16} />}
                                    </button>
                                )}
                            </div>
                        </div>

                    {/* AI Smart Hint for POS */}
                    {selectedCustomer && (customerInsights || recommendations.length > 0) && (
                        <div className="px-4 pb-2 -mt-2 animate-in slide-in-from-top-2 duration-300 shrink-0">
                            <div className="bg-gradient-to-r from-blue-50 to-indigo-50 border border-blue-100 rounded-xl p-2.5 flex items-start gap-3">
                                <div className="p-1.5 bg-white border border-blue-100 text-blue-600 rounded-lg shadow-sm">
                                    <Brain size={16} className="animate-pulse" />
                                </div>
                                <div className="flex-1">
                                    {customerInsights?.aiStatus === 'due_soon' && (
                                        <p className="text-[10px] text-blue-700 font-bold leading-tight mb-1">
                                            {t('dueSoonVisit')}! {t('predictedVisit')}: {new Date(customerInsights.predictedNextVisit).toLocaleDateString()}
                                        </p>
                                    )}
                                    {recommendations.length > 0 && (
                                        <div className="flex flex-wrap gap-1 items-center">
                                            <Lightbulb size={10} className="text-orange-500" />
                                            <p className="text-[9px] text-gray-500 font-medium">{t('buyNow')}?</p>
                                            {recommendations.map((rec, i) => (
                                                <span key={i} className="text-[9px] bg-blue-100 text-blue-700 px-1.5 py-0.5 rounded-md font-bold">
                                                    {rec}
                                                </span>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            </div>
                        </div>
                    )}

                    <div className="flex-1 overflow-y-auto p-4 space-y-4 chat-scrollbar min-h-0">
                        {cart.length === 0 ? (
                            <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-2">
                                <ShoppingCart size={48} className="opacity-20" />
                                <p>{t('cartEmpty')}</p>
                            </div>
                        ) : (
                            <div className="grid grid-cols-2 gap-2">
                                {cart.map(item => {
                                    const originalTotal = item.price * item.quantity;
                                    const discount = (item.discount || 0) * item.quantity;
                                    const finalPrice = originalTotal - discount;

                                    return (
                                        <div key={item.id} className="relative group bg-gray-50 p-2 rounded-xl border border-gray-100 hover:border-blue-200 transition-all flex flex-col justify-between">
                                            <div className="cursor-pointer" onClick={() => openDiscountModal(item)}>
                                                <h4 className="font-bold text-xs text-gray-800 line-clamp-1 group-hover:text-blue-600" title={item.name}>
                                                    {item.name}
                                                </h4>
                                                <div className="flex items-center gap-1 mt-1">
                                                    <span className="font-extrabold text-blue-600 text-xs">{formatCurrency(finalPrice)}</span>
                                                    {!item.discount && (
                                                        <button
                                                            onClick={(e) => { e.stopPropagation(); openDiscountModal(item); }}
                                                            className="text-[9px] font-black text-blue-500 hover:text-blue-700 bg-blue-50 px-1 rounded uppercase tracking-tighter"
                                                        >
                                                            +%
                                                        </button>
                                                    )}
                                                </div>
                                                {item.discount > 0 && (
                                                    <div className="text-[9px] text-green-600 font-bold bg-green-50 inline-block px-1 rounded mt-0.5">
                                                        -{formatCurrency(discount)}
                                                    </div>
                                                )}
                                            </div>

                                            <div className="flex justify-between items-center mt-2 pt-1 border-t border-gray-200/50">
                                                <button
                                                    onClick={() => removeFromCart(item.id)}
                                                    className="text-red-400 hover:text-red-600 p-1 rounded hover:bg-red-50"
                                                >
                                                    <Trash2 size={12} />
                                                </button>
                                                <div className="flex items-center bg-white rounded-lg border border-gray-200 p-0.5 scale-[0.85] origin-right">
                                                    <button
                                                        onClick={() => updateQuantity(item.id, -1)}
                                                        className="p-0.5 hover:bg-gray-100 rounded text-gray-600"
                                                    >
                                                        <Minus size={10} />
                                                    </button>
                                                    <span
                                                        onClick={() => setQuantityModal({ open: true, itemId: item.id, quantity: item.quantity.toString(), unit: item.unit })}
                                                        className="w-10 text-center text-[10px] font-black cursor-pointer hover:bg-white rounded transition-colors"
                                                    >
                                                        {item.quantity}
                                                    </span>
                                                    <button
                                                        onClick={() => updateQuantity(item.id, 1)}
                                                        className="p-0.5 hover:bg-gray-100 rounded text-gray-600"
                                                    >
                                                        <Plus size={10} />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>

                    {/* Bottom Container: Checkout Side (Compact and non-scrollable) */}
                    <div className="shrink-0 p-4 bg-gray-50 border-t border-gray-100 space-y-2.5">
                    {/* Row 1: Online Order Toggle & Bill Discount Toggle */}
                    <div className="grid grid-cols-2 gap-2 shrink-0">
                        {/* Online Order Toggle */}
                        <div className="flex justify-between items-center bg-blue-50/55 p-2 rounded-xl border border-blue-100">
                            <span className="text-[11px] font-extrabold text-blue-800 flex items-center gap-1 select-none">
                                <FileText size={12} /> {isOnlineOrder ? 'Delivery' : 'Online'}
                            </span>
                            <div className="flex items-center gap-1.5">
                                {isOnlineOrder && (
                                    <button
                                        type="button"
                                        onClick={() => setShowOnlineOrderModal(true)}
                                        className="text-[9px] bg-blue-600 text-white px-1.5 py-0.5 rounded font-bold hover:bg-blue-700 transition-all"
                                        title="Edit Delivery details"
                                    >
                                        Edit
                                    </button>
                                )}
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={isOnlineOrder}
                                        onChange={(e) => {
                                            const checked = e.target.checked;
                                            setIsOnlineOrder(checked);
                                            if (checked) {
                                                setShowOnlineOrderModal(true);
                                                if (selectedCustomer) {
                                                    setCustomerDetails({
                                                        name: selectedCustomer.name,
                                                        phone: selectedCustomer.phone || '',
                                                        address: selectedCustomer.address || ''
                                                    });
                                                }
                                            }
                                        }}
                                        className="sr-only peer"
                                    />
                                    <div className="w-7 h-3.5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-2.5 after:w-2.5 after:transition-all peer-checked:bg-blue-600 relative"></div>
                                </label>
                            </div>
                        </div>

                        {/* Bill Discount Toggle */}
                        <div className="flex justify-between items-center bg-white p-2 rounded-xl border border-gray-200">
                            <span className="text-[11px] font-extrabold text-gray-500 flex items-center gap-1 select-none">
                                <Percent size={12} /> Discount
                            </span>
                            <div className="flex items-center gap-1.5">
                                <label className="relative inline-flex items-center cursor-pointer">
                                    <input
                                        type="checkbox"
                                        checked={hasBillDiscount}
                                        onChange={(e) => {
                                            setHasBillDiscount(e.target.checked);
                                            if (!e.target.checked) {
                                                setBillDiscountPercentage(0);
                                            }
                                        }}
                                        className="sr-only peer"
                                    />
                                    <div className="w-7 h-3.5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[1px] after:left-[1px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-2.5 after:w-2.5 after:transition-all peer-checked:bg-blue-600 relative"></div>
                                </label>
                                {hasBillDiscount && (
                                    <div className="flex items-center gap-0.5 animate-in slide-in-from-right-1 duration-150">
                                        <input
                                            type="text"
                                            value={billDiscountPercentage || ''}
                                            onChange={(e) => {
                                                const val = e.target.value.replace(/[^\d.]/g, '');
                                                const parts = val.split('.');
                                                if (parts.length <= 2) {
                                                    setBillDiscountPercentage(val);
                                                }
                                            }}
                                            className="w-8 text-right p-0.5 text-[10px] border border-gray-200 rounded outline-none focus:border-blue-500 bg-gray-50 font-bold"
                                            placeholder="0"
                                        />
                                        <span className="text-[9px] text-gray-400">%</span>
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Row 2: Payment Method Dropdown & Cash Input */}
                    <div className="space-y-2 shrink-0">
                        <div className="flex justify-between items-center bg-white p-2 rounded-xl border border-gray-200">
                            <label className="text-[11px] font-extrabold text-gray-500 uppercase tracking-wide flex items-center gap-1 select-none">
                                <CreditCard size={12} /> {t('paymentMethod') || 'Payment Method'}
                            </label>
                            <select
                                value={paymentMethod}
                                onChange={(e) => setPaymentMethod(e.target.value)}
                                className="text-[11px] font-bold border border-gray-200 rounded-lg p-1 outline-none bg-white text-gray-700 focus:border-blue-500"
                            >
                                <option value="cash">CASH (මුදල්)</option>
                                <option value="card">CARD (කාඩ්පත්)</option>
                                <option value="transfer">TRANSFER (බැංකු හර)</option>
                            </select>
                        </div>

                        {paymentMethod === 'cash' && (
                            <div className="p-2 bg-white border border-gray-200 rounded-xl flex items-center justify-between gap-2 text-xs animate-in slide-in-from-top-1 duration-150">
                                <div className="flex items-center gap-1.5">
                                    <span className="font-bold text-gray-500 uppercase tracking-tighter text-[10px] select-none">ලැබුණු මුදල</span>
                                    <input
                                        type="text"
                                        value={cashReceived === 0 ? '' : formatInputCurrency(cashReceived)}
                                        onChange={(e) => {
                                            setCashReceived(unformatCurrency(e.target.value));
                                        }}
                                        onFocus={(e) => e.target.select()}
                                        className="w-28 p-1 text-right font-black border border-gray-200 rounded outline-none focus:border-blue-500 text-xs bg-gray-50 font-mono text-gray-800"
                                        placeholder="0.00"
                                    />
                                </div>
                                <div className="font-bold text-right text-gray-700 flex items-center gap-1">
                                    <span className="text-[10px] text-gray-400 uppercase select-none">ඉතිරි මුදල</span>
                                    <span className={`font-mono text-xs ${cashReceived - grandTotal >= 0 ? 'text-green-600 font-bold' : 'text-red-500 font-bold'}`}>
                                        {formatCurrency(Math.max(0, cashReceived - grandTotal))}
                                    </span>
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Row 3: Totals & Checkout Button */}
                    <div className="border-t border-gray-200 pt-2.5 space-y-2 shrink-0">
                        <div className="space-y-1 text-xs">
                            <div className="flex justify-between items-center text-gray-500 font-medium">
                                <span>{t('subtotal')}</span>
                                <span className="font-mono">{formatCurrency(cartTotalAfterItemDiscounts)}</span>
                            </div>

                            {/* Tax Toggle */}
                            {businessProfile?.taxRate > 0 && (
                                <div className="flex items-center justify-between py-0.5">
                                    <span className="text-gray-500 font-medium">{t('applyTax')} ({businessProfile?.taxRate || 0}%)</span>
                                    <label className="relative inline-flex items-center cursor-pointer scale-[0.8]">
                                        <input
                                            type="checkbox"
                                            checked={applyTax}
                                            onChange={(e) => setApplyTax(e.target.checked)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-7 h-3.5 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:bg-white after:border-gray-300 after:border after:rounded-full after:h-2.5 after:w-2.5 after:transition-all peer-checked:bg-blue-600 relative"></div>
                                    </label>
                                </div>
                            )}

                            {/* Calculations lines */}
                            {billDiscountAmount > 0 && (
                                <div className="flex justify-between items-center text-green-600 font-medium">
                                    <span>{t('billDiscount')} ({billDiscountPercentage}%)</span>
                                    <span className="font-mono">- {formatCurrency(billDiscountAmount)}</span>
                                </div>
                            )}

                            {taxAmount > 0 && (
                                <div className="flex justify-between items-center text-gray-500 font-medium">
                                    <span>{t('tax')} ({businessProfile?.taxRate || 0}%)</span>
                                    <span className="font-mono">+ {formatCurrency(taxAmount)}</span>
                                </div>
                            )}

                            {isOnlineOrder && deliveryFee > 0 && (
                                <div className="flex justify-between items-center text-blue-600 font-medium">
                                    <span>{t('deliveryFee') || 'Delivery Fee'}</span>
                                    <span className="font-mono">+ {formatCurrency(deliveryFee)}</span>
                                </div>
                            )}
                        </div>

                        <div className="flex justify-between items-center text-lg font-bold text-gray-800 border-t border-gray-100 pt-1.5">
                            <span>{t('total')}</span>
                            <span className="font-mono text-xl font-black">{formatCurrency(grandTotal)}</span>
                        </div>

                        <button
                            onClick={handleCheckout}
                            disabled={cart.length === 0 || (paymentMethod === 'cash' && cashReceived > 0 && cashReceived < grandTotal)}
                            className="w-full py-3 bg-premium-gradient text-white font-bold rounded-xl shadow-lg shadow-blue-500/20 hover:brightness-110 active:scale-[0.98] transition-all text-sm flex items-center justify-center gap-2"
                        >
                            {isOnlineOrder ? (t('saveAndDownloadPDF') || 'Process Order & PDF') : 'Checkout'}
                        </button>
                    </div>
                </div>
            </div>
        </div>

            {/* Discount Modal */}
            {discountModal.open && createPortal(
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-[1100] p-4 top-safe-top bottom-safe-bottom animate-in fade-in duration-300">
                    <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm flex flex-col animate-in fade-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 sm:zoom-in duration-300 overflow-hidden">
                        <div className="flex justify-between items-center p-6 pb-2 shrink-0">
                            <h3 className="text-xl font-extrabold text-gray-900 tracking-tight">{t('applyDiscount')}</h3>
                            <button
                                onClick={() => setDiscountModal({ ...discountModal, open: false })}
                                className="text-gray-400 hover:text-gray-600 transition-colors"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <div className="p-6 pt-2 space-y-6">
                            <div className="space-y-2">
                                <label className="block text-sm font-bold text-gray-700 uppercase tracking-wider">{t('discountAmount')} (LKR)</label>
                                <div className="relative">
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
                                        className="w-full pl-4 pr-12 py-4 bg-gray-50 border-2 border-transparent focus:border-blue-500 focus:bg-white rounded-2xl outline-none font-black text-2xl text-blue-600 transition-all placeholder:text-gray-300"
                                        placeholder="0.00"
                                    />
                                    <span className="absolute right-4 top-1/2 -translate-y-1/2 font-black text-gray-400">LKR</span>
                                </div>
                            </div>

                            {/* Cost & Profit Calculation Validation */}
                            <div className="bg-gray-50 p-4 rounded-2xl border border-gray-100 space-y-3">
                                <div className="flex justify-between text-xs font-bold text-gray-500 uppercase tracking-widest">
                                    <span>{t('originalPrice')}:</span>
                                    <span className="text-gray-800">{formatCurrency(discountModal.currentPrice)}</span>
                                </div>
                                <div className="flex justify-between text-base font-black text-blue-600 border-t border-gray-200 pt-3">
                                    <span>{t('finalPrice')}:</span>
                                    <span className="text-xl">{formatCurrency(discountModal.currentPrice - discountModal.currentDiscount)}</span>
                                </div>

                                {(discountModal.currentPrice - discountModal.currentDiscount) < discountModal.cost ? (
                                    <div className="flex items-center gap-2 text-red-600 font-black mt-2 bg-red-50 p-3 rounded-xl border border-red-100 animate-pulse">
                                        <AlertCircle size={18} />
                                        <span className="text-xs uppercase tracking-tighter">{t('lossWarning')}</span>
                                    </div>
                                ) : (
                                    <div className="flex items-center gap-2 text-green-600 font-black text-[10px] bg-green-50 p-2 rounded-xl border border-green-100 uppercase tracking-widest">
                                        <CheckCircle2 size={14} />
                                        <span>{t('profitCheck')}: OK (Margin: {(((discountModal.currentPrice - discountModal.currentDiscount) - discountModal.cost) / (discountModal.currentPrice - discountModal.currentDiscount || 1) * 100).toFixed(0)}%)</span>
                                    </div>
                                )}
                            </div>

                            <div className="flex flex-col-reverse gap-3">
                                <button
                                    onClick={() => setDiscountModal({ ...discountModal, open: false })}
                                    className="w-full py-3.5 text-gray-600 font-bold hover:bg-gray-100 rounded-xl text-sm transition-all active:scale-95"
                                >
                                    {t('cancel')}
                                </button>
                                <button
                                    onClick={() => applyDiscount(discountModal.currentDiscount)}
                                    className="btn-premium w-full py-4 text-white font-black rounded-xl text-sm shadow-[0_8px_16px_-4px_rgba(59,130,246,0.4)] active:scale-95 transition-all"
                                >
                                    {t('applyDiscount')}
                                </button>
                            </div>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Online Order Details Modal */}
            {showOnlineOrderModal && createPortal(
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-[1100] p-4">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md flex flex-col overflow-hidden max-h-[90vh] animate-in zoom-in-95 duration-200">
                        {/* Modal Header */}
                        <div className="bg-gradient-to-r from-blue-600 to-cyan-500 p-5 text-white flex justify-between items-center shrink-0">
                            <div>
                                <h3 className="text-lg font-black flex items-center gap-2">
                                    <FileText size={20} /> {t('onlineOrderMode') || 'Online Order Details'}
                                </h3>
                                <p className="text-blue-100 text-xs mt-0.5 font-medium">Customer delivery & shipping settings</p>
                            </div>
                            <button
                                onClick={() => setShowOnlineOrderModal(false)}
                                className="p-1 bg-white/20 hover:bg-white/30 rounded-lg text-white transition-colors"
                            >
                                <X size={18} />
                            </button>
                        </div>

                        {/* Modal Body */}
                        <div className="p-6 space-y-4 overflow-y-auto flex-1">
                            <div>
                                <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Customer Name</label>
                                <input
                                    type="text"
                                    placeholder="Enter customer name"
                                    value={customerDetails.name}
                                    onChange={(e) => setCustomerDetails({ ...customerDetails, name: e.target.value })}
                                    className="w-full p-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-bold animate-none"
                                />
                            </div>

                            <div>
                                <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Phone Number</label>
                                <input
                                    type="text"
                                    placeholder="Enter phone number"
                                    value={customerDetails.phone}
                                    onChange={(e) => setCustomerDetails({ ...customerDetails, phone: e.target.value })}
                                    className="w-full p-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-mono font-bold animate-none"
                                />
                            </div>

                            <div>
                                <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Delivery Address</label>
                                <textarea
                                    placeholder="Enter full delivery address"
                                    value={customerDetails.address}
                                    onChange={(e) => setCustomerDetails({ ...customerDetails, address: e.target.value })}
                                    rows="3"
                                    className="w-full p-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none resize-none font-bold animate-none"
                                />
                            </div>

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest mb-1">Delivery Fee (LKR)</label>
                                    <input
                                        type="text"
                                        value={formatInputCurrency(deliveryFee)}
                                        onChange={(e) => {
                                            setDeliveryFee(unformatCurrency(e.target.value));
                                        }}
                                        className="w-full p-2.5 text-sm border border-gray-200 rounded-xl focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-bold animate-none"
                                        placeholder="0.00"
                                    />
                                </div>
                                <div className="flex flex-col justify-end">
                                    <label className="flex items-center gap-2 cursor-pointer mb-2 select-none relative">
                                        <input
                                            type="checkbox"
                                            checked={isDeliveryCOD}
                                            onChange={(e) => setIsDeliveryCOD(e.target.checked)}
                                            className="sr-only peer"
                                        />
                                        <div className="w-8 h-4 bg-gray-200 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:bg-white after:border-gray-300 after:border after:rounded-full after:h-3 after:w-3 after:transition-all peer-checked:bg-blue-600 relative"></div>
                                        <span className="text-[10px] font-black text-gray-500 uppercase tracking-wider">COD Delivery</span>
                                    </label>
                                </div>
                            </div>
                        </div>

                        {/* Modal Footer */}
                        <div className="p-4 bg-gray-50 border-t border-gray-150 flex justify-end gap-2 shrink-0">
                            <button
                                type="button"
                                onClick={() => {
                                    if (!customerDetails.name && !customerDetails.phone) {
                                        setIsOnlineOrder(false);
                                    }
                                    setShowOnlineOrderModal(false);
                                }}
                                className="px-4 py-2 border border-gray-250 text-gray-500 font-bold rounded-xl hover:bg-gray-100 text-xs transition-colors"
                            >
                                {t('cancel')}
                            </button>
                            <button
                                type="button"
                                onClick={() => {
                                    setIsOnlineOrder(true);
                                    setShowOnlineOrderModal(false);
                                }}
                                className="btn-premium px-5 py-2 text-white font-bold rounded-xl shadow-md text-xs active:scale-95 transition-all"
                            >
                                <Check size={14} /> {t('saveDetails') || 'Save Details'}
                            </button>
                        </div>
                    </div>
                </div>,
                document.body
            )}

            {/* Scanner Overlay UI (Bottom Sheet) */}
            {isScanMode && (
                <div className="fixed inset-0 z-50 flex flex-col pointer-events-none">
                    {/* Dark overlay with clear cutout for scanner targeting */}
                    <div className="flex-1 relative flex items-center justify-center pointer-events-none">
                        <div className="absolute inset-0 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] z-[-1] pointer-events-none"></div>

                        <div className="w-64 h-64 border-2 border-blue-500 rounded-2xl relative pointer-events-none">
                            {/* Corner brackets */}
                            <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-xl pointer-events-none"></div>
                            <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-xl pointer-events-none"></div>
                            <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-xl pointer-events-none"></div>
                            <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-xl pointer-events-none"></div>

                            {/* Scanning line animation */}
                            <div className="absolute left-0 right-0 h-0.5 bg-blue-500 shadow-[0_0_8px_2px_rgba(59,130,246,0.5)] animate-[scan_2s_ease-in-out_infinite] pointer-events-none"></div>
                        </div>

                        {/* Top Close Button */}
                        <button
                            onClick={() => setIsScanMode(false)}
                            className="absolute top-safe-top right-4 mt-4 bg-black/60 text-white p-3 rounded-full pointer-events-auto backdrop-blur-md active:scale-95 transition-transform shadow-lg border border-white/20"
                        >
                            <Plus className="rotate-45" size={24} />
                        </button>
                    </div>

                    {/* Bottom Sheet Cart */}
                    <div className="bg-white rounded-t-3xl shadow-[0_-10px_40px_rgba(0,0,0,0.2)] overflow-hidden flex flex-col min-h-[40vh] max-h-[60vh] pointer-events-auto animate-in slide-in-from-bottom-full duration-300 safe-bottom">
                        {/* Handle bar */}
                        <div className="w-full flex justify-center py-3 bg-gray-50 border-b border-gray-100 shrink-0" onClick={() => setIsScanMode(false)}>
                            <div className="w-12 h-1.5 bg-gray-300 rounded-full"></div>
                        </div>

                        <div className="p-4 flex items-center justify-between border-b border-gray-100 shrink-0">
                            <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                                <ShoppingCart size={20} className="text-blue-600" />
                                Scanned Items
                            </h3>
                            <div className="text-right">
                                <div className="text-[10px] text-gray-500 font-bold uppercase tracking-wider">Total Price</div>
                                <div className="font-black text-blue-600 text-xl leading-none mt-0.5">{formatCurrency(grandTotal)}</div>
                            </div>
                        </div>

                        <div className="flex-1 overflow-auto p-4 space-y-3 custom-scrollbar">
                            {cart.length === 0 ? (
                                <div className="h-full flex flex-col items-center justify-center text-gray-400 gap-3">
                                    <Barcode size={48} className="opacity-20" />
                                    <p className="font-medium text-center">Point camera at a barcode<br /><span className="text-sm font-normal">Items will automatically appear here</span></p>
                                </div>
                            ) : (
                                cart.map(item => (
                                    <div key={item.id} className="flex justify-between items-center bg-gray-50 p-3 rounded-xl border border-gray-100">
                                        <div className="flex-1 overflow-hidden pr-2">
                                            <h4 className="font-bold text-sm text-gray-800 truncate">{item.name}</h4>
                                            <div className="flex items-center gap-2 mt-1">
                                                <span className="text-blue-600 font-bold text-sm">{formatCurrency((item.price - (item.discount || 0)) * item.quantity)}</span>
                                                <span className="text-[10px] text-gray-400 font-medium">({item.quantity} × {formatCurrency(item.price - (item.discount || 0))})</span>
                                            </div>
                                        </div>
                                        <div className="flex items-center gap-3 bg-white border border-gray-200 rounded-lg p-1 shrink-0">
                                            <button onClick={() => updateQuantity(item.id, -1)} className="p-1.5 hover:bg-gray-100 rounded-md text-gray-600 transition-colors"><Minus size={14} strokeWidth={3} /></button>
                                            <span className="font-bold w-6 text-center text-sm">{item.quantity}</span>
                                            <button onClick={() => updateQuantity(item.id, 1)} className="p-1.5 hover:bg-gray-100 rounded-md text-blue-600 transition-colors"><Plus size={14} strokeWidth={3} /></button>
                                        </div>
                                    </div>
                                ))
                            )}
                        </div>

                        <div className="p-4 bg-white border-t border-gray-100 shrink-0">
                            <button
                                onClick={() => {
                                    setIsScanMode(false);
                                    handleCheckout();
                                }}
                                disabled={cart.length === 0}
                                className="w-full btn-premium py-4 rounded-xl text-white font-bold text-lg flex items-center justify-center gap-2 shadow-xl shadow-blue-500/20 disabled:opacity-50 disabled:active:scale-100 transition-all"
                            >
                                <CheckCircle2 size={24} />
                                Review & Checkout
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Receipt Modal Overlay */}
            {
                showReceiptModal && lastSale && (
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
                                        cashReceived={lastSale.cashReceived}
                                        changeAmount={lastSale.changeAmount}
                                        cashier={lastSale.cashier}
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

                                <div className="flex-[2] flex gap-2">
                                    {/* PC View: Unified Save & Share Primary Action */}
                                    {(window.api) ? (
                                        <div className="flex gap-2 w-full">
                                            <button
                                                onClick={() => generatePDF(lastSale)}
                                                className="btn-premium flex-1 py-3 text-white font-bold rounded-xl shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 transition-all active:scale-95"
                                            >
                                                <Save size={18} />
                                                {t('save') || 'Save'}
                                            </button>
                                            <button
                                                onClick={() => handleCopyPDF(lastSale)}
                                                className="btn-premium-outline flex-1 py-3 border-2 border-blue-500 rounded-xl flex items-center justify-center gap-2 transition-all active:scale-95"
                                            >
                                                <ClipboardCopy size={18} />
                                                {t('copy') || 'Copy'}
                                            </button>
                                        </div>
                                    ) : (
                                        /* Mobile View: Single Unified Share */
                                        <button
                                            id="modal-primary-action"
                                            onClick={() => generatePDF(lastSale)}
                                            className="btn-premium w-full py-3 text-white font-bold rounded-xl shadow-lg shadow-blue-500/30 flex items-center justify-center gap-2 transition-all active:scale-95"
                                        >
                                            <Save size={18} />
                                            {t('save') || 'Save'}
                                        </button>
                                    )}
                                </div>
                            </div>
                        </div>
                    </div >
                )
            }
            {/* Manual Quantity Modal */}
            {
                quantityModal.open && (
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
                )
            }

            {/* Success Toast Notification */}
            {copyToast && (
                <div className="fixed bottom-12 left-1/2 -translate-x-1/2 z-[100] animate-in slide-in-from-bottom-5 fade-in duration-500">
                    <div className="bg-white/90 backdrop-blur-2xl border border-white/20 px-8 py-4 rounded-3xl shadow-2xl shadow-blue-500/30 flex items-center gap-4 min-w-[300px] justify-center">
                        <div className="btn-premium rounded-2xl p-2.5 shadow-lg shadow-blue-500/40">
                            <Check size={20} className="text-white" strokeWidth={3} />
                        </div>
                        <div className="flex flex-col">
                            <span className="text-blue-900 font-black text-lg leading-tight">{t('success') || 'Success!'}</span>
                            <span className="text-blue-600/80 font-medium text-sm">{t('pdfCopied') || 'Bill copied to clipboard'}</span>
                        </div>
                    </div>
                </div>
            )}

            {/* Customer Selection Modal */}
            {showCustomerModal && (
                <div className="fixed inset-0 z-[1200] flex items-center justify-center p-4 bg-black/60 backdrop-blur-sm animate-in fade-in duration-300">
                    <div className="bg-white rounded-3xl shadow-2xl w-full max-w-md overflow-hidden animate-in zoom-in-95 duration-300 flex flex-col max-h-[80vh]">
                        <div className="p-6 bg-premium-gradient text-white flex justify-between items-center shrink-0">
                            <h3 className="text-xl font-black flex items-center gap-2">
                                <Users size={24} />
                                {t('selectCustomer')}
                            </h3>
                            <button onClick={() => setShowCustomerModal(false)} className="bg-white/20 p-2 rounded-xl">
                                <Plus size={24} className="rotate-45" />
                            </button>
                        </div>
                        
                        <div className="p-4 border-b shrink-0">
                            <div className="relative">
                                <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={18} />
                                <input
                                    type="text"
                                    autoFocus
                                    placeholder={t('searchCustomers')}
                                    value={customerSearch}
                                    onChange={(e) => setCustomerSearch(e.target.value)}
                                    className="w-full pl-10 pr-4 py-3 bg-gray-50 border-none rounded-2xl focus:ring-2 focus:ring-blue-500 outline-none font-bold"
                                />
                            </div>
                        </div>

                        <div className="flex-1 overflow-y-auto p-2 custom-scrollbar">
                            {allCustomers
                                .filter(c => c.name.toLowerCase().includes(customerSearch.toLowerCase()) || (c.phone && c.phone.includes(customerSearch)))
                                .map(customer => (
                                    <button
                                        key={customer.id}
                                        onClick={() => {
                                            setSelectedCustomer(customer);
                                            setShowCustomerModal(false);
                                            setCustomerSearch('');
                                            // Auto fill online order details
                                            if (isOnlineOrder) {
                                                setCustomerDetails({
                                                    name: customer.name,
                                                    phone: customer.phone || '',
                                                    address: customer.address || ''
                                                });
                                            }
                                        }}
                                        className="w-full p-4 flex items-center justify-between rounded-2xl hover:bg-blue-50 transition-all border border-transparent hover:border-blue-100 group"
                                    >
                                        <div className="flex items-center gap-4">
                                            <div className="w-10 h-10 bg-gray-100 rounded-xl flex items-center justify-center text-gray-500 font-bold group-hover:bg-blue-600 group-hover:text-white transition-all">
                                                {customer.name.charAt(0).toUpperCase()}
                                            </div>
                                            <div className="text-left">
                                                <p className="font-bold text-gray-800">{customer.name}</p>
                                                <p className="text-[10px] text-gray-400 font-medium">{customer.phone || 'No phone'}</p>
                                            </div>
                                        </div>
                                        <div className="text-right">
                                            <p className="text-xs font-black text-blue-600">{formatCurrency(customer.creditBalance)}</p>
                                            <p className="text-[9px] text-gray-400 font-bold tracking-tighter uppercase">{t('creditBalance')}</p>
                                        </div>
                                    </button>
                                ))
                            }
                            {allCustomers.filter(c => c.name.toLowerCase().includes(customerSearch.toLowerCase())).length === 0 && (
                                <div className="p-8 text-center text-gray-400 italic text-sm">
                                    {t('noCustomers')}
                                </div>
                            )}
                        </div>
                        
                        <div className="p-4 bg-gray-50 border-t shrink-0">
                            <button
                                onClick={() => setShowCustomerModal(false)}
                                className="w-full py-3 bg-white border border-gray-200 rounded-2xl font-bold text-gray-600 hover:bg-gray-100 transition-all"
                            >
                                {t('cancel')}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default POS;
