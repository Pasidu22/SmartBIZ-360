import React, { useState, useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Search, Pencil, Trash2, Package, LayoutGrid, List as ListIcon, AlertTriangle, Edit, X, Save, Camera, Barcode, FileSpreadsheet, FileText, Sliders } from 'lucide-react';
import { BarcodeScanner } from '@capacitor-mlkit/barcode-scanning';
import * as db from '../services/db';
import { useLanguage } from '../contexts/LanguageContext';
import { formatCurrency, formatInputCurrency, unformatCurrency } from '../utils/formatters';
import { showAlert, showConfirm, showToast, saveAndShareFile, saveImageToGallery } from '../services/nativeService';
import { QRCodeSVG } from 'qrcode.react';
import JsBarcode from 'jsbarcode';
import * as XLSX from 'xlsx';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as importService from '../services/importService';
import { Download, Upload } from 'lucide-react';

const Products = () => {
    const { t } = useLanguage();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [activeTab, setActiveTab] = useState('finished'); // 'finished', 'raw' or 'wastage'
    const [selectedCategory, setSelectedCategory] = useState('');
    const [logFilter, setLogFilter] = useState('all'); // 'all', 'add', 'remove'
    const [logTypeFilter, setLogTypeFilter] = useState('all'); // 'all', 'finished', 'raw'
    const [logFilterType, setLogFilterType] = useState('all'); // 'all', 'date', 'month', 'year', 'range'
    const [logSelectedDate, setLogSelectedDate] = useState(new Date().toISOString().split('T')[0]);
    const [logSelectedMonth, setLogSelectedMonth] = useState(new Date().toISOString().slice(0, 7)); // YYYY-MM
    const [logSelectedYear, setLogSelectedYear] = useState(new Date().getFullYear().toString());
    const [logStartDate, setLogStartDate] = useState('');
    const [logEndDate, setLogEndDate] = useState('');
    const [formData, setFormData] = useState({ name: '', price: '', cost: '', stock: '', stock_major: '', stock_minor: '', trackStock: true, unit: 'units', barcode: '', isRawMaterial: false, isResell: false, category: '' });
    const [editingId, setEditingId] = useState(null);
    const [searchTerm, setSearchTerm] = useState('');
    const [isScanMode, setIsScanMode] = useState(false);
    const [scannerTarget, setScannerTarget] = useState('form'); // 'form' or 'search'
    const [previewType, setPreviewType] = useState('barcode'); // 'barcode' or 'qr'
    const [showAdjustmentModal, setShowAdjustmentModal] = useState(false);
    const [selectedProductForAdj, setSelectedProductForAdj] = useState(null);
    const [adjForm, setAdjForm] = useState({ action: 'remove', qty: '', reason: '', cost: '', supplierId: '', supplierName: '', invoiceNumber: '' });
    const [suppliers, setSuppliers] = useState([]);
    const [adjustments, setAdjustments] = useState([]);
    const barcodeRef = useRef(null);
    const qrRef = useRef(null);
    const fileInputRef = useRef(null);

    const handleImportClick = () => {
        if (fileInputRef.current) {
            fileInputRef.current.click();
        }
    };

    const handleFileChange = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            const res = await importService.importProducts(file);
            if (res.success) {
                const updatedList = await db.getProducts();
                setProducts(updatedList);
                showToast(t('success') || 'Success', `Successfully imported ${res.count} products!`);
            } else {
                showAlert('Error', res.message || 'Import failed.');
            }
        } catch (err) {
            console.error("Bulk import failed", err);
            showAlert('Error', 'Invalid Excel format or structure.');
        } finally {
            e.target.value = '';
        }
    };

    const startScan = async () => {
        try {
            document.body.classList.add('barcode-scanner-active');

            await BarcodeScanner.addListener('barcodeScanned', async result => {
                const scannedVal = result.barcode.displayValue;

                if (scannerTarget === 'search') {
                    // Find product and open edit modal
                    const product = products.find(p => p.barcode === scannedVal);
                    if (product) {
                        openEdit(product);
                    } else {
                        showToast(t('noProducts') || 'Product not found');
                    }
                } else {
                    setFormData(prev => ({ ...prev, barcode: scannedVal }));
                }

                setIsScanMode(false);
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
            // Ignore error
        }
    };

    const generateBarcode = () => {
        const uniqueId = Math.floor(10000000 + Math.random() * 90000000).toString();
        setFormData(prev => ({ ...prev, barcode: uniqueId }));
        showToast(t('barcodeGenerated') || 'Unique ID generated');
    };

    const saveCodeToGallery = async () => {
        try {
            let dataUrl = '';
            const sanitizedName = (formData.name || 'product').toLowerCase().replace(/[^a-z0-9]/g, '');
            const fileName = `${sanitizedName}_${formData.barcode || 'code'}.jpg`;

            const processAndSave = (svgElement) => {
                const svgData = new XMLSerializer().serializeToString(svgElement);
                const canvas = document.createElement('canvas');
                const ctx = canvas.getContext('2d');
                const img = new Image();
                img.onload = async () => {
                    const padding = 20;
                    const textHeightTop = 30;
                    const textHeightBottom = 30;
                    
                    canvas.width = img.width + (padding * 2);
                    canvas.height = img.height + padding + textHeightTop + textHeightBottom;
                    
                    // White background
                    ctx.fillStyle = 'white';
                    ctx.fillRect(0, 0, canvas.width, canvas.height);
                    
                    // Draw Product Name
                    ctx.fillStyle = 'black';
                    ctx.font = 'bold 16px sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillText((formData.name || 'Product').substring(0, 30), canvas.width / 2, padding + 15);
                    
                    // Draw Image
                    ctx.drawImage(img, padding, padding + textHeightTop);
                    
                    // Draw Price
                    ctx.font = 'bold 16px sans-serif';
                    const priceText = `Rs. ${parseFloat(formData.price || 0).toFixed(2)}`;
                    ctx.fillText(priceText, canvas.width / 2, canvas.height - 15);
                    
                    dataUrl = canvas.toDataURL('image/jpeg', 1.0);
                    await saveImageToGallery(dataUrl, fileName);
                    showToast('Label saved to gallery!');
                };
                img.src = 'data:image/svg+xml;base64,' + btoa(svgData);
            };

            if (previewType === 'barcode' && barcodeRef.current) {
                processAndSave(barcodeRef.current);
            } else if (previewType === 'qr' && qrRef.current) {
                processAndSave(qrRef.current);
            }
        } catch (error) {
            console.error('Save to gallery failed', error);
            showAlert('Error', 'Failed to save image');
        }
    };

    useEffect(() => {
        if (formData.barcode && previewType === 'barcode' && barcodeRef.current) {
            try {
                JsBarcode(barcodeRef.current, formData.barcode, {
                    format: "CODE128",
                    width: 2,
                    height: 80,
                    displayValue: true,
                    fontSize: 14,
                    background: "transparent"
                });
            } catch (e) {
                console.warn("Barcode generation error", e);
            }
        }
    }, [formData.barcode, previewType, showModal]);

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
    }, []);

    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.key === 'Escape' && showModal) {
                setShowModal(false);
            }
        };
        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [showModal]);

    const loadProducts = async () => {
        try {
            const data = await db.getProducts();
            setProducts((data || []).sort((a, b) => a.name.localeCompare(b.name)));
            const adjData = await db.getStockAdjustments();
            setAdjustments(adjData || []);
            const sups = await db.getSuppliers();
            setSuppliers(sups || []);
        } catch (error) {
            console.error("Error loading products:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSearchKeyDown = (e) => {
        if (e.key === 'Enter' && searchTerm) {
            const product = products.find(p => 
                (p.barcode && p.barcode === searchTerm) || 
                p.id.toString() === searchTerm || 
                p.name.toLowerCase().includes(searchTerm.toLowerCase())
            );
            if (product) {
                openEdit(product);
                setSearchTerm('');
            } else {
                showToast(t('noProducts') || 'Product not found');
            }
        }
    };

    const typeFilteredProducts = products.filter(p => {
        if (activeTab === 'raw') return !!p.isRawMaterial;
        return !p.isRawMaterial;
    });

    const filteredProducts = typeFilteredProducts.filter(p => {
        const matchesSearch = p.name.toLowerCase().includes(searchTerm.toLowerCase()) ||
            (p.barcode && p.barcode.includes(searchTerm)) ||
            p.id.toString().includes(searchTerm);
        const matchesCategory = selectedCategory === '' || p.category === selectedCategory;
        return matchesSearch && matchesCategory;
    });

    const filteredAdjustments = adjustments.filter(adj => {
        const matchesSearch = adj.productName.toLowerCase().includes(searchTerm.toLowerCase()) ||
            adj.reason.toLowerCase().includes(searchTerm.toLowerCase());
        const matchesFilter = logFilter === 'all' || adj.action === logFilter;
        
        const product = products.find(p => p.id === adj.productId);
        const isRaw = product ? !!product.isRawMaterial : !!adj.isRawMaterial;
        
        const matchesType = logTypeFilter === 'all' ||
            (logTypeFilter === 'finished' && !isRaw) ||
            (logTypeFilter === 'raw' && isRaw);

        // Date matching according to logFilterType
        let matchesDate = true;
        const adjDate = new Date(adj.timestamp);

        if (logFilterType === 'date') {
            const adjDateStr = adjDate.toISOString().split('T')[0];
            matchesDate = adjDateStr === logSelectedDate;
        } else if (logFilterType === 'month') {
            const adjMonthStr = adjDate.toISOString().slice(0, 7);
            matchesDate = adjMonthStr === logSelectedMonth;
        } else if (logFilterType === 'year') {
            const adjYearStr = adjDate.getFullYear().toString();
            matchesDate = adjYearStr === logSelectedYear;
        } else if (logFilterType === 'range') {
            if (logStartDate && logEndDate) {
                const start = new Date(logStartDate);
                start.setHours(0, 0, 0, 0);
                const end = new Date(logEndDate);
                end.setHours(23, 59, 59, 999);
                matchesDate = adjDate >= start && adjDate <= end;
            }
        }

        return matchesSearch && matchesFilter && matchesType && matchesDate;
    });

    const handleSubmit = async (e) => {
        e.preventDefault();

        // Check for negative margin (only for finished goods)
        const sellPrice = parseFloat(formData.price) || 0;
        const costPrice = parseFloat(formData.cost) || 0;

        if (!formData.isRawMaterial && sellPrice < costPrice) {
            const proceed = await showConfirm(
                t('lowMarginWarning') || 'Low Profit Margin',
                (t('lowMarginText') || 'The selling price is lower than the cost price. Do you want to proceed?')
            );
            if (!proceed) return;
        }

        try {
            let finalStock = 0;
            if (formData.trackStock) {
                if (['kg', 'l'].includes(formData.unit)) {
                    finalStock = (parseFloat(formData.stock_major) || 0) + ((parseFloat(formData.stock_minor) || 0) / 1000);
                } else {
                    finalStock = parseFloat(formData.stock) || 0;
                }
            }

            const productData = {
                name: formData.name,
                price: parseFloat(formData.price),
                cost: parseFloat(formData.cost) || 0,
                stock: finalStock,
                trackStock: formData.trackStock,
                unit: formData.unit || 'units',
                barcode: formData.barcode || '',
                isRawMaterial: formData.isRawMaterial || false,
                isResell: formData.isRawMaterial ? false : (formData.isResell || false),
                category: formData.category || ''
            };

            if (editingId) {
                await db.updateProduct({ ...productData, id: editingId });
            } else {
                await db.addProduct(productData);
            }

            setShowModal(false);
            setFormData({ name: '', price: '', cost: '', stock: '', stock_major: '', stock_minor: '', trackStock: true, unit: 'units', barcode: '', isRawMaterial: false, isResell: false, category: '' });
            setEditingId(null);
            loadProducts();
        } catch (error) {
            console.error("Error saving product:", error);
        }
    };

    const handleDelete = async (id) => {
        const confirmed = await showConfirm(t('confirmDeleteTitle') || 'Confirm Delete', t('confirmDelete'));
        if (confirmed) {
            try {
                await db.deleteProduct(id);
                loadProducts();
            } catch (error) {
                console.error("Error deleting product:", error);
                showAlert(t('error') || 'Error', t('deleteFailed') || 'Delete failed!');
            }
        }
    };

    const openEdit = (product) => {
        let major = '', minor = '';
        if (['kg', 'l'].includes(product.unit)) {
            const stockValue = parseFloat(product.stock) || 0;
            major = Math.floor(stockValue).toString();
            minor = Math.round((stockValue * 1000) % 1000).toString();
        }

        setFormData({
            name: product.name,
            price: product.price,
            cost: product.cost || '',
            stock: product.stock.toString(),
            stock_major: major,
            stock_minor: minor,
            trackStock: product.trackStock !== undefined ? product.trackStock : true,
            unit: product.unit || 'units',
            barcode: product.barcode || '',
            isRawMaterial: product.isRawMaterial || false,
            isResell: product.isResell || false,
            category: product.category || ''
        });
        setEditingId(product.id);
        setShowModal(true);
    };

    const openAdjustmentModal = (product) => {
        setSelectedProductForAdj(product);
        setAdjForm({
            action: 'remove',
            qty: '',
            reason: '',
            cost: product.cost ? parseFloat(product.cost).toFixed(2) : '',
            supplierId: '',
            supplierName: '',
            invoiceNumber: ''
        });
        setShowAdjustmentModal(true);
    };

    const submitAdjustment = async () => {
        if (!adjForm.qty || parseFloat(adjForm.qty) <= 0) {
            showAlert('Error', 'Please enter a valid quantity.');
            return;
        }
        if (!adjForm.reason) {
            showAlert('Error', 'Please select a reason for this adjustment.');
            return;
        }

        const qtyVal = parseFloat(adjForm.qty);
        const currentStock = parseFloat(selectedProductForAdj.stock) || 0;
        let newStock = currentStock;
        let newCost = parseFloat(selectedProductForAdj.cost) || 0;
        const restockCost = parseFloat(adjForm.cost) || 0;

        if (adjForm.action === 'remove') {
            if (qtyVal > currentStock) {
                showAlert('Error', 'Adjustment quantity cannot exceed current stock.');
                return;
            }
            newStock = currentStock - qtyVal;
        } else {
            newStock = currentStock + qtyVal;
            if (currentStock > 0) {
                newCost = parseFloat((((currentStock * newCost) + (qtyVal * restockCost)) / newStock).toFixed(2));
            } else {
                newCost = parseFloat(restockCost.toFixed(2));
            }
        }

        try {
            await db.updateProduct({
                ...selectedProductForAdj,
                stock: newStock,
                cost: newCost
            });

            const adjLog = {
                productId: selectedProductForAdj.id,
                productName: selectedProductForAdj.name,
                action: adjForm.action,
                qty: qtyVal,
                oldStock: currentStock,
                newStock: newStock,
                reason: adjForm.reason,
                unit: selectedProductForAdj.unit || 'units',
                cost: adjForm.action === 'add' ? parseFloat(restockCost.toFixed(2)) : parseFloat((parseFloat(selectedProductForAdj.cost) || 0).toFixed(2)),
                isRawMaterial: !!selectedProductForAdj.isRawMaterial,
                supplierId: adjForm.action === 'add' ? adjForm.supplierId : '',
                supplierName: adjForm.action === 'add' ? adjForm.supplierName : '',
                invoiceNumber: adjForm.action === 'add' ? adjForm.invoiceNumber : ''
            };

            await db.addStockAdjustment(adjLog);

            if (adjForm.action === 'add' && adjForm.supplierId) {
                const totalCost = qtyVal * restockCost;
                const expenseDoc = {
                    amount: totalCost,
                    category: 'Procurement',
                    description: `GRN Restock: ${selectedProductForAdj.name} (x${qtyVal} ${selectedProductForAdj.unit || 'units'}) from ${adjForm.supplierName}${adjForm.invoiceNumber ? ` [Invoice #${adjForm.invoiceNumber}]` : ''}`,
                    timestamp: new Date().toISOString()
                };
                await db.addExpense(expenseDoc);
            }

            setShowAdjustmentModal(false);
            setSelectedProductForAdj(null);
            showToast('Success', 'Stock adjusted successfully!');
            loadProducts();
        } catch (error) {
            console.error("Adjustment failed", error);
            showAlert('Error', 'Failed to adjust stock. Please try again.');
        }
    };

    const getLogDateFilterText = () => {
        if (logFilterType === 'date') return `Daily_${logSelectedDate}`;
        if (logFilterType === 'month') return `Monthly_${logSelectedMonth}`;
        if (logFilterType === 'year') return `Yearly_${logSelectedYear}`;
        if (logFilterType === 'range') return `Range_${logStartDate}_to_${logEndDate}`;
        return 'All_Dates';
    };

    const getLogDateFilterHeader = () => {
        if (logFilterType === 'date') return `Date: ${logSelectedDate}`;
        if (logFilterType === 'month') return `Month: ${logSelectedMonth}`;
        if (logFilterType === 'year') return `Year: ${logSelectedYear}`;
        if (logFilterType === 'range') return `${logStartDate} to ${logEndDate}`;
        return 'All Dates';
    };

    const exportWastageExcel = () => {
        const additions = filteredAdjustments.filter(adj => adj.action === 'add');
        const removals = filteredAdjustments.filter(adj => adj.action === 'remove');

        const formatRow = (adj) => {
            const product = products.find(p => p.id === adj.productId);
            const isRaw = product ? !!product.isRawMaterial : !!adj.isRawMaterial;
            return {
                'Date & Time': new Date(adj.timestamp).toLocaleString(),
                'Item Name': adj.productName,
                'Item Type': isRaw ? 'Raw Material' : 'Finished Good',
                'Quantity': adj.qty,
                'Unit': adj.unit || 'units',
                'Reason': adj.reason,
                'Unit Cost (LKR)': adj.cost || 0,
                'Total Valuation (LKR)': adj.qty * (adj.cost || 0)
            };
        };

        const additionsRows = additions.map(formatRow);
        const removalsRows = removals.map(formatRow);

        const wb = XLSX.utils.book_new();
        const wsAdd = XLSX.utils.json_to_sheet(additionsRows.length ? additionsRows : [{ 'Notice': 'No adjustments logged in this range' }]);
        const wsRemove = XLSX.utils.json_to_sheet(removalsRows.length ? removalsRows : [{ 'Notice': 'No wastages logged in this range' }]);

        XLSX.utils.book_append_sheet(wb, wsAdd, 'Stock Adjustments');
        XLSX.utils.book_append_sheet(wb, wsRemove, 'Wastages');

        const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'binary' });
        const s2ab = (s) => {
            const buf = new ArrayBuffer(s.length);
            const view = new Uint8Array(buf);
            for (let i = 0; i < s.length; i++) view[i] = s.charCodeAt(i) & 0xFF;
            return buf;
        };

        const dateSuffix = getLogDateFilterText();
        const filename = `Wastage_Adjustments_Report_${dateSuffix}_${new Date().toISOString().slice(0, 10)}.xlsx`;

        const blob = new Blob([s2ab(wbout)], { type: 'application/octet-stream' });
        saveAndShareFile(blob, filename);
        showToast('Success', 'Wastage & Adjustments Excel Report downloaded successfully!');
    };

    const exportWastagePDF = () => {
        const doc = new jsPDF();
        doc.setFontSize(18);
        doc.setFont("helvetica", "bold");
        doc.text('SmartBIZ 360 - Wastage & Stock Adjustments Report', 14, 20);
        doc.setFontSize(10);
        doc.setFont("helvetica", "normal");
        doc.text(`Generated Date: ${new Date().toLocaleString()}`, 14, 26);
        
        const filterHeader = getLogDateFilterHeader();
        doc.text(`Filter Criteria: ${filterHeader}`, 14, 32);

        let yPos = 40;

        const additions = filteredAdjustments.filter(adj => adj.action === 'add');
        const removals = filteredAdjustments.filter(adj => adj.action === 'remove');

        const cols = ['Date & Time', 'Item Name', 'Item Type', 'Qty', 'Reason', 'Valuation (LKR)'];
        
        const mapRows = (list) => list.map(adj => {
            const product = products.find(p => p.id === adj.productId);
            const isRaw = product ? !!product.isRawMaterial : !!adj.isRawMaterial;
            return [
                new Date(adj.timestamp).toLocaleString(),
                adj.productName,
                isRaw ? 'Raw' : 'FG',
                `${adj.qty} ${adj.unit || 'units'}`,
                adj.reason,
                adj.cost > 0 ? `LKR ${(adj.qty * adj.cost).toFixed(2)}` : 'LKR 0.00'
            ];
        });

        // 1. Stock Adjustments Table
        doc.setFontSize(13);
        doc.setFont("helvetica", "bold");
        doc.text('1. Stock Adjustments (Additions / Restocks)', 14, yPos);
        yPos += 5;

        if (additions.length === 0) {
            doc.setFontSize(10);
            doc.setFont("helvetica", "italic");
            doc.text('No adjustments / restocks logged in this range.', 14, yPos + 5);
            yPos += 15;
        } else {
            autoTable(doc, {
                startY: yPos,
                head: [cols],
                body: mapRows(additions),
                theme: 'striped',
                headStyles: { fillColor: [16, 185, 129] },
                styles: { fontSize: 8 },
                didDrawPage: (data) => {
                    yPos = data.cursor.y + 15;
                }
            });
        }

        // 2. Wastage Logs Table
        if (yPos + 40 > doc.internal.pageSize.getHeight()) {
            doc.addPage();
            yPos = 20;
        }

        doc.setFontSize(13);
        doc.setFont("helvetica", "bold");
        doc.text('2. Wastages (Removals / Reductions)', 14, yPos);
        yPos += 5;

        if (removals.length === 0) {
            doc.setFontSize(10);
            doc.setFont("helvetica", "italic");
            doc.text('No wastage / removals logged in this range.', 14, yPos + 5);
            yPos += 15;
        } else {
            autoTable(doc, {
                startY: yPos,
                head: [cols],
                body: mapRows(removals),
                theme: 'striped',
                headStyles: { fillColor: [239, 68, 68] },
                styles: { fontSize: 8 },
                didDrawPage: (data) => {
                    yPos = data.cursor.y + 15;
                }
            });
        }

        const dateSuffix = getLogDateFilterText();
        const filename = `Wastage_Adjustments_Report_${dateSuffix}_${new Date().toISOString().slice(0, 10)}.pdf`;

        saveAndShareFile(doc.output('blob'), filename);
        showToast('Success', 'Wastage & Adjustments PDF Report downloaded successfully!');
    };

    const exportExcelReport = () => {
        const finished = products.filter(p => !p.isRawMaterial);
        const raw = products.filter(p => !!p.isRawMaterial);
        
        const finishedRows = finished.map(p => ({
            'Product ID': p.id,
            'Product Name': p.name,
            'Selling Price (LKR)': p.price,
            'Cost Price (LKR)': p.cost,
            'Current Stock': p.stock || 0,
            'Unit': p.unit || 'units',
            'Total Stock Value (Cost)': (p.cost || 0) * (p.stock || 0),
            'Barcode': p.barcode || 'N/A'
        }));

        const totalFinishedValuation = finished.reduce((sum, p) => sum + (p.cost || 0) * (p.stock || 0), 0);
        finishedRows.push({
            'Product ID': 'SUMMARY',
            'Product Name': 'Total Finished Goods Stock Value',
            'Selling Price (LKR)': '',
            'Cost Price (LKR)': '',
            'Current Stock': '',
            'Unit': '',
            'Total Stock Value (Cost)': totalFinishedValuation,
            'Barcode': ''
        });

        const rawRows = raw.map(p => ({
            'Material ID': p.id,
            'Material Name': p.name,
            'Cost Price (LKR)': p.cost,
            'Current Stock': p.stock || 0,
            'Unit': p.unit || 'units',
            'Total Stock Value (Cost)': (p.cost || 0) * (p.stock || 0)
        }));

        const totalRawValuation = raw.reduce((sum, p) => sum + (p.cost || 0) * (p.stock || 0), 0);
        rawRows.push({
            'Material ID': 'SUMMARY',
            'Material Name': 'Total Raw Materials Stock Value',
            'Cost Price (LKR)': '',
            'Current Stock': '',
            'Unit': '',
            'Total Stock Value (Cost)': totalRawValuation
        });

        const wb = XLSX.utils.book_new();
        const wsFinished = XLSX.utils.json_to_sheet(finishedRows);
        const wsRaw = XLSX.utils.json_to_sheet(rawRows);
        
        XLSX.utils.book_append_sheet(wb, wsFinished, 'Finished Goods');
        XLSX.utils.book_append_sheet(wb, wsRaw, 'Raw Materials');

        const wbout = XLSX.write(wb, { bookType: 'xlsx', type: 'binary' });
        const s2ab = (s) => {
            const buf = new ArrayBuffer(s.length);
            const view = new Uint8Array(buf);
            for (let i=0; i<s.length; i++) view[i] = s.charCodeAt(i) & 0xFF;
            return buf;
        };
        
        const blob = new Blob([s2ab(wbout)], { type: 'application/octet-stream' });
        saveAndShareFile(blob, `Current_Stock_Report_${new Date().toISOString().slice(0, 10)}.xlsx`);
        showToast(t('success') || 'Success', 'Stock Excel Report downloaded successfully!');
    };

    const exportPDFReport = () => {
        const doc = new jsPDF();
        const finished = products.filter(p => !p.isRawMaterial);
        const raw = products.filter(p => !!p.isRawMaterial);

        doc.setFontSize(18);
        doc.text('SmartBIZ 360 - Current Stock Report', 14, 20);
        doc.setFontSize(10);
        doc.text(`Generated Date: ${new Date().toLocaleString()}`, 14, 26);
        
        let yPos = 35;

        // Finished Goods Table
        doc.setFontSize(14);
        doc.text('1. Finished Goods', 14, yPos);
        yPos += 5;

        const finishedCols = ['Item ID', 'Name', 'Unit Price', 'Cost', 'Stock', 'Valuation (Cost)'];
        const finishedRows = finished.map(p => [
            p.id,
            p.name,
            `LKR ${parseFloat(p.price || 0).toFixed(2)}`,
            `LKR ${parseFloat(p.cost || 0).toFixed(2)}`,
            `${p.stock || 0} ${p.unit || 'units'}`,
            `LKR ${(parseFloat(p.cost || 0) * parseFloat(p.stock || 0)).toFixed(2)}`
        ]);

        const totalFinishedValuation = finished.reduce((sum, p) => sum + (parseFloat(p.cost || 0) * parseFloat(p.stock || 0)), 0);

        autoTable(doc, {
            startY: yPos,
            head: [finishedCols],
            body: finishedRows,
            theme: 'striped',
            styles: { fontSize: 8 },
            didDrawPage: (data) => {
                yPos = data.cursor.y + 15;
            }
        });

        // Raw Materials Table
        if (yPos + 40 > doc.internal.pageSize.getHeight()) {
            doc.addPage();
            yPos = 20;
        }

        doc.setFontSize(14);
        doc.setFont("helvetica", "bold");
        doc.text('2. Raw Materials', 14, yPos);
        yPos += 5;

        const rawCols = ['Material ID', 'Name', 'Cost', 'Stock', 'Valuation (Cost)'];
        const rawRows = raw.map(p => [
            p.id,
            p.name,
            `LKR ${parseFloat(p.cost || 0).toFixed(2)}`,
            `${p.stock || 0} ${p.unit || 'units'}`,
            `LKR ${(parseFloat(p.cost || 0) * parseFloat(p.stock || 0)).toFixed(2)}`
        ]);

        const totalRawValuation = raw.reduce((sum, p) => sum + (parseFloat(p.cost || 0) * parseFloat(p.stock || 0)), 0);

        autoTable(doc, {
            startY: yPos,
            head: [rawCols],
            body: rawRows,
            theme: 'striped',
            styles: { fontSize: 8 },
            didDrawPage: (data) => {
                yPos = data.cursor.y + 15;
            }
        });

        // Add summary text for finished goods, raw materials and overall inventory valuation
        if (yPos + 35 > doc.internal.pageSize.getHeight()) {
            doc.addPage();
            yPos = 20;
        }
        doc.setFontSize(10);
        doc.setFont("helvetica", "bold");
        doc.text(`Total Finished Goods Valuation (Cost): LKR ${totalFinishedValuation.toFixed(2)}`, 14, yPos);
        yPos += 8;
        doc.text(`Total Raw Materials Valuation (Cost): LKR ${totalRawValuation.toFixed(2)}`, 14, yPos);
        yPos += 8;
        doc.text(`Total Inventory Valuation (Cost): LKR ${(totalFinishedValuation + totalRawValuation).toFixed(2)}`, 14, yPos);

        saveAndShareFile(doc.output('blob'), `Current_Stock_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
        showToast(t('success') || 'Success', 'Stock PDF Report downloaded successfully!');
    };

    return (
        <div className={`flex flex-col h-full bg-gray-50 ${isScanMode ? 'bg-transparent' : ''}`}>
            {/* Main UI Container */}
            <div className={`flex-1 overflow-hidden flex flex-col p-4 sm:p-6 space-y-6 ${isScanMode ? 'scanner-hide' : ''}`}>
                    <div className="flex flex-col sm:flex-row sm:justify-between sm:items-center gap-4">
                    <h2 className="text-2xl font-bold text-gray-800">{t('productManagement')}</h2>
                    <div className="flex flex-col sm:flex-row gap-2 w-full sm:w-auto">
                        <div className="flex gap-2">
                            {activeTab !== 'wastage' && (
                                <>
                                    <button
                                        onClick={handleImportClick}
                                        className="px-4 py-2.5 text-xs font-black rounded-xl border transition-all duration-300 flex items-center justify-center gap-2 bg-blue-50/85 border-blue-200 text-blue-700 hover:bg-blue-600 hover:text-white hover:border-transparent hover:shadow-lg hover:shadow-blue-500/20 active:scale-95 flex-1 sm:flex-none"
                                    >
                                        <Upload size={16} /> Import Excel
                                    </button>
                                    <button
                                        onClick={importService.downloadProductsTemplate}
                                        className="px-4 py-2.5 text-xs font-black rounded-xl border transition-all duration-300 flex items-center justify-center gap-2 bg-gray-50 border-gray-200 text-gray-700 hover:bg-gray-600 hover:text-white hover:border-transparent hover:shadow-lg hover:shadow-gray-500/20 active:scale-95 flex-1 sm:flex-none"
                                        title="Download Excel Import Template"
                                    >
                                        <Download size={16} /> Template
                                    </button>
                                    <input 
                                        type="file" 
                                        ref={fileInputRef} 
                                        onChange={handleFileChange} 
                                        accept=".xlsx, .xls" 
                                        className="hidden" 
                                    />
                                </>
                            )}
                        </div>
                        {activeTab !== 'wastage' && (
                            <button
                                onClick={() => {
                                    setFormData({ name: '', price: '', cost: '', stock: '', stock_major: '', stock_minor: '', trackStock: true, unit: 'units', barcode: '', isRawMaterial: activeTab === 'raw', isResell: false, category: '' });
                                    setEditingId(null);
                                    setShowModal(true);
                                }}
                                className="btn-premium text-white px-5 py-2.5 rounded-xl flex items-center justify-center gap-2 font-bold shadow-[0_8px_20px_-6px_rgba(59,130,246,0.5)] w-full sm:w-auto text-xs sm:text-sm"
                            >
                                <Plus size={20} />
                                {activeTab === 'raw' ? (t('addRawMaterial') || 'Add Raw Material') : t('addProduct')}
                            </button>
                        )}
                    </div>
                </div>

                <div className="flex space-x-1 p-1 bg-gray-200/50 rounded-xl w-max mb-[-10px] shrink-0">
                    <button
                        onClick={() => { setActiveTab('finished'); setSelectedCategory(''); }}
                        className={`px-4 py-2 rounded-lg font-bold text-sm transition-all duration-300 ${
                            activeTab === 'finished'
                                ? 'bg-white text-blue-600 shadow-sm'
                                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                        }`}
                    >
                        {t('finishedGoods') || 'Finished Goods'}
                    </button>
                    <button
                        onClick={() => { setActiveTab('raw'); setSelectedCategory(''); }}
                        className={`px-4 py-2 rounded-lg font-bold text-sm transition-all duration-300 ${
                            activeTab === 'raw'
                                ? 'bg-white text-blue-600 shadow-sm'
                                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                        }`}
                    >
                        {t('rawMaterials') || 'Raw Materials'}
                    </button>
                    <button
                        onClick={() => { setActiveTab('wastage'); setSelectedCategory(''); }}
                        className={`px-4 py-2 rounded-lg font-bold text-sm transition-all duration-300 ${
                            activeTab === 'wastage'
                                ? 'bg-white text-blue-600 shadow-sm'
                                : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                        }`}
                    >
                        {t('wastageAndAdjustments') || 'Wastage & Adjustments'}
                    </button>
                </div>

                {/* Product List */}
                <div className="bg-white rounded-xl shadow-sm border border-gray-100 flex flex-col flex-1 min-h-0 overflow-hidden">
                    <div className="p-4 border-b border-gray-100 flex flex-col sm:flex-row gap-4 items-center shrink-0">
                        <div className="relative flex-1 w-full max-w-md">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                            <input
                                type="text"
                                value={searchTerm}
                                onChange={(e) => setSearchTerm(e.target.value)}
                                onKeyDown={handleSearchKeyDown}
                                placeholder={activeTab === 'wastage' ? 'Search logs by item or reason...' : (window.innerWidth < 1024 ? t('searchPlaceholder') : (t('searchPlaceholder').split('/')[0].trim() + '...'))}
                                className="w-full pl-10 pr-12 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                            />
                            {activeTab !== 'wastage' && window.Capacitor && window.innerWidth < 1024 && (
                                <button
                                    onClick={() => {
                                        setScannerTarget('search');
                                        setIsScanMode(true);
                                    }}
                                    className="absolute right-2 top-1/2 -translate-y-1/2 p-2 text-blue-600 hover:bg-blue-50 rounded-md transition-colors"
                                    title="Scan to Find Product"
                                >
                                    <Camera size={20} />
                                </button>
                            )}
                        </div>
                        {activeTab !== 'wastage' ? (
                            <div className="w-full sm:w-48">
                                <select
                                    value={selectedCategory}
                                    onChange={(e) => setSelectedCategory(e.target.value)}
                                    className="w-full px-3 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-sm font-semibold text-gray-700"
                                >
                                    <option value="">All Categories</option>
                                    {activeTab === 'raw' ? (
                                        <>
                                            <option value="Flour">Flour & Grains</option>
                                            <option value="Sweeteners">Sweeteners</option>
                                            <option value="Fats">Fats & Oils</option>
                                            <option value="Dairy">Dairy & Eggs</option>
                                            <option value="Leavening">Leavening Agents</option>
                                            <option value="Flavors">Flavors & Additives</option>
                                            <option value="Packaging">Packaging</option>
                                            <option value="Toppings">Toppings & Nuts</option>
                                            <option value="Other">Other</option>
                                        </>
                                    ) : (
                                        <>
                                            <option value="Bread">Bread</option>
                                            <option value="Cakes">Cakes</option>
                                            <option value="Buns">Buns</option>
                                            <option value="Savory">Savory</option>
                                            <option value="Sweets">Sweets</option>
                                            <option value="Beverages">Beverages</option>
                                            <option value="Other">Other</option>
                                        </>
                                    )}
                                </select>
                            </div>
                        ) : (
                            <div className="flex flex-wrap gap-3 items-center w-full sm:w-auto">
                                <div className="flex bg-gray-100 p-0.5 rounded-xl shrink-0 border border-gray-200 select-none">
                                    <button
                                        onClick={() => setLogFilter('all')}
                                        className={`px-4 py-1.5 text-xs font-black rounded-lg transition-all ${logFilter === 'all' ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                                    >
                                        {t('all') || 'All'}
                                    </button>
                                    <button
                                        onClick={() => setLogFilter('add')}
                                        className={`px-4 py-1.5 text-xs font-black rounded-lg transition-all ${logFilter === 'add' ? 'bg-green-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                                    >
                                        {t('adjustments') || 'Adjustments'}
                                    </button>
                                    <button
                                        onClick={() => setLogFilter('remove')}
                                        className={`px-4 py-1.5 text-xs font-black rounded-lg transition-all ${logFilter === 'remove' ? 'bg-red-600 text-white shadow-sm' : 'text-gray-500 hover:text-gray-800'}`}
                                    >
                                        {t('wastage') || 'Wastage'}
                                    </button>
                                </div>
                                <div className="w-full sm:w-40 relative">
                                    <select
                                        value={logFilterType}
                                        onChange={(e) => setLogFilterType(e.target.value)}
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-xs font-bold text-gray-700"
                                    >
                                        <option value="all">All Dates</option>
                                        <option value="date">Daily</option>
                                        <option value="month">Monthly</option>
                                        <option value="year">Yearly</option>
                                        <option value="range">Date Range</option>
                                    </select>
                                </div>

                                {logFilterType === 'date' && (
                                    <div className="w-full sm:w-40">
                                        <input
                                            type="date"
                                            value={logSelectedDate}
                                            onChange={(e) => setLogSelectedDate(e.target.value)}
                                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-bold text-gray-700 bg-white"
                                        />
                                    </div>
                                )}

                                {logFilterType === 'month' && (
                                    <div className="w-full sm:w-40">
                                        <input
                                            type="month"
                                            value={logSelectedMonth}
                                            onChange={(e) => setLogSelectedMonth(e.target.value)}
                                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-bold text-gray-700 bg-white"
                                        />
                                    </div>
                                )}

                                {logFilterType === 'year' && (
                                    <div className="w-full sm:w-28">
                                        <input
                                            type="number"
                                            min="2020"
                                            max="2100"
                                            value={logSelectedYear}
                                            onChange={(e) => setLogSelectedYear(e.target.value)}
                                            className="w-full px-3 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 text-xs font-bold text-gray-700 bg-white"
                                        />
                                    </div>
                                )}

                                {logFilterType === 'range' && (
                                    <div className="flex items-center gap-1.5 w-full sm:w-auto">
                                        <input
                                            type="date"
                                            value={logStartDate}
                                            onChange={(e) => setLogStartDate(e.target.value)}
                                            className="px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                                            title="Start Date"
                                        />
                                        <span className="text-gray-400 text-xs font-bold">to</span>
                                        <input
                                            type="date"
                                            value={logEndDate}
                                            onChange={(e) => setLogEndDate(e.target.value)}
                                            className="px-2 py-1.5 border border-gray-200 rounded-lg text-xs font-bold text-gray-700 outline-none focus:ring-2 focus:ring-blue-500 bg-white"
                                            title="End Date"
                                        />
                                    </div>
                                )}

                                <div className="w-full sm:w-40">
                                    <select
                                        value={logTypeFilter}
                                        onChange={(e) => setLogTypeFilter(e.target.value)}
                                        className="w-full px-3 py-1.5 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500 bg-white text-xs font-bold text-gray-700"
                                    >
                                        <option value="all">All Item Types</option>
                                        <option value="finished">Finished Goods</option>
                                        <option value="raw">Raw Materials</option>
                                    </select>
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="hidden sm:block flex-1 overflow-auto min-h-0 custom-scrollbar">
                        {activeTab === 'wastage' ? (
                            <table className="w-full text-left">
                                <thead className="bg-gray-50 text-gray-600 font-medium border-b border-gray-100">
                                    <tr>
                                        <th className="p-4">Date & Time</th>
                                        <th className="p-4">Item Name</th>
                                        <th className="p-4">Item Type</th>
                                        <th className="p-4">Action</th>
                                        <th className="p-4">Qty</th>
                                        <th className="p-4">Reason / Notes</th>
                                        <th className="p-4 text-right">Valuation</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {loading ? (
                                        <tr>
                                            <td colSpan="7" className="p-8 text-center text-gray-500">{t('loading')}</td>
                                        </tr>
                                    ) : filteredAdjustments.length === 0 ? (
                                        <tr>
                                            <td colSpan="7" className="p-8 text-center text-gray-500">No stock adjustments logged yet.</td>
                                        </tr>
                                    ) : (
                                        filteredAdjustments.map((adj) => (
                                            <tr key={adj.id} className="hover:bg-gray-50 transition-colors">
                                                <td className="p-4 text-xs font-semibold text-gray-500">
                                                    {new Date(adj.timestamp).toLocaleString()}
                                                </td>
                                                <td className="p-4 font-bold text-gray-800">{adj.productName}</td>
                                                <td className="p-4">
                                                    {(() => {
                                                        const p = products.find(prod => prod.id === adj.productId);
                                                        const isRaw = p ? !!p.isRawMaterial : !!adj.isRawMaterial;
                                                        return (
                                                            <span className={`px-2 py-0.5 rounded text-xs font-bold ${isRaw ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                                                                {isRaw ? (t('rawMaterials') || 'Raw Materials') : (t('finishedGoods') || 'Finished Goods')}
                                                            </span>
                                                        );
                                                    })()}
                                                </td>
                                                <td className="p-4">
                                                    <span className={`px-2.5 py-1 text-xs font-bold rounded-lg ${adj.action === 'add' ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-red-100 text-red-700 border border-red-200'}`}>
                                                        {adj.action === 'add' ? 'Added / Restocked' : 'Removed / Wastage'}
                                                    </span>
                                                </td>
                                                <td className="p-4 font-bold text-gray-700">
                                                    {adj.action === 'add' ? '+' : '-'}{adj.qty} {adj.unit || 'units'}
                                                </td>
                                                <td className="p-4 text-xs text-gray-600 font-medium">
                                                    <div>{adj.reason}</div>
                                                    {adj.supplierName && (
                                                        <div className="text-[10px] text-gray-500 mt-1">
                                                            <span className="font-semibold">{t('supplierLabel') || 'Supplier'}:</span> {adj.supplierName}
                                                            {adj.invoiceNumber && (
                                                                <> | <span className="font-semibold">{t('invoiceLabel') || 'Inv'}:</span> #{adj.invoiceNumber}</>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className={`p-4 text-right font-bold ${adj.action === 'add' ? 'text-green-600' : 'text-red-600'}`}>
                                                    {adj.cost > 0 
                                                        ? `${adj.action === 'add' ? '+' : '-'} LKR ${(adj.qty * adj.cost).toFixed(2)}` 
                                                        : 'LKR 0.00'
                                                    }
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        ) : (
                            <table className="w-full text-left">
                                <thead className="bg-gray-50 text-gray-600 font-medium border-b border-gray-100">
                                    <tr>
                                        <th className="p-4">{t('name')}</th>
                                        <th className="p-4">{t('category') || 'Category'}</th>
                                        <th className="p-4">{t('cost')}</th>
                                        <th className="p-4">
                                            {activeTab === 'raw' 
                                                ? (t('totalCost') || 'Total Cost') 
                                                : t('price')
                                            }
                                        </th>
                                        <th className="p-4">{t('stock')}</th>
                                        <th className="p-4 text-right">{t('actions')}</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-gray-100">
                                    {loading ? (
                                        <tr>
                                            <td colSpan="6" className="p-8 text-center text-gray-500">{t('loading')}</td>
                                        </tr>
                                    ) : filteredProducts.length === 0 ? (
                                        <tr>
                                            <td colSpan="6" className="p-8 text-center text-gray-500">{t('noProducts')}</td>
                                        </tr>
                                    ) : (
                                        filteredProducts.map((product) => (
                                            <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                                                <td className="p-4">
                                                    <div className="font-semibold text-gray-800">{product.name}</div>
                                                    {!product.isRawMaterial && (
                                                        <div className="mt-1">
                                                            {product.isResell ? (
                                                                <span className="px-1.5 py-0.2 text-[9px] font-extrabold bg-cyan-50 text-cyan-600 border border-cyan-100 rounded tracking-wider uppercase">Resell Item</span>
                                                            ) : (
                                                                <span className="px-1.5 py-0.2 text-[9px] font-extrabold bg-purple-50 text-purple-600 border border-purple-100 rounded tracking-wider uppercase">Manufactured</span>
                                                            )}
                                                        </div>
                                                    )}
                                                </td>
                                                <td className="p-4">
                                                    <span className="px-2.5 py-1 text-xs font-semibold bg-gray-100 border border-gray-200 text-gray-700 rounded-lg">
                                                        {product.category || 'Other'}
                                                    </span>
                                                </td>
                                                <td className="p-4 text-gray-500">{formatCurrency(product.cost || 0)}</td>
                                                <td className={`p-4 font-semibold ${activeTab === 'raw' ? 'text-blue-600' : 'text-green-600'}`}>
                                                    {activeTab === 'raw' 
                                                        ? formatCurrency((product.stock || 0) * (product.cost || 0))
                                                        : formatCurrency(product.price)
                                                    }
                                                </td>
                                                <td className="p-4">
                                                    {!!product.trackStock ? (
                                                        <span className={`px-2 py-1 rounded-full text-xs font-medium ${product.stock > 10 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                                            {product.stock} {t(product.unit || 'units')} {t('inStock')}
                                                        </span>
                                                    ) : (
                                                        <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700 flex w-fit items-center gap-1">
                                                            {t('serviceUnlimited')}
                                                        </span>
                                                    )}
                                                </td>
                                                <td className="p-4 text-right space-x-2">
                                                    {!!product.trackStock && (
                                                        <button
                                                            onClick={() => openAdjustmentModal(product)}
                                                            className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors inline-flex items-center justify-center shrink-0"
                                                            title="Adjust Stock / Record Wastage"
                                                        >
                                                            <Sliders size={18} />
                                                        </button>
                                                    )}
                                                    <button
                                                        onClick={() => openEdit(product)}
                                                        className="p-2 text-blue-600 hover:bg-blue-50 rounded-lg transition-colors"
                                                    >
                                                        <Edit size={18} />
                                                    </button>
                                                    <button
                                                        onClick={() => handleDelete(product.id)}
                                                        className="p-2 text-red-600 hover:bg-red-50 rounded-lg transition-colors"
                                                    >
                                                        <Trash2 size={18} />
                                                    </button>
                                                </td>
                                            </tr>
                                        ))
                                    )}
                                </tbody>
                            </table>
                        )}
                    </div>

                    {/* Mobile View Card List */}
                    <div className="sm:hidden flex-1 overflow-y-auto min-h-0 space-y-3 p-3 custom-scrollbar">
                        {activeTab === 'wastage' ? (
                            loading ? (
                                <div className="text-center text-gray-500 py-10 font-medium">
                                    <div className="animate-pulse flex flex-col items-center gap-2">
                                        <div className="h-4 w-24 bg-gray-200 rounded"></div>
                                        <span>{t('loading')}</span>
                                    </div>
                                </div>
                            ) : filteredAdjustments.length === 0 ? (
                                <div className="text-center text-gray-400 py-10 border-2 border-dashed border-gray-100 rounded-xl">
                                    <Package className="mx-auto mb-2 opacity-20" size={48} />
                                    <p className="font-medium">No stock adjustments logged.</p>
                                </div>
                            ) : (
                                filteredAdjustments.map((adj) => (
                                    <div key={adj.id} className="bg-gray-50 border border-gray-100 rounded-xl p-4 space-y-3 shadow-sm">
                                        <div className="flex justify-between items-start">
                                            <div>
                                                <h4 className="font-bold text-gray-800 leading-tight">{adj.productName}</h4>
                                                <div className="flex flex-wrap items-center gap-1.5 mt-1">
                                                    <span className="text-[10px] text-gray-400 font-medium">{new Date(adj.timestamp).toLocaleString()}</span>
                                                    {(() => {
                                                        const p = products.find(prod => prod.id === adj.productId);
                                                        const isRaw = p ? !!p.isRawMaterial : !!adj.isRawMaterial;
                                                        return (
                                                            <span className={`px-1.5 py-0.2 rounded text-[9px] font-bold ${isRaw ? 'bg-purple-100 text-purple-700' : 'bg-blue-100 text-blue-700'}`}>
                                                                {isRaw ? 'Raw' : 'FG'}
                                                            </span>
                                                        );
                                                    })()}
                                                </div>
                                            </div>
                                            <span className={`px-2 py-0.5 text-[10px] font-bold rounded-lg ${adj.action === 'add' ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-red-100 text-red-700 border border-red-200'}`}>
                                                {adj.action === 'add' ? 'Added' : 'Wastage'}
                                            </span>
                                        </div>
                                        <div className="flex justify-between items-center text-xs pt-2 border-t border-gray-200/50">
                                            <div>
                                                <span className="text-gray-500 block">Quantity</span>
                                                <span className="font-bold text-gray-800">{adj.action === 'add' ? '+' : '-'}{adj.qty} {adj.unit || 'units'}</span>
                                            </div>
                                            <div>
                                                <span className="text-gray-500 block">Reason</span>
                                                <span className="font-medium text-gray-800">{adj.reason}</span>
                                                {adj.supplierName && (
                                                    <span className="block text-[9px] text-gray-500 mt-1">
                                                        From: {adj.supplierName}{adj.invoiceNumber && ` #${adj.invoiceNumber}`}
                                                    </span>
                                                )}
                                            </div>
                                            {adj.cost > 0 && (
                                                <div className="text-right">
                                                    <span className="text-gray-500 block">Valuation</span>
                                                    <span className={`font-black ${adj.action === 'add' ? 'text-green-600' : 'text-red-600'}`}>
                                                        {adj.action === 'add' ? '+' : '-'} LKR {(adj.qty * adj.cost).toFixed(2)}
                                                    </span>
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )
                        ) : (
                            loading ? (
                                <div className="text-center text-gray-500 py-10 font-medium">
                                    <div className="animate-pulse flex flex-col items-center gap-2">
                                        <div className="h-4 w-24 bg-gray-200 rounded"></div>
                                        <span>{t('loading')}</span>
                                    </div>
                                </div>
                            ) : filteredProducts.length === 0 ? (
                                <div className="text-center text-gray-400 py-10 border-2 border-dashed border-gray-100 rounded-xl">
                                    <Package className="mx-auto mb-2 opacity-20" size={48} />
                                    <p className="font-medium">{t('noProducts')}</p>
                                </div>
                            ) : (
                                filteredProducts.map((product) => (
                                    <div key={product.id} className="bg-gray-50 border border-gray-100 rounded-xl p-4 space-y-4 shadow-sm active:bg-gray-100 active:scale-[0.98] transition-all">
                                        <div className="flex justify-between items-start gap-3">
                                            <div className="flex-1 min-w-0">
                                                <h4 className="font-bold text-gray-800 text-lg leading-tight mb-1">{product.name}</h4>
                                                {!product.isRawMaterial && (
                                                    <div className="mb-2">
                                                        {product.isResell ? (
                                                            <span className="text-[9px] px-1.5 py-0.5 bg-cyan-50 text-cyan-600 border border-cyan-100 rounded font-bold uppercase tracking-wider">Resell Item</span>
                                                        ) : (
                                                            <span className="text-[9px] px-1.5 py-0.5 bg-purple-50 text-purple-600 border border-purple-100 rounded font-bold uppercase tracking-wider">Manufactured</span>
                                                        )}
                                                    </div>
                                                )}
                                                <div className="flex flex-wrap items-center gap-2">
                                                    <span className={`text-sm font-bold px-2 py-0.5 rounded border ${activeTab === 'raw' ? 'text-blue-600 bg-blue-50 border-blue-100' : 'text-green-600 bg-green-50 border-green-100'}`}>
                                                        {activeTab === 'raw'
                                                            ? `Total Value: ${formatCurrency((product.stock || 0) * (product.cost || 0))}`
                                                            : formatCurrency(product.price)
                                                        }
                                                    </span>
                                                    {product.cost > 0 && (
                                                        <span className="text-[11px] text-gray-500 font-medium">
                                                            {t('cost')}: {formatCurrency(product.cost)}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>
                                            <div className="flex gap-1 shrink-0">
                                                {!!product.trackStock && (
                                                    <button
                                                        onClick={() => openAdjustmentModal(product)}
                                                        className="p-2.5 text-blue-600 bg-white border border-gray-200 rounded-xl shadow-sm hover:bg-blue-50 flex items-center justify-center"
                                                        title="Adjust Stock / Record Wastage"
                                                    >
                                                        <Sliders size={18} />
                                                    </button>
                                                )}
                                                <button
                                                    onClick={() => openEdit(product)}
                                                    className="p-2.5 text-blue-600 bg-white border border-gray-200 rounded-xl shadow-sm hover:bg-blue-50"
                                                >
                                                    <Edit size={18} />
                                                </button>
                                                <button
                                                    onClick={() => handleDelete(product.id)}
                                                    className="p-2.5 text-red-600 bg-white border border-gray-200 rounded-xl shadow-sm hover:bg-red-50"
                                                >
                                                    <Trash2 size={18} />
                                                </button>
                                            </div>
                                        </div>
                                        <div className="pt-3 border-t border-gray-200 flex items-center justify-between">
                                            {!!product.trackStock ? (
                                                <div className={`flex items-center gap-2 px-3 py-1 rounded-full text-xs font-bold ${product.stock > 5 ? 'bg-green-100 text-green-700 border border-green-200' : 'bg-red-100 text-red-700 border border-red-200'}`}>
                                                    <Package size={14} />
                                                    <span>{product.stock} {t(product.unit || 'units')} {t('inStock')}</span>
                                                </div>
                                            ) : (
                                                <span className="px-3 py-1 rounded-full text-xs font-bold bg-blue-100 text-blue-700 border border-blue-200 flex items-center gap-1.5">
                                                    {t('serviceUnlimited')}
                                                </span>
                                            )}
                                            {product.category && (
                                                <span className="px-2 py-0.5 bg-gray-100 border border-gray-200 rounded text-[10px] text-gray-500 font-bold tracking-wider uppercase">
                                                    {product.category}
                                                </span>
                                            )}
                                        </div>
                                    </div>
                                ))
                            )
                        )}
                    </div>
                </div>

                {/* Modal */}
                {showModal && createPortal(
                    <div className={`fixed inset-0 bg-black/60 backdrop-blur-sm flex items-end sm:items-center justify-center z-[1000] p-4 top-safe-top bottom-safe-bottom ${isScanMode ? 'scanner-hide-force' : ''}`}>
                        <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md max-h-[90vh] flex flex-col animate-in fade-in slide-in-from-bottom-4 sm:slide-in-from-bottom-0 sm:zoom-in duration-300 overflow-hidden">
                            <div className="flex justify-between items-center p-6 pb-2 shrink-0">
                                <h3 className="text-xl font-extrabold text-gray-900 tracking-tight">
                                    {editingId 
                                        ? (formData.isRawMaterial ? (t('editRawMaterial') || 'Edit Raw Material') : t('editProduct')) 
                                        : (activeTab === 'raw' ? (t('addNewRawMaterial') || 'Add New Raw Material') : t('addNewProduct'))
                                    }
                                </h3>
                                <button
                                    onClick={() => setShowModal(false)}
                                    className="text-gray-400 hover:text-gray-600"
                                >
                                    <X size={24} />
                                </button>
                            </div>

                            <form onSubmit={handleSubmit} className="flex flex-col flex-1 overflow-hidden min-h-0">
                                <div className="flex-1 overflow-y-auto px-6 py-4 space-y-5 custom-scrollbar">
                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">{t('productName')}</label>
                                        <input
                                            type="text"
                                            required
                                            value={formData.name}
                                            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                            placeholder="e.g. Wireless Mouse"
                                        />
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Barcode / SKU (Optional)</label>
                                        <div className="flex gap-2">
                                            <input
                                                type="text"
                                                value={formData.barcode}
                                                onChange={(e) => setFormData({ ...formData, barcode: e.target.value })}
                                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                                placeholder="Scan or enter barcode"
                                            />
                                            {window.Capacitor && window.innerWidth < 1024 && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setScannerTarget('form');
                                                        setIsScanMode(true);
                                                    }}
                                                    className="px-3 bg-blue-50 hover:bg-blue-100 text-blue-600 rounded-lg border border-blue-100 transition-colors flex items-center justify-center shrink-0"
                                                    title="Scan Barcode"
                                                >
                                                    <Camera size={20} />
                                                </button>
                                            )}
                                            <button
                                                type="button"
                                                onClick={generateBarcode}
                                                className="px-3 bg-gray-50 hover:bg-gray-100 text-gray-600 rounded-lg border border-gray-200 transition-colors flex items-center justify-center shrink-0"
                                                title="Generate Unique ID"
                                            >
                                                <Plus size={20} />
                                            </button>
                                        </div>
                                    </div>

                                    {/* QR/Barcode Preview */}
                                    <div className="flex items-center gap-3 p-3 bg-blue-50/50 rounded-lg border border-blue-100 mb-4">
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, isRawMaterial: !formData.isRawMaterial, isResell: formData.isRawMaterial ? false : formData.isResell })}
                                            className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${formData.isRawMaterial ? 'bg-purple-600' : 'bg-gray-300'}`}
                                        >
                                            <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${formData.isRawMaterial ? 'translate-x-5' : ''}`}></div>
                                        </button>
                                        <div className="flex flex-col">
                                            <span className="text-sm font-semibold text-gray-800">Is this a Raw Material?</span>
                                            <span className="text-xs text-gray-500">
                                                {formData.isRawMaterial ? "Used for manufacturing, hidden from POS." : "Finished good, visible in POS."}
                                            </span>
                                        </div>
                                    </div>

                                    {!formData.isRawMaterial && (
                                        <div className="flex items-center gap-3 p-3 bg-cyan-50/50 rounded-lg border border-cyan-100 mb-4 animate-in fade-in slide-in-from-top-2 duration-200">
                                            <button
                                                type="button"
                                                onClick={() => setFormData({ ...formData, isResell: !formData.isResell })}
                                                className={`relative w-11 h-6 rounded-full transition-colors shrink-0 ${formData.isResell ? 'bg-cyan-600' : 'bg-gray-300'}`}
                                            >
                                                <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${formData.isResell ? 'translate-x-5' : ''}`}></div>
                                            </button>
                                            <div className="flex flex-col">
                                                <span className="text-sm font-semibold text-gray-800">Is this a Resell Item?</span>
                                                <span className="text-xs text-gray-500">
                                                    {formData.isResell ? "Purchased directly from supplier (Resold as-is)." : "Manufactured in-house from Raw Materials."}
                                                </span>
                                            </div>
                                        </div>
                                    )}

                                    {formData.barcode && (
                                        <div className="bg-gray-50 p-4 rounded-xl border border-gray-200 space-y-4">
                                            <div className="flex justify-between items-center">
                                                <div className="flex bg-white p-1 rounded-lg border border-gray-100 shadow-sm">
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewType('barcode')}
                                                        className={`px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all ${previewType === 'barcode' ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500'}`}
                                                    >
                                                        Barcode
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setPreviewType('qr')}
                                                        className={`px-3 py-1 rounded-md text-[10px] font-bold uppercase tracking-wider transition-all ${previewType === 'qr' ? 'bg-blue-600 text-white shadow-sm' : 'text-gray-500'}`}
                                                    >
                                                        QR Code
                                                    </button>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={saveCodeToGallery}
                                                    className="text-blue-600 text-xs font-bold hover:underline flex items-center gap-1"
                                                >
                                                    <Save size={14} />
                                                    {t('saveToGallery') === 'saveToGallery' ? 'Save to Gallery' : (t('saveToGallery') || 'Save to Gallery')}
                                                </button>
                                            </div>

                                            <div className="flex justify-center bg-gray-200/50 p-6 rounded-lg border border-gray-100">
                                                <div className="bg-white p-4 rounded border border-gray-200 shadow-sm flex flex-col items-center">
                                                    <span className="font-bold text-gray-800 text-sm mb-2 text-center max-w-[200px] truncate">
                                                        {formData.name || 'Product Name'}
                                                    </span>
                                                    
                                                    {previewType === 'barcode' ? (
                                                        <svg ref={barcodeRef} className="max-w-full h-auto"></svg>
                                                    ) : (
                                                        <QRCodeSVG
                                                            ref={qrRef}
                                                            value={formData.barcode}
                                                            size={120}
                                                            level="H"
                                                            includeMargin={true}
                                                        />
                                                    )}

                                                    <span className="font-bold text-gray-900 text-sm mt-1">
                                                        Rs. {parseFloat(formData.price || 0).toFixed(2)}
                                                    </span>
                                                </div>
                                            </div>
                                        </div>
                                    )}

                                    <div className="grid grid-cols-2 gap-4">
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('cost')} (LKR)</label>
                                            <input
                                                type="text"
                                                value={formatInputCurrency(formData.cost)}
                                                onChange={(e) => setFormData({ ...formData, cost: unformatCurrency(e.target.value) })}
                                                className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none transition-all"
                                                placeholder="0.00"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('price')} (LKR)</label>
                                            <input
                                                type="text"
                                                value={formatInputCurrency(formData.price)}
                                                onChange={(e) => setFormData({ ...formData, price: unformatCurrency(e.target.value) })}
                                                className={`w-full px-4 py-2 border rounded-lg focus:ring-2 outline-none transition-all ${(!formData.isRawMaterial && (parseFloat(formData.price) || 0) < (parseFloat(formData.cost) || 0))
                                                    ? 'border-red-300 focus:ring-red-500 focus:border-red-500'
                                                    : 'border-gray-300 focus:ring-blue-500 focus:border-blue-500'
                                                    }`}
                                                placeholder="0.00"
                                            />
                                        </div>
                                    </div>

                                    {/* Margin Warning Hint */}
                                    {(!formData.isRawMaterial && (parseFloat(formData.price) || 0) < (parseFloat(formData.cost) || 0) && (formData.price !== '' && formData.cost !== '')) && (
                                        <div className="p-3 bg-red-50 border border-red-100 rounded-xl flex items-center gap-2 animate-in fade-in slide-in-from-top-1 duration-200">
                                            <AlertTriangle size={18} className="text-red-500 shrink-0" />
                                            <span className="text-red-700 text-xs font-medium leading-relaxed">
                                                {t('priceHint') || 'Set a price higher than the cost to ensure profit.'}
                                            </span>
                                        </div>
                                    )}

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">Stock Unit</label>
                                        <select
                                            value={formData.unit}
                                            onChange={(e) => setFormData({ ...formData, unit: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                        >
                                            <option value="units">{t('units')}</option>
                                            <option value="kg">{t('kg')}</option>
                                            <option value="l">{t('l')}</option>
                                        </select>
                                    </div>

                                    <div>
                                        <label className="block text-sm font-medium text-gray-700 mb-1">{t('category') || 'Category'}</label>
                                        <input
                                            list="categories-list"
                                            value={formData.category}
                                            onChange={(e) => setFormData({ ...formData, category: e.target.value })}
                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                            placeholder="Select category or type new..."
                                        />
                                        <datalist id="categories-list">
                                            {formData.isRawMaterial ? (
                                                <>
                                                    <option value="Flour" />
                                                    <option value="Sweeteners" />
                                                    <option value="Fats" />
                                                    <option value="Dairy" />
                                                    <option value="Leavening" />
                                                    <option value="Flavors" />
                                                    <option value="Packaging" />
                                                    <option value="Toppings" />
                                                    <option value="Other" />
                                                </>
                                            ) : (
                                                <>
                                                    <option value="Bread" />
                                                    <option value="Cakes" />
                                                    <option value="Buns" />
                                                    <option value="Savory" />
                                                    <option value="Sweets" />
                                                    <option value="Beverages" />
                                                    <option value="Other" />
                                                </>
                                            )}
                                            {Array.from(new Set(products.filter(p => p.isRawMaterial === formData.isRawMaterial).map(p => p.category).filter(Boolean))).map(cat => (
                                                <option key={cat} value={cat} />
                                            ))}
                                        </datalist>
                                    </div>

                                    {/* Track Stock Toggle */}
                                    <div className="flex items-center gap-3 p-3 bg-gray-50 rounded-lg border border-gray-200">
                                        <button
                                            type="button"
                                            onClick={() => setFormData({ ...formData, trackStock: !formData.trackStock })}
                                            className={`relative w-11 h-6 rounded-full transition-colors ${formData.trackStock ? 'bg-blue-600' : 'bg-gray-300'}`}
                                        >
                                            <div className={`absolute top-1 left-1 w-4 h-4 bg-white rounded-full transition-transform ${formData.trackStock ? 'translate-x-5' : ''}`}></div>
                                        </button>
                                        <div className="flex flex-col">
                                            <span className="text-sm font-semibold text-gray-800">Track Stock / Inventory?</span>
                                            <span className="text-xs text-gray-500">
                                                {formData.trackStock ? 'Stock quantity will decrease with sales.' : `${t('unlimitedService')} (${t('madeToOrder')})`}
                                            </span>
                                        </div>
                                    </div>

                                    {/* Conditional Stock Input */}
                                    {formData.trackStock && (
                                        <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                                            <label className="block text-sm font-medium text-gray-700 mb-1">{t('stock')}</label>
                                            {editingId ? (
                                                <div className="px-4 py-2.5 bg-gray-100 rounded-lg border border-gray-200 text-gray-700 font-semibold text-sm">
                                                    {['kg', 'l'].includes(formData.unit) ? (
                                                        `${formData.stock_major || '0'} ${formData.unit === 'kg' ? 'Kg' : 'L'} ${formData.stock_minor || '0'} ${formData.unit === 'kg' ? 'g' : 'mL'}`
                                                    ) : (
                                                        `${formData.stock || '0'} ${t(formData.unit || 'units')}`
                                                    )}
                                                    <span className="text-xs text-gray-500 font-normal ml-2 block sm:inline mt-1 sm:mt-0">({t('useStockAdjustment') || 'Use Stock Adjustment to change stock'})</span>
                                                </div>
                                            ) : ['kg', 'l'].includes(formData.unit) ? (
                                                <div className="grid grid-cols-2 gap-2">
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            value={formData.stock_major}
                                                            onChange={(e) => setFormData({ ...formData, stock_major: e.target.value })}
                                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                                            placeholder="0"
                                                        />
                                                        <span className="text-gray-500 font-bold">{formData.unit === 'kg' ? 'Kg' : 'L'}</span>
                                                    </div>
                                                    <div className="flex items-center gap-2">
                                                        <input
                                                            type="number"
                                                            min="0"
                                                            max="999"
                                                            value={formData.stock_minor}
                                                            onChange={(e) => setFormData({ ...formData, stock_minor: e.target.value })}
                                                            className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                                            placeholder="0"
                                                        />
                                                        <span className="text-gray-500 font-bold">{formData.unit === 'kg' ? 'g' : 'mL'}</span>
                                                    </div>
                                                </div>
                                            ) : (
                                                <input
                                                    type="number"
                                                    step={formData.unit === 'units' ? '1' : '0.001'}
                                                    min="0"
                                                    value={formData.stock}
                                                    onChange={(e) => setFormData({ ...formData, stock: e.target.value })}
                                                    className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                                    placeholder="0"
                                                />
                                            )}
                                        </div>
                                    )}
                                </div>
                                <div className="bg-white p-6 pt-2 border-t border-gray-100 flex justify-end gap-3 shrink-0">
                                    <button
                                        type="button"
                                        onClick={() => setShowModal(false)}
                                        className="px-5 py-2.5 text-gray-600 font-bold hover:bg-gray-100 rounded-xl transition-colors"
                                    >
                                        {t('cancel')}
                                    </button>
                                    <button
                                        type="submit"
                                        className="btn-premium px-8 py-3 text-white rounded-xl flex items-center gap-2 font-bold shadow-[0_8px_16px_-4px_rgba(59,130,246,0.4)]"
                                    >
                                        <Save size={20} />
                                        {t('saveProduct')}
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>,
                    document.body
                )}

                {/* Stock Adjustment Modal */}
                {showAdjustmentModal && selectedProductForAdj && createPortal(
                    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm z-[1000] flex items-center justify-center p-4">
                        <div className="bg-white rounded-3xl w-full max-w-lg shadow-2xl flex flex-col overflow-hidden max-h-[90vh]">
                            {/* Modal Header */}
                            <div className="bg-gradient-to-r from-blue-600 to-cyan-500 p-6 text-white flex justify-between items-center shrink-0">
                                <div>
                                    <h3 className="font-black text-xl flex items-center gap-2">
                                        <Sliders size={22} /> Adjust Stock / Record Wastage
                                    </h3>
                                    <p className="text-blue-100 text-xs mt-1 font-semibold">Update inventory count & log reason</p>
                                </div>
                                <button 
                                    onClick={() => { setShowAdjustmentModal(false); setSelectedProductForAdj(null); }} 
                                    className="p-1 bg-white/20 hover:bg-white/30 rounded-lg text-white transition-colors"
                                >
                                    <X size={20}/>
                                </button>
                            </div>

                            {/* Modal Body */}
                            <div className="p-6 space-y-5 overflow-y-auto flex-1">
                                <div className="bg-gray-50 p-4 rounded-2xl border border-gray-200">
                                    <label className="block text-[10px] font-black text-gray-400 uppercase tracking-widest">Product / Material</label>
                                    <p className="font-extrabold text-gray-800 text-base mt-0.5">{selectedProductForAdj.name}</p>
                                    <div className="flex gap-4 mt-2">
                                        <div>
                                            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Current Stock</span>
                                            <span className="px-2 py-0.5 bg-blue-100 text-blue-700 rounded-lg text-xs font-bold mt-1 inline-block">
                                                {selectedProductForAdj.stock} {selectedProductForAdj.unit || 'units'}
                                            </span>
                                        </div>
                                        <div>
                                            <span className="text-[10px] font-black text-gray-400 uppercase tracking-widest block">Item Cost</span>
                                            <span className="text-gray-700 text-xs font-bold mt-1 inline-block">
                                                Rs. {parseFloat(selectedProductForAdj.cost || 0).toFixed(2)}
                                            </span>
                                        </div>
                                    </div>
                                </div>

                                {/* Segmented Control for Action */}
                                <div>
                                    <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-2">Adjustment Action</label>
                                    <div className="grid grid-cols-2 gap-2 p-1 bg-gray-100 rounded-xl">
                                        <button
                                            type="button"
                                            onClick={() => setAdjForm({ ...adjForm, action: 'remove' })}
                                            className={`py-3 text-xs font-black rounded-lg transition-all flex items-center justify-center gap-1.5 ${adjForm.action === 'remove' ? 'bg-red-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}
                                        >
                                            <Trash2 size={16} /> Remove / Wastage (-)
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setAdjForm({ ...adjForm, action: 'add' })}
                                            className={`py-3 text-xs font-black rounded-lg transition-all flex items-center justify-center gap-1.5 ${adjForm.action === 'add' ? 'bg-green-600 text-white shadow-md' : 'text-gray-600 hover:bg-gray-200'}`}
                                        >
                                            <Plus size={16} /> Add / Restock (+)
                                        </button>
                                    </div>
                                </div>

                                {/* Quantity to adjust */}
                                <div>
                                    <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1">Quantity</label>
                                    <div className="relative">
                                        <input
                                            type="number"
                                            required
                                            min="0.001"
                                            step={selectedProductForAdj.unit === 'units' ? '1' : '0.001'}
                                            value={adjForm.qty}
                                            onChange={(e) => setAdjForm({ ...adjForm, qty: e.target.value })}
                                            placeholder="Enter quantity"
                                            className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-bold no-spinner"
                                        />
                                        <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400 uppercase">
                                            {selectedProductForAdj.unit || 'units'}
                                        </span>
                                    </div>
                                </div>

                                {/* Cost Price at Restock (Conditionally shown for Add action) */}
                                {adjForm.action === 'add' && (
                                    <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                                        <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1">
                                            Cost Price at Restock (LKR)
                                        </label>
                                        <div className="relative">
                                            <input
                                                type="number"
                                                required
                                                min="0"
                                                step="0.01"
                                                value={adjForm.cost}
                                                onChange={(e) => setAdjForm({ ...adjForm, cost: e.target.value })}
                                                placeholder="Enter cost price for this batch"
                                                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-bold no-spinner"
                                            />
                                            <span className="absolute right-3 top-1/2 -translate-y-1/2 text-sm font-bold text-gray-400 uppercase">
                                                LKR
                                            </span>
                                        </div>
                                    </div>
                                )}

                                {/* Supplier & GRN/Invoice selectors (Conditionally shown for Add action) */}
                                {adjForm.action === 'add' && (
                                    <div className="animate-in fade-in slide-in-from-top-2 duration-200 space-y-4">
                                        <div>
                                            <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1">
                                                {t('supplier') || 'Supplier'}
                                            </label>
                                            <select
                                                value={adjForm.supplierId}
                                                onChange={(e) => {
                                                    const selectedSup = suppliers.find(s => s.id === e.target.value);
                                                    setAdjForm({
                                                        ...adjForm,
                                                        supplierId: e.target.value,
                                                        supplierName: selectedSup ? selectedSup.name : ''
                                                    });
                                                }}
                                                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white text-sm font-bold text-gray-700"
                                            >
                                                <option value="">{t('selectSupplierOptional') || '-- Select Supplier (Optional) --'}</option>
                                                {suppliers.map(s => (
                                                    <option key={s.id} value={s.id}>{s.name}</option>
                                                ))}
                                            </select>
                                        </div>

                                        <div>
                                            <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1">
                                                {t('invoiceNumber') || 'GRN / Invoice Number'}
                                            </label>
                                            <input
                                                type="text"
                                                value={adjForm.invoiceNumber}
                                                onChange={(e) => setAdjForm({ ...adjForm, invoiceNumber: e.target.value })}
                                                placeholder={t('grnInvoicePlaceholder') || 'Enter invoice or GRN number (optional)'}
                                                className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none font-bold text-sm"
                                            />
                                        </div>
                                    </div>
                                )}

                                {/* Reason / Note */}
                                <div>
                                    <label className="block text-xs font-black text-gray-500 uppercase tracking-widest mb-1">Reason / Notes</label>
                                    <select
                                        value={adjForm.reason}
                                        onChange={(e) => setAdjForm({ ...adjForm, reason: e.target.value })}
                                        className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none bg-white text-sm font-bold text-gray-700"
                                    >
                                        <option value="">-- Select Reason --</option>
                                        {adjForm.action === 'remove' ? (
                                            <>
                                                <option value="Expired / Unsold">Expired / Unsold (කල් ඉකුත් වූ/ඉතිරි වූ)</option>
                                                <option value="Damaged / Spillage">Damaged / Spillage (හානි වූ/හැළුණු)</option>
                                                {!selectedProductForAdj.isRawMaterial && (
                                                    <option value="Donation">Donation (පරිත්‍යාගයන්)</option>
                                                )}
                                                <option value="Physical Audit Reduction">Physical Audit Correction (ගණන් කිරීමේ නිවැරදි කිරීම්)</option>
                                                <option value="Other">Other / වෙනත්</option>
                                            </>
                                        ) : (
                                            <>
                                                <option value="Manual Restock">Manual Restock (නැවත තොග පිරවීම්)</option>
                                                <option value="Physical Audit Correction">Physical Audit Correction (ගණන් කිරීමේ නිවැරදි කිරීම්)</option>
                                                <option value="Returned Goods">Returned Goods (පාරිභෝගිකයින් ආපසු එවන ලද)</option>
                                                <option value="Other">Other / වෙනත්</option>
                                            </>
                                        )}
                                    </select>
                                </div>
                            </div>

                            {/* Modal Footer */}
                            <div className="bg-gray-50 p-6 border-t border-gray-100 flex justify-end gap-3 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => { setShowAdjustmentModal(false); setSelectedProductForAdj(null); }}
                                    className="px-5 py-2.5 text-gray-600 font-bold hover:bg-gray-200 rounded-xl transition-colors text-sm"
                                >
                                    {t('cancel')}
                                </button>
                                <button
                                    type="button"
                                    onClick={submitAdjustment}
                                    className="btn-premium px-8 py-3 text-white rounded-xl flex items-center gap-2 font-bold shadow-lg shadow-blue-500/20 text-sm active:scale-95 transition-all"
                                >
                                    <Save size={18} /> Apply Adjustment
                                </button>
                            </div>
                        </div>
                    </div>,
                    document.body
                )}

                {/* Scanner Overlay UI */}
                {isScanMode && (
                    <div className="fixed inset-0 z-[2000] flex flex-col pointer-events-none">
                        <div className="flex-1 relative flex flex-col items-center justify-center pointer-events-none">
                            <div className="absolute inset-0 shadow-[0_0_0_9999px_rgba(0,0,0,0.6)] z-[-1] pointer-events-none"></div>

                            <div className="w-64 h-64 border-2 border-blue-500 rounded-2xl relative pointer-events-none mb-8">
                                <div className="absolute -top-1 -left-1 w-8 h-8 border-t-4 border-l-4 border-white rounded-tl-xl pointer-events-none"></div>
                                <div className="absolute -top-1 -right-1 w-8 h-8 border-t-4 border-r-4 border-white rounded-tr-xl pointer-events-none"></div>
                                <div className="absolute -bottom-1 -left-1 w-8 h-8 border-b-4 border-l-4 border-white rounded-bl-xl pointer-events-none"></div>
                                <div className="absolute -bottom-1 -right-1 w-8 h-8 border-b-4 border-r-4 border-white rounded-br-xl pointer-events-none"></div>

                                <div className="absolute left-0 right-0 h-0.5 bg-blue-500 shadow-[0_0_8px_2px_rgba(59,130,246,0.5)] animate-[scan_2s_ease-in-out_infinite] pointer-events-none"></div>
                            </div>

                            <div className="bg-white/95 backdrop-blur-md px-8 py-4 rounded-3xl text-gray-900 font-extrabold shadow-2xl pointer-events-auto border border-white/20 flex flex-col items-center gap-2">
                                <span className="text-sm opacity-60 uppercase tracking-widest">{scannerTarget === 'search' ? 'Searching Product' : 'Scanning Barcode'}</span>
                                <span className="text-xl">Point camera at a barcode</span>
                            </div>

                            <button
                                onClick={() => setIsScanMode(false)}
                                className="mt-12 bg-red-600 hover:bg-red-700 text-white px-8 py-4 rounded-2xl pointer-events-auto active:scale-95 transition-all shadow-[0_8px_20px_-4px_rgba(220,38,38,0.4)] font-black flex items-center gap-3"
                            >
                                <X size={24} />
                                {t('closeScanner') || 'Close Scanner'}
                            </button>
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Products;
