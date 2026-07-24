import React, { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import { Truck, AlertTriangle, Plus, Trash2, Edit, Save, Check, X, ClipboardList, Users, PackageOpen, Download, Sparkles, Printer } from 'lucide-react';
import { getSuppliers, addSupplier, updateSupplier, deleteSupplier, getPurchaseOrders, addPurchaseOrder, receivePurchaseOrder, deletePurchaseOrder, getProducts, getSettings, paySupplierCredit, getSupplierTransactions } from '../services/db';
import * as aiService from '../services/aiService';
import { showConfirm, printReceipt, saveAndShareFile, showToast } from '../services/nativeService';
import POReceipt from '../components/POReceipt';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

const Procurement = () => {
    const { t } = useLanguage();
    const { businessProfile } = useAuth();
    const [activeTab, setActiveTab] = useState('alerts'); // alerts, suppliers, pos
    const [loading, setLoading] = useState(true);
    const [apiKey, setApiKey] = useState(null);
    const [aiModal, setAiModal] = useState({ show: false, title: '', content: '', loading: false });

    const [products, setProducts] = useState([]);
    const [suppliers, setSuppliers] = useState([]);
    const [purchaseOrders, setPurchaseOrders] = useState([]);

    // Supplier Form State
    const [showSupForm, setShowSupForm] = useState(false);
    const [supForm, setSupForm] = useState({ id: null, name: '', phone: '', address: '', email: '' });

    // PO Form State
    const [showPoForm, setShowPoForm] = useState(false);
    const [poForm, setPoForm] = useState({ supplierId: '', items: [] }); // items: {id, qty, cost}

    // PO Printing State
    const [showPrintModal, setShowPrintModal] = useState(false);
    const [printPo, setPrintPo] = useState(null);

    // Supplier Credit & Payments State
    const [receiveModal, setReceiveModal] = useState({ show: false, poId: null, isCredit: false, paymentMethod: 'cash' });
    const [payModal, setPayModal] = useState({ show: false, supplier: null, amount: '', paymentMethod: 'cash' });
    const [ledgerModal, setLedgerModal] = useState({ show: false, supplier: null, transactions: [] });

    useEffect(() => {
        loadData();
    }, []);

    const loadData = async () => {
        setLoading(true);
        const [prods, sups, pos, settings] = await Promise.all([
            getProducts(),
            getSuppliers(),
            getPurchaseOrders(),
            getSettings('ai')
        ]);
        setProducts(prods);
        setSuppliers(sups);
        setPurchaseOrders(pos);
        if (settings?.apiKey) setApiKey(settings.apiKey);
        setLoading(false);
    };

    const handleGenerateForecast = async () => {
        setAiModal({ show: true, title: t('aiDemandForecast'), content: '', loading: true });
        try {
            const result = await aiService.generateDemandForecast(lowStockItems, apiKey, localStorage.getItem('language') || 'en');
            setAiModal({ show: true, title: t('aiDemandForecast'), content: result, loading: false });
        } catch (e) {
            setAiModal({ show: true, title: 'Error', content: 'Failed to generate forecast: ' + e.message, loading: false });
        }
    };

    const handleGenerateEmail = async (po) => {
        setAiModal({ show: true, title: t('draftMsgSupplier'), content: '', loading: true });
        try {
            const result = await aiService.generateSupplierEmail(po, apiKey, localStorage.getItem('language') || 'en');
            setAiModal({ show: true, title: t('draftMsgSupplier'), content: result, loading: false });
        } catch (e) {
            setAiModal({ show: true, title: 'Error', content: 'Failed to draft message: ' + e.message, loading: false });
        }
    };

    // --- Supplier Logic ---
    const handleSaveSupplier = async () => {
        if (!supForm.name) return alert('Supplier name is required');
        
        const finalId = supForm.id || (supForm._id ? supForm._id.replace('supplier_', '') : null);
        if (finalId) {
            await updateSupplier({ ...supForm, id: finalId });
        } else {
            await addSupplier(supForm);
        }
        
        setShowSupForm(false);
        setSupForm({ id: null, name: '', phone: '', address: '', email: '' });
        loadData();
    };

    const handleEditSupplier = (sup) => {
        setSupForm(sup);
        setShowSupForm(true);
    };

    const handleDeleteSupplier = async (sup) => {
        if (sup.outstandingBalance > 0) {
            return alert(t('cannotDeleteSupplierWithBalance') || 'Cannot delete supplier with an active outstanding balance!');
        }
        const finalId = sup.id || sup._id;
        if (await showConfirm(t('deleteSupplierConfirmTitle') || 'Delete Supplier?', t('deleteSupplierConfirmDesc') || 'Are you sure you want to delete this supplier?')) {
            try {
                await deleteSupplier(finalId);
                showToast(t('supplierDeleted') || 'Supplier deleted successfully!');
                loadData();
            } catch (e) {
                console.error("Failed to delete supplier:", e);
                alert("Error deleting supplier: " + e.message);
            }
        }
    };

    // --- PO Logic ---
    const handleAddPoItem = () => {
        setPoForm({ ...poForm, items: [...poForm.items, { id: '', qty: 1, cost: 0 }] });
    };

    const handlePoItemChange = (index, field, value) => {
        const newItems = [...poForm.items];
        newItems[index][field] = value;
        setPoForm({ ...poForm, items: newItems });
    };

    const handleRemovePoItem = (index) => {
        setPoForm({ ...poForm, items: poForm.items.filter((_, i) => i !== index) });
    };

    const calculatePoTotal = () => {
        return poForm.items.reduce((sum, item) => sum + (parseFloat(item.qty) || 0) * (parseFloat(item.cost) || 0), 0);
    };

    const handleSavePO = async () => {
        if (!poForm.supplierId) return alert('Select a supplier');
        if (poForm.items.length === 0 || !poForm.items[0].id) return alert('Add at least one item');

        const sup = suppliers.find(s => s.id === poForm.supplierId);
        
        const poData = {
            supplierId: sup.id,
            supplierName: sup.name,
            totalCost: calculatePoTotal(),
            items: poForm.items.map(m => {
                const p = products.find(prod => prod.id === m.id);
                return {
                    id: m.id,
                    name: p?.name || 'Unknown',
                    qty: parseFloat(m.qty),
                    cost: parseFloat(m.cost)
                };
            })
        };

        await addPurchaseOrder(poData);
        setShowPoForm(false);
        setPoForm({ supplierId: '', items: [] });
        loadData();
    };

    const handleReceivePO = (poId) => {
        setReceiveModal({ show: true, poId: poId, isCredit: false, paymentMethod: 'cash' });
    };

    const handleConfirmReceivePO = async () => {
        const { poId, isCredit, paymentMethod } = receiveModal;
        const res = await receivePurchaseOrder(poId, paymentMethod, isCredit);
        if (res.success) {
            showToast(t('poReceivedSuccess') || 'Purchase Order Received successfully!');
            setReceiveModal({ show: false, poId: null, isCredit: false, paymentMethod: 'cash' });
            loadData();
        } else {
            alert('Error: ' + res.error);
        }
    };

    const handleOpenPayCredit = (sup) => {
        setPayModal({ show: true, supplier: sup, amount: '', paymentMethod: 'cash' });
    };

    const handleConfirmPayCredit = async () => {
        const { supplier, amount, paymentMethod } = payModal;
        const parsed = parseFloat(amount);
        if (isNaN(parsed) || parsed <= 0) return alert('Enter a valid amount');
        if (parsed > (supplier.outstandingBalance || 0)) return alert('Amount exceeds outstanding balance');

        const res = await paySupplierCredit(supplier.id, parsed, paymentMethod);
        if (res.success) {
            showToast(t('paymentRecorded') || 'Payment recorded successfully!');
            setPayModal({ show: false, supplier: null, amount: '', paymentMethod: 'cash' });
            loadData();
        } else {
            alert('Error: ' + res.error);
        }
    };

    const handleOpenLedger = async (sup) => {
        setLedgerModal({ show: true, supplier: sup, transactions: [], loading: true });
        try {
            const txns = await getSupplierTransactions(sup.id);
            setLedgerModal({ show: true, supplier: sup, transactions: txns || [], loading: false });
        } catch (e) {
            console.error("Error loading supplier ledger:", e);
            setLedgerModal({ show: true, supplier: sup, transactions: [], loading: false });
        }
    };

    const handleDeletePO = async (poId) => {
        if (await showConfirm('Confirm Delete', 'Are you sure you want to delete this Purchase Order? This action cannot be undone.')) {
            try {
                await deletePurchaseOrder(poId);
                alert('Purchase Order deleted successfully!');
                loadData();
            } catch (e) {
                console.error("Delete PO failed", e);
                alert('Failed to delete Purchase Order: ' + e.message);
            }
        }
    };

    const handlePrintPO = (po) => {
        setPrintPo(po);
        setShowPrintModal(true);
    };

    const handlePrintConfirmed = async () => {
        await printReceipt();
        setShowPrintModal(false);
        setPrintPo(null);
    };

    const handleExportPoPdf = (po) => {
        try {
            const doc = new jsPDF();
            const businessName = businessProfile?.name || 'SmartBIZ 360';
            const address = businessProfile?.address || 'Sri Lanka';
            const phone1 = businessProfile?.phone1 || '';

            // Header
            doc.setFontSize(18);
            doc.setFont("helvetica", "bold");
            doc.text(businessName, 14, 20);

            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text(address, 14, 26);
            if (phone1) doc.text(`Tel: ${phone1}`, 14, 31);

            // Document Title
            doc.setFontSize(14);
            doc.setFont("helvetica", "bold");
            doc.text('PURCHASE ORDER', 14, 42);

            // Meta Info
            doc.setFontSize(10);
            doc.setFont("helvetica", "normal");
            doc.text(`PO Number: #${po.id}`, 14, 49);
            doc.text(`Date: ${new Date(po.timestamp).toLocaleString()}`, 14, 54);
            doc.text(`Status: ${po.status.toUpperCase()}`, 14, 59);

            // Supplier Box
            doc.setFillColor(243, 244, 246);
            doc.rect(14, 64, 182, 14, 'F');
            doc.setFont("helvetica", "bold");
            doc.text(`Supplier: ${po.supplierName || 'Unknown'}`, 18, 73);

            // Table Columns & Rows
            const cols = ['Item Description', 'Quantity', 'Unit Cost (LKR)', 'Total Cost (LKR)'];
            const rows = po.items.map(it => [
                it.name,
                `${it.qty}`,
                `LKR ${(parseFloat(it.cost) || 0).toFixed(2)}`,
                `LKR ${((parseFloat(it.qty) || 0) * (parseFloat(it.cost) || 0)).toFixed(2)}`
            ]);

            autoTable(doc, {
                startY: 83,
                head: [cols],
                body: rows,
                theme: 'striped',
                headStyles: { fillColor: [37, 99, 235] },
                styles: { fontSize: 9 }
            });

            const finalY = (doc.lastAutoTable?.finalY || 100) + 12;
            doc.setFontSize(12);
            doc.setFont("helvetica", "bold");
            doc.text(`ESTIMATED TOTAL: LKR ${po.totalCost.toFixed(2)}`, 14, finalY);

            doc.setFontSize(9);
            doc.setFont("helvetica", "italic");
            doc.text('Authorized Signature: _______________________', 14, finalY + 20);

            const filename = `Purchase_Order_${po.id}.pdf`;
            saveAndShareFile(doc.output('blob'), filename);
            showToast('Success', 'Purchase Order PDF downloaded successfully!');
        } catch (e) {
            console.error("PDF generation failed:", e);
            alert('Failed to generate PDF: ' + e.message);
        }
    };

    // --- Low Stock Logic ---
    const lowStockItems = products.filter(p => (!!p.isRawMaterial || !!p.isResell) && !!p.trackStock && (p.stock <= 5));

    if (loading) return <div className="p-6">{t('loading')}</div>;

    return (
        <div className="h-full flex flex-col p-6 space-y-6 overflow-y-auto bg-gray-50/50">
            <div className="flex justify-between items-end">
                <div>
                    <div className="flex flex-col">
                        <h1 className="text-2xl font-black text-gray-800 flex items-center gap-3 tracking-tight">
                            <div className="p-2 bg-blue-500/10 text-blue-600 rounded-xl">
                                <Truck size={28} />
                            </div>
                            {t('procurement') || "Procurement"}
                        </h1>
                    </div>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex space-x-1 p-1 bg-gray-200/50 rounded-xl w-max">
                <button
                    onClick={() => setActiveTab('alerts')}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-bold text-sm transition-all duration-300 ${
                        activeTab === 'alerts' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                    }`}
                >
                    <AlertTriangle size={18} />
                    {t('lowStockAlerts')}
                </button>
                <button
                    onClick={() => setActiveTab('suppliers')}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-bold text-sm transition-all duration-300 ${
                        activeTab === 'suppliers' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                    }`}
                >
                    <Users size={18} />
                    {t('suppliers')}
                </button>
                <button
                    onClick={() => setActiveTab('pos')}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-bold text-sm transition-all duration-300 ${
                        activeTab === 'pos' ? 'bg-white text-blue-600 shadow-sm' : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                    }`}
                >
                    <ClipboardList size={18} />
                    {t('purchaseOrders')}
                </button>
            </div>

            <div className="flex-1 bg-white border border-gray-100 rounded-2xl shadow-sm p-6 overflow-hidden flex flex-col">
                {/* Low Stock Alerts */}
                {activeTab === 'alerts' && (
                    <div className="space-y-6 flex flex-col h-full overflow-hidden">
                        <div className="pb-4 border-b border-gray-100 shrink-0 flex justify-between items-center">
                            <h2 className="text-xl font-bold text-gray-800">{t('lowStockProducts')}</h2>
                            {apiKey && lowStockItems.length > 0 && (
                                <button onClick={handleGenerateForecast} className="flex items-center gap-2 px-4 py-2 bg-gradient-to-r from-purple-600 to-blue-600 hover:from-purple-700 hover:to-blue-700 text-white font-bold rounded-xl transition-all shadow-md text-sm">
                                    <Sparkles size={18} /> {t('aiDemandForecast')}
                                </button>
                            )}
                        </div>
                        <div className="flex-1 overflow-y-auto">
                            {lowStockItems.length === 0 ? (
                                <div className="text-center py-10 text-gray-500">{t('allStockGood')}</div>
                            ) : (
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {lowStockItems.map(p => (
                                        <div key={p.id} className="border border-red-100 bg-red-50 p-4 rounded-xl shadow-sm">
                                            <div className="flex items-start justify-between">
                                                <div>
                                                    <h3 className="font-bold text-red-900">{p.name}</h3>
                                                    <p className="text-sm text-red-700 font-medium mt-1">{t('currentStock')}: {p.stock}</p>
                                                    {p.isRawMaterial && <span className="inline-block mt-2 px-2 py-1 bg-purple-100 text-purple-700 text-xs font-bold rounded-md">{t('rawMaterial')}</span>}
                                                </div>
                                                <AlertTriangle size={24} className="text-red-400" />
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* Suppliers Tab */}
                {activeTab === 'suppliers' && (
                    <div className="space-y-6 flex flex-col h-full overflow-hidden">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 shrink-0">
                            <h2 className="text-xl font-bold text-gray-800">{t('supplierDirectory')}</h2>
                            {!showSupForm && (
                                <button onClick={() => { setSupForm({ id: null, name: '', phone: '', address: '', email: '' }); setShowSupForm(true); }} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-md text-sm">
                                    <Plus size={18} /> {t('addSupplier')}
                                </button>
                            )}
                        </div>

                        {showSupForm ? (
                            <div className="bg-gray-50 p-6 rounded-xl border border-gray-200">
                                <h3 className="font-bold mb-4">{supForm.id ? t('editSupplier') : t('newSupplier')}</h3>
                                <div className="grid grid-cols-2 gap-4 mb-4">
                                    <input type="text" placeholder={t('supplierName')} value={supForm.name} onChange={e=>setSupForm({...supForm, name: e.target.value})} className="p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                                    <input type="text" placeholder={t('phone')} value={supForm.phone} onChange={e=>setSupForm({...supForm, phone: e.target.value})} className="p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                                    <input type="email" placeholder={t('email')} value={supForm.email} onChange={e=>setSupForm({...supForm, email: e.target.value})} className="p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                                    <input type="text" placeholder={t('address')} value={supForm.address} onChange={e=>setSupForm({...supForm, address: e.target.value})} className="p-2 border rounded-lg outline-none focus:ring-2 focus:ring-blue-500" />
                                </div>
                                <div className="flex gap-2">
                                    <button onClick={handleSaveSupplier} className="bg-green-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-green-700">{t('save')}</button>
                                    <button onClick={() => setShowSupForm(false)} className="bg-gray-300 text-gray-800 px-4 py-2 rounded-lg font-bold hover:bg-gray-400">{t('cancel')}</button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex-1 overflow-y-auto">
                                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                    {suppliers.map(sup => (
                                        <div key={sup.id} className="border border-gray-200 p-4 rounded-xl shadow-sm hover:shadow-md transition-shadow bg-white">
                                            <div className="flex justify-between items-start mb-2">
                                                <h3 className="font-bold text-lg text-gray-800">{sup.name}</h3>
                                                <div className="flex gap-1">
                                                    <button onClick={()=>handleEditSupplier(sup)} className="text-blue-500 hover:bg-blue-50 p-1 rounded"><Edit size={16}/></button>
                                                    <button onClick={()=>handleDeleteSupplier(sup)} className="text-red-500 hover:bg-red-50 p-1 rounded"><Trash2 size={16}/></button>
                                                </div>
                                            </div>
                                            <p className="text-sm text-gray-600">{sup.phone}</p>
                                            <p className="text-sm text-gray-600">{sup.email}</p>
                                            <p className="text-sm text-gray-600 mt-2">{sup.address}</p>
                                            
                                            <div className="mt-3 pt-3 border-t border-gray-100 flex items-center justify-between">
                                                <div>
                                                    <span className="text-[10px] text-gray-400 font-bold uppercase tracking-wider block">{t('outstandingBalance') || 'Outstanding Balance'}</span>
                                                    <span className={`font-black text-sm ${sup.outstandingBalance > 0 ? 'text-red-600' : 'text-gray-500'}`}>
                                                        Rs {(sup.outstandingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                    </span>
                                                </div>
                                                <div className="flex gap-1">
                                                    <button
                                                        onClick={() => handleOpenLedger(sup)}
                                                        className="p-1.5 text-gray-500 hover:text-gray-700 hover:bg-gray-100 rounded-lg transition-all"
                                                        title={t('viewLedger') || 'View Ledger'}
                                                    >
                                                        <ClipboardList size={16} />
                                                    </button>
                                                    {sup.outstandingBalance > 0 && (
                                                        <button
                                                            onClick={() => handleOpenPayCredit(sup)}
                                                            className="px-2.5 py-1.5 bg-red-600 text-white font-bold text-[10px] rounded-lg hover:bg-red-700 shadow-sm shadow-red-500/10 transition-all flex items-center gap-1"
                                                        >
                                                            <Check size={10} />
                                                            <span>{t('pay') || 'Pay'}</span>
                                                        </button>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* Purchase Orders Tab */}
                {activeTab === 'pos' && (
                    <div className="space-y-6 flex flex-col h-full overflow-hidden">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 shrink-0">
                            <h2 className="text-xl font-bold text-gray-800">{t('purchaseOrders')}</h2>
                            {!showPoForm && (
                                <button onClick={() => { setPoForm({ supplierId: '', items: [] }); setShowPoForm(true); }} className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-md text-sm">
                                    <Plus size={18} /> {t('createPO')}
                                </button>
                            )}
                        </div>

                        {showPoForm ? (
                            <div className="bg-gray-50 p-6 rounded-xl border border-gray-200 overflow-y-auto flex-1">
                                <h3 className="font-bold mb-4">{t('newPurchaseOrder')}</h3>
                                <div className="mb-4">
                                    <label className="block text-sm font-bold text-gray-700 mb-1">{t('selectSupplier')}</label>
                                    <select value={poForm.supplierId} onChange={e=>setPoForm({...poForm, supplierId: e.target.value})} className="w-full p-2 border rounded-lg font-medium outline-none">
                                        <option value="">-- {t('selectSupplier')} --</option>
                                        {suppliers.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
                                    </select>
                                </div>

                                <div className="mb-4">
                                     <label className="block text-sm font-bold text-gray-700 mb-2">{t('orderItems')}</label>
                                     
                                     {poForm.items.length > 0 && (
                                         <div className="flex gap-2 mb-1 px-1 text-xs font-bold text-gray-500 uppercase tracking-wider">
                                             <div className="flex-1">{t('item')}</div>
                                             <div className="w-24 text-center">{t('qty')}</div>
                                             <div className="w-32 text-right pr-2">{t('unitCost')}</div>
                                             <div className="w-[34px]"></div>
                                         </div>
                                     )}

                                     {poForm.items.map((item, index) => (
                                         <div key={index} className="flex gap-2 mb-2 items-center">
                                             <select value={item.id} onChange={e=>handlePoItemChange(index, 'id', e.target.value)} className="flex-1 p-2 border rounded-lg text-sm font-medium text-gray-700 bg-white">
                                                 <option value="">{t('selectProductMaterial')}</option>
                                                 {products.filter(p => !!p.isRawMaterial || !!p.isResell).map(p => <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>)}
                                             </select>
                                             <input type="number" min="0" step="0.01" value={item.qty} onChange={e=>handlePoItemChange(index, 'qty', e.target.value)} className="w-24 p-2 border rounded-lg text-sm text-center" placeholder={t('qty')}/>
                                             <input type="number" min="0" step="0.01" value={item.cost} onChange={e=>handlePoItemChange(index, 'cost', e.target.value)} className="w-32 p-2 border rounded-lg text-sm text-right font-mono" placeholder={t('unitCost')}/>
                                             <button onClick={()=>handleRemovePoItem(index)} className="p-2 text-red-500 hover:bg-red-50 rounded-lg shrink-0" title={t('deleteItem') || 'Delete Item'}><Trash2 size={18}/></button>
                                         </div>
                                     ))}
                                    <button onClick={handleAddPoItem} className="text-blue-600 text-sm font-bold hover:underline mt-1">+ {t('addItem')}</button>
                                </div>

                                <div className="flex justify-between items-center pt-4 border-t border-gray-200 mt-4">
                                    <div className="text-lg">
                                        <span className="font-bold text-gray-500">{t('totalPoValue')}: </span>
                                        <span className="font-black text-blue-600">Rs {calculatePoTotal().toFixed(2)}</span>
                                    </div>
                                    <div className="flex gap-2">
                                        <button onClick={handleSavePO} className="bg-green-600 text-white px-4 py-2 rounded-lg font-bold hover:bg-green-700 flex items-center gap-2"><Save size={18}/> {t('issuePO')}</button>
                                        <button onClick={() => setShowPoForm(false)} className="bg-gray-300 text-gray-800 px-4 py-2 rounded-lg font-bold hover:bg-gray-400">{t('cancel')}</button>
                                    </div>
                                </div>
                            </div>
                        ) : (
                            <div className="flex-1 overflow-y-auto">
                                <div className="space-y-4">
                                    {purchaseOrders.map(po => (
                                        <div key={po.id} className="border border-gray-200 p-4 rounded-xl shadow-sm bg-white flex flex-col md:flex-row justify-between md:items-center gap-4">
                                            <div>
                                                <div className="flex items-center gap-2 mb-1">
                                                    <h3 className="font-bold text-lg text-gray-800">PO #{po.id}</h3>
                                                    {po.status === 'Pending' ? (
                                                        <span className="px-2 py-1 bg-orange-100 text-orange-700 text-xs font-bold rounded-md">{t('pending')}</span>
                                                    ) : (
                                                        <span className="px-2 py-1 bg-green-100 text-green-700 text-xs font-bold rounded-md flex items-center gap-1"><Check size={12}/> {t('received')}</span>
                                                    )}
                                                </div>
                                                <p className="text-sm text-gray-600">{t('supplier')}: <span className="font-semibold">{po.supplierName}</span></p>
                                                <p className="text-xs text-gray-400">{new Date(po.timestamp).toLocaleString()}</p>
                                                
                                                <div className="mt-3 text-sm text-gray-500">
                                                    {po.items.map((it, i) => (
                                                        <span key={i} className="inline-block mr-3 bg-gray-50 px-2 py-1 rounded border border-gray-100">
                                                            {it.name} (x{it.qty})
                                                        </span>
                                                    ))}
                                                </div>
                                            </div>
                                            
                                            <div className="flex flex-col items-end gap-2 shrink-0 border-t md:border-t-0 md:border-l border-gray-100 pt-3 md:pt-0 md:pl-4">
                                                <div className="text-xl font-black text-gray-800">Rs {po.totalCost.toFixed(2)}</div>
                                                <div className="flex flex-col gap-2 mt-2 w-full">
                                                    {po.status === 'Pending' && (
                                                        <button onClick={() => handleReceivePO(po.id)} className="px-4 py-2 bg-premium-gradient text-white font-bold rounded-lg hover:shadow-lg transition-all text-sm flex items-center gap-2 justify-center w-full">
                                                            <PackageOpen size={16}/> {t('markAsReceived')}
                                                        </button>
                                                    )}
                                                    <button onClick={() => handleExportPoPdf(po)} className="px-4 py-2 bg-emerald-50 text-emerald-700 border border-emerald-200 font-bold rounded-lg hover:bg-emerald-100 transition-all text-sm flex items-center gap-2 justify-center w-full">
                                                        <Download size={16}/> {t('saveAsPdf') || 'Save as PDF'}
                                                    </button>
                                                    <button onClick={() => handlePrintPO(po)} className="px-4 py-2 bg-blue-50 text-blue-700 border border-blue-200 font-bold rounded-lg hover:bg-blue-100 transition-all text-sm flex items-center gap-2 justify-center w-full">
                                                        <Printer size={16}/> {t('print') || 'Print'}
                                                    </button>
                                                    <button onClick={() => handleDeletePO(po.id)} className="px-4 py-2 bg-red-50 text-red-700 border border-red-200 font-bold rounded-lg hover:bg-red-100 transition-all text-sm flex items-center gap-2 justify-center w-full">
                                                        <Trash2 size={16}/> {t('delete') || 'Delete'}
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    ))}
                                    {purchaseOrders.length === 0 && (
                                        <div className="text-center py-10 text-gray-500">{t('noPOsFound')}</div>
                                    )}
                                </div>
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* AI Modal */}
            {aiModal.show && (
                <div className="fixed inset-0 bg-black/60 z-[200] flex items-center justify-center p-4 backdrop-blur-sm">
                    <div className="bg-white rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gradient-to-r from-purple-600/10 to-blue-600/10">
                            <h3 className="font-black text-lg text-gray-800 flex items-center gap-2"><Sparkles className="text-purple-600"/> {aiModal.title}</h3>
                            <button onClick={() => setAiModal({ ...aiModal, show: false })} className="text-gray-400 hover:text-red-500"><X size={24} /></button>
                        </div>
                        <div className="p-6">
                            {aiModal.loading ? (
                                <div className="flex flex-col items-center py-10">
                                    <div className="w-12 h-12 border-4 border-purple-200 border-t-purple-600 rounded-full animate-spin mb-4"></div>
                                    <p className="text-gray-500 font-medium">{t('aiIsThinking')}</p>
                                </div>
                            ) : (
                                <div className="bg-gray-50 p-4 rounded-xl border border-gray-100 text-gray-700 whitespace-pre-wrap text-sm leading-relaxed max-h-[60vh] overflow-y-auto custom-scrollbar">
                                    {aiModal.content}
                                </div>
                            )}
                        </div>
                        <div className="p-4 border-t border-gray-100 flex justify-end">
                            <button onClick={() => setAiModal({ ...aiModal, show: false })} className="px-6 py-2 bg-gray-800 text-white font-bold rounded-xl hover:bg-gray-700">{t('close')}</button>
                        </div>
                    </div>
                </div>
            )}

            {/* PO Print Modal Overlay */}
            {/* Receive PO Modal Overlay */}
            {receiveModal.show && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[2000] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col">
                        <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                                <PackageOpen className="text-blue-600" />
                                {t('receivePO') || 'Receive Purchase Order'}
                            </h3>
                            <button onClick={() => setReceiveModal({ show: false, poId: null, isCredit: false, paymentMethod: 'cash' })} className="text-gray-400 hover:text-red-500">
                                <X size={24} />
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <p className="text-sm text-gray-500 font-medium">
                                {t('receivePoConfirmText') || 'Specify how this purchase was funded. Received items will be added to your inventory immediately.'}
                            </p>
                            
                            <div className="space-y-2">
                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">{t('paymentStatus') || 'Payment Status'}</label>
                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        type="button"
                                        onClick={() => setReceiveModal({ ...receiveModal, isCredit: false })}
                                        className={`p-3 rounded-2xl border font-bold text-sm flex flex-col items-center gap-1.5 transition-all ${
                                            !receiveModal.isCredit
                                                ? 'border-blue-600 bg-blue-50/50 text-blue-600'
                                                : 'border-gray-200 hover:bg-gray-50 text-gray-600'
                                        }`}
                                    >
                                        <Check size={18} />
                                        <span>{t('paid') || 'Paid (Immediate)'}</span>
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setReceiveModal({ ...receiveModal, isCredit: true })}
                                        className={`p-3 rounded-2xl border font-bold text-sm flex flex-col items-center gap-1.5 transition-all ${
                                            receiveModal.isCredit
                                                ? 'border-purple-600 bg-purple-50/50 text-purple-600'
                                                : 'border-gray-200 hover:bg-gray-50 text-gray-600'
                                        }`}
                                    >
                                        <AlertTriangle size={18} />
                                        <span>{t('onCredit') || 'On Credit (Unpaid)'}</span>
                                    </button>
                                </div>
                            </div>

                            {!receiveModal.isCredit && (
                                <div className="space-y-1.5 animate-fadeIn">
                                    <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">{t('paymentMethod') || 'Payment Method'}</label>
                                    <select
                                        value={receiveModal.paymentMethod}
                                        onChange={(e) => setReceiveModal({ ...receiveModal, paymentMethod: e.target.value })}
                                        className="w-full p-3 border border-gray-200 rounded-2xl font-semibold outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                                    >
                                        <option value="cash">{t('cash') || 'Cash'}</option>
                                        <option value="bank">{t('bankTransfer') || 'Bank Transfer'}</option>
                                        <option value="card">{t('card') || 'Card'}</option>
                                    </select>
                                </div>
                            )}
                        </div>
                        <div className="p-5 border-t border-gray-100 flex justify-end gap-3 bg-gray-50">
                            <button
                                onClick={() => setReceiveModal({ show: false, poId: null, isCredit: false, paymentMethod: 'cash' })}
                                className="px-5 py-2.5 text-gray-500 hover:text-gray-700 font-bold text-sm rounded-xl transition-colors"
                            >
                                {t('cancel') || 'Cancel'}
                            </button>
                            <button
                                onClick={handleConfirmReceivePO}
                                className="px-6 py-2.5 bg-blue-600 text-white font-bold text-sm rounded-xl hover:bg-blue-700 shadow-md shadow-blue-500/10 transition-all flex items-center gap-2"
                            >
                                <Check size={18} />
                                {t('confirm') || 'Confirm'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Record Supplier Payment Modal Overlay */}
            {payModal.show && payModal.supplier && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[2000] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl w-full max-w-md overflow-hidden shadow-2xl flex flex-col">
                        <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                                <Plus className="text-green-600" />
                                {t('paySupplier') || 'Record Supplier Payment'}
                            </h3>
                            <button onClick={() => setPayModal({ show: false, supplier: null, amount: '', paymentMethod: 'cash' })} className="text-gray-400 hover:text-red-500">
                                <X size={24} />
                            </button>
                        </div>
                        <div className="p-6 space-y-4">
                            <div>
                                <span className="text-xs text-gray-400 font-bold uppercase tracking-wider block">{t('supplier') || 'Supplier'}</span>
                                <span className="font-black text-gray-700 text-sm">{payModal.supplier.name}</span>
                            </div>
                            <div>
                                <span className="text-xs text-gray-400 font-bold uppercase tracking-wider block">{t('outstandingBalance') || 'Outstanding Balance'}</span>
                                <span className="font-black text-red-600 text-sm">Rs {(payModal.supplier.outstandingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">{t('paymentAmount') || 'Payment Amount (LKR)'}</label>
                                <input
                                    type="number"
                                    min="0.01"
                                    step="0.01"
                                    value={payModal.amount}
                                    onChange={(e) => setPayModal({ ...payModal, amount: e.target.value })}
                                    className="w-full p-3 border border-gray-200 rounded-2xl font-semibold outline-none focus:ring-2 focus:ring-blue-500"
                                    placeholder="Enter amount to pay"
                                />
                            </div>
                            <div className="space-y-1.5">
                                <label className="block text-xs font-bold text-gray-400 uppercase tracking-wider">{t('paymentMethod') || 'Payment Method'}</label>
                                <select
                                    value={payModal.paymentMethod}
                                    onChange={(e) => setPayModal({ ...payModal, paymentMethod: e.target.value })}
                                    className="w-full p-3 border border-gray-200 rounded-2xl font-semibold outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                                >
                                    <option value="cash">{t('cash') || 'Cash'}</option>
                                    <option value="bank">{t('bankTransfer') || 'Bank Transfer'}</option>
                                    <option value="card">{t('card') || 'Card'}</option>
                                </select>
                             </div>
                        </div>
                        <div className="p-5 border-t border-gray-100 flex justify-end gap-3 bg-gray-50">
                            <button
                                onClick={() => setPayModal({ show: false, supplier: null, amount: '', paymentMethod: 'cash' })}
                                className="px-5 py-2.5 text-gray-500 hover:text-gray-700 font-bold text-sm rounded-xl transition-colors"
                            >
                                {t('cancel') || 'Cancel'}
                            </button>
                            <button
                                onClick={handleConfirmPayCredit}
                                className="px-6 py-2.5 bg-green-600 text-white font-bold text-sm rounded-xl hover:bg-green-700 shadow-md shadow-green-500/10 transition-all flex items-center gap-2"
                            >
                                <Check size={18} />
                                {t('recordPayment') || 'Record Payment'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* Supplier Ledger Modal Overlay */}
            {ledgerModal.show && ledgerModal.supplier && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[2000] flex items-center justify-center p-4">
                    <div className="bg-white rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col h-[75vh]">
                        <div className="p-5 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-gray-800 text-lg flex items-center gap-2">
                                <ClipboardList className="text-blue-600" />
                                {t('supplierLedger') || 'Supplier Ledger History'}
                            </h3>
                            <button onClick={() => setLedgerModal({ show: false, supplier: null, transactions: [] })} className="text-gray-400 hover:text-red-500">
                                <X size={24} />
                            </button>
                        </div>
                        <div className="p-6 bg-gray-50/50 flex-1 overflow-y-auto custom-scrollbar space-y-4">
                            <div className="flex justify-between items-center bg-white p-4 rounded-2xl border border-gray-100 shadow-sm">
                                <div>
                                    <span className="text-xs text-gray-400 font-bold uppercase tracking-wider block">{t('supplier') || 'Supplier'}</span>
                                    <span className="font-black text-gray-800 text-sm">{ledgerModal.supplier.name}</span>
                                </div>
                                <div className="text-right">
                                    <span className="text-xs text-gray-400 font-bold uppercase tracking-wider block">{t('outstandingBalance') || 'Outstanding Balance'}</span>
                                    <span className={`font-black text-sm ${ledgerModal.supplier.outstandingBalance > 0 ? 'text-red-600' : 'text-gray-500'}`}>
                                        Rs {(ledgerModal.supplier.outstandingBalance || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                    </span>
                                </div>
                            </div>

                            {ledgerModal.loading ? (
                                <div className="flex flex-col items-center py-10">
                                    <div className="w-10 h-10 border-4 border-blue-200 border-t-blue-600 rounded-full animate-spin mb-3"></div>
                                    <p className="text-gray-500 font-semibold text-sm">{t('loading') || 'Loading Ledger...'}</p>
                                </div>
                            ) : ledgerModal.transactions.length === 0 ? (
                                <div className="text-center py-10 bg-white rounded-2xl border border-dashed border-gray-200">
                                    <p className="text-gray-400 font-bold text-sm">{t('noTransactions') || 'No ledger transactions recorded yet.'}</p>
                                </div>
                            ) : (
                                <div className="space-y-3">
                                    {ledgerModal.transactions.map((tx) => (
                                        <div key={tx._id} className="bg-white p-4 rounded-2xl border border-gray-100 shadow-sm flex justify-between items-center">
                                            <div className="space-y-1">
                                                <div className="flex items-center gap-2">
                                                    <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold uppercase tracking-wider ${
                                                        tx.txType === 'purchase' ? 'bg-red-50 text-red-600 border border-red-100' : 'bg-green-50 text-green-600 border border-green-100'
                                                    }`}>
                                                        {tx.txType === 'purchase' ? (t('purchase') || 'Purchase') : (t('payment') || 'Payment')}
                                                    </span>
                                                    {tx.paymentMethod && (
                                                        <span className="text-[10px] font-bold text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded uppercase">{tx.paymentMethod}</span>
                                                    )}
                                                </div>
                                                <span className="text-xs text-gray-400 font-bold block">{new Date(tx.timestamp).toLocaleString()}</span>
                                                {tx.poId && (
                                                    <span className="text-[10px] text-gray-500 font-bold block">PO ID: #{tx.poId}</span>
                                                )}
                                            </div>
                                            <div className="text-right">
                                                <span className={`font-black text-sm ${tx.txType === 'purchase' ? 'text-red-600' : 'text-green-600'}`}>
                                                    {tx.txType === 'purchase' ? '+' : '-'} Rs {tx.amount.toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                                                </span>
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                        <div className="p-4 border-t border-gray-100 flex justify-end bg-gray-50">
                            <button onClick={() => setLedgerModal({ show: false, supplier: null, transactions: [] })} className="px-6 py-2 bg-gray-800 text-white font-bold rounded-xl hover:bg-gray-700 text-sm">
                                {t('close') || 'Close'}
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {showPrintModal && printPo && (
                <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[2000] flex items-center justify-center p-4 no-print">
                    <div className="bg-white rounded-3xl w-full max-w-lg overflow-hidden shadow-2xl flex flex-col h-[90vh]">
                        {/* Header */}
                        <div className="p-4 border-b border-gray-100 flex justify-between items-center bg-gray-50">
                            <h3 className="font-bold text-gray-800">Print Purchase Order</h3>
                            <button onClick={() => { setShowPrintModal(false); setPrintPo(null); }} className="text-gray-400 hover:text-red-500"><X size={24} /></button>
                        </div>
                        {/* Scrollable Receipt Preview */}
                        <div className="flex-1 overflow-y-auto p-6 bg-gray-100 flex justify-center custom-scrollbar">
                            <POReceipt po={printPo} />
                        </div>
                        {/* Footer */}
                        <div className="p-4 border-t border-gray-100 flex justify-end gap-3 bg-white shrink-0">
                            <button
                                onClick={() => { setShowPrintModal(false); setPrintPo(null); }}
                                className="px-5 py-2.5 text-gray-600 font-bold hover:bg-gray-200 rounded-xl transition-colors text-sm"
                            >
                                {t('cancel')}
                            </button>
                            <button
                                onClick={handlePrintConfirmed}
                                className="btn-premium px-8 py-3 text-white rounded-xl flex items-center gap-2 font-bold shadow-lg shadow-blue-500/20 text-sm"
                            >
                                <Printer size={18} /> {t('print') || 'Print'}
                            </button>
                        </div>
                    </div>
                </div>
            )}
        </div>
    );
};

export default Procurement;
