import * as XLSX from 'xlsx';
import { saveAndShareFile } from './nativeService';
import * as db from './db';

/**
 * Service to handle bulk data imports from Excel/CSV
 */

/**
 * Generate and download a template for Sales Import
 */
export const downloadSalesTemplate = async () => {
    const headers = [
        ['Date (YYYY-MM-DD)', 'Item Name', 'Quantity', 'Unit Price', 'Unit Cost', 'Item Discount (Optional)', 'Payment Method (cash/card/bank)', 'Customer Name (Optional)', 'Note (Optional)']
    ];
    const sampleData = [
        ['2024-01-15', 'Sample Product A', '2', '1500', '1000', '0', 'cash', 'John Doe', 'Initial migration'],
        ['2024-01-15', 'Sample Product B', '1', '3000', '2200', '100', 'card', 'Jane Smith', 'Bulk order']
    ];
    
    const ws = XLSX.utils.aoa_to_sheet([...headers, ...sampleData]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Sales Import Template");
    
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    
    await saveAndShareFile(blob, 'Sales_Import_Template.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
};

/**
 * Generate and download a template for Expenses Import
 */
export const downloadExpensesTemplate = async () => {
    const headers = [
        ['Date (YYYY-MM-DD)', 'Description', 'Amount', 'Category (Rent/Utilities/Salaries/Marketing/Other)', 'Vendor (Optional)', 'Status (paid/unpaid)', 'Method (cash/card/bank)']
    ];
    const sampleData = [
        ['2024-01-01', 'January Shop Rent', '45000', 'Rent', 'City Mall', 'paid', 'bank'],
        ['2024-01-10', 'Electricity Bill', '12500', 'Utilities', 'CEB', 'unpaid', 'cash']
    ];
    
    const ws = XLSX.utils.aoa_to_sheet([...headers, ...sampleData]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Expenses Import Template");
    
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    
    await saveAndShareFile(blob, 'Expenses_Import_Template.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
};

/**
 * Parse and import sales from a file
 * @param {File} file - The uploaded file
 */
export const importSales = async (file) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                // raw: false ensures Excel dates are formatted as strings if possible
                const jsonData = XLSX.utils.sheet_to_json(worksheet, { raw: false });

                if (jsonData.length === 0) {
                    return resolve({ success: false, message: "File is empty or invalid." });
                }

                const parseExcelDate = (val) => {
                    if (!val) return new Date().toISOString();
                    
                    // 1. Try standard JS parsing
                    let d = new Date(val);
                    if (!isNaN(d.getTime())) return d.toISOString();
                    
                    // 2. Handle MM/DD/YYYY or DD/MM/YYYY or YYYY/MM/DD
                    if (typeof val === 'string' && val.includes('/')) {
                        const parts = val.split('/');
                        if (parts.length === 3) {
                            // Try YYYY/MM/DD
                            if (parts[0].length === 4) d = new Date(parts[0], parts[1]-1, parts[2]);
                            // Try MM/DD/YYYY or DD/MM/YYYY - JS usually prefers MM/DD/YYYY
                            // but we can try to be smart. If parts[0] > 12, it's definitely DD/MM/YYYY
                            else if (parseInt(parts[0]) > 12) d = new Date(parts[2], parts[1]-1, parts[0]);
                            else d = new Date(parts[2], parts[0]-1, parts[1]);
                        }
                    }
                    
                    if (d && !isNaN(d.getTime())) return d.toISOString();
                    
                    // Fallback to today but log warning if possible
                    console.warn("Could not parse date:", val);
                    return new Date().toISOString();
                };

                const salesToImport = jsonData.map(row => {
                    const qty = parseFloat(row['Quantity']) || 0;
                    const price = parseFloat(row['Unit Price']) || 0;
                    const cost = parseFloat(row['Unit Cost']) || 0;
                    const discount = parseFloat(row['Item Discount (Optional)']) || 0;
                    const total = (qty * price) - discount;

                    const timestamp = parseExcelDate(row['Date (YYYY-MM-DD)']);

                    return {
                        items: [{
                            name: row['Item Name'] || 'Imported Item',
                            quantity: qty,
                            price: price,
                            cost: cost,
                            discount: discount / qty, // unit discount
                            total: total
                        }],
                        subtotal: qty * price,
                        total: total,
                        discount: discount,
                        paymentMethod: (row['Payment Method (cash/card/bank)'] || 'cash').toLowerCase(),
                        customer: row['Customer Name (Optional)'] ? { name: row['Customer Name (Optional)'] } : null,
                        note: row['Note (Optional)'] || 'Bulk Imported',
                        timestamp: timestamp,
                        status: 'completed'
                    };
                });

                const result = await db.bulkAddSales(salesToImport);
                // Trigger UI refresh
                window.dispatchEvent(new CustomEvent('db-change', { detail: { type: 'import' } }));
                resolve({ success: true, count: result.length });
            } catch (err) {
                console.error("Import Sales Error:", err);
                reject(err);
            }
        };
        reader.onerror = (err) => reject(err);
        reader.readAsArrayBuffer(file);
    });
};

/**
 * Parse and import expenses from a file
 */
export const importExpenses = async (file) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                // raw: false ensures Excel dates are formatted as strings if possible
                const jsonData = XLSX.utils.sheet_to_json(worksheet, { raw: false });

                if (jsonData.length === 0) {
                    return resolve({ success: false, message: "File is empty or invalid." });
                }

                const parseExcelDate = (val) => {
                    if (!val) return new Date().toISOString();
                    let d = new Date(val);
                    if (!isNaN(d.getTime())) return d.toISOString();
                    if (typeof val === 'string' && val.includes('/')) {
                        const parts = val.split('/');
                        if (parts.length === 3) {
                            if (parts[0].length === 4) d = new Date(parts[0], parts[1]-1, parts[2]);
                            else if (parseInt(parts[0]) > 12) d = new Date(parts[2], parts[1]-1, parts[0]);
                            else d = new Date(parts[2], parts[0]-1, parts[1]);
                        }
                    }
                    if (d && !isNaN(d.getTime())) return d.toISOString();
                    return new Date().toISOString();
                };

                const expensesToImport = jsonData.map(row => {
                    const timestamp = parseExcelDate(row['Date (YYYY-MM-DD)']);

                    return {
                        description: row['Description'] || 'Imported Expense',
                        amount: parseFloat(row['Amount']) || 0,
                        category: row['Category (Rent/Utilities/Salaries/Marketing/Other)'] || 'Other',
                        vendor: row['Vendor (Optional)'] || '',
                        paymentStatus: (row['Status (paid/unpaid)'] || 'paid').toLowerCase(),
                        paymentMethod: (row['Method (cash/card/bank)'] || 'cash').toLowerCase(),
                        expenseDate: timestamp.split('T')[0],
                        timestamp: timestamp
                    };
                });

                const result = await db.bulkAddExpenses(expensesToImport);
                // Trigger UI refresh
                window.dispatchEvent(new CustomEvent('db-change', { detail: { type: 'import' } }));
                resolve({ success: true, count: result.length });
            } catch (err) {
                console.error("Import Expenses Error:", err);
                reject(err);
            }
        };
        reader.onerror = (err) => reject(err);
        reader.readAsArrayBuffer(file);
    });
};

/**
 * Generate and download a template for Products Import
 */
export const downloadProductsTemplate = async () => {
    const headers = [
        ['Product Name', 'Category', 'Unit Price (LKR)', 'Cost Price (LKR)', 'Stock Quantity', 'Unit (pcs/kg/l)', 'Barcode (Optional)', 'Is Raw Material? (yes/no)', 'Track Stock? (yes/no)']
    ];
    const sampleData = [
        ['Sample Bread Product', 'Bread', '190', '120', '50', 'pcs', 'FG001', 'no', 'yes'],
        ['Sample Flour Raw Material', 'Flour', '0', '180', '250', 'kg', 'RM001', 'yes', 'yes']
    ];
    
    const ws = XLSX.utils.aoa_to_sheet([...headers, ...sampleData]);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, "Products Import Template");
    
    const buf = XLSX.write(wb, { bookType: 'xlsx', type: 'array' });
    const blob = new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' });
    
    await saveAndShareFile(blob, 'Products_Import_Template.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet');
};

/**
 * Parse and import products from a file
 */
export const importProducts = async (file) => {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = async (e) => {
            try {
                const data = new Uint8Array(e.target.result);
                const workbook = XLSX.read(data, { type: 'array' });
                const sheetName = workbook.SheetNames[0];
                const worksheet = workbook.Sheets[sheetName];
                const jsonData = XLSX.utils.sheet_to_json(worksheet, { raw: false });

                if (jsonData.length === 0) {
                    return resolve({ success: false, message: "File is empty or invalid." });
                }

                const productsToImport = jsonData.map(row => {
                    const isRaw = (row['Is Raw Material? (yes/no)'] || 'no').toLowerCase().trim() === 'yes';
                    const trackStock = (row['Track Stock? (yes/no)'] || 'yes').toLowerCase().trim() === 'yes' ? 1 : 0;

                    return {
                        name: row['Product Name'] || 'Imported Product',
                        category: row['Category'] || 'Other',
                        price: parseFloat(row['Unit Price (LKR)']) || 0,
                        cost: parseFloat(row['Cost Price (LKR)']) || 0,
                        stock: parseFloat(row['Stock Quantity']) || 0,
                        unit: row['Unit (pcs/kg/l)'] || 'pcs',
                        barcode: row['Barcode (Optional)'] ? row['Barcode (Optional)'].toString() : '',
                        isRawMaterial: isRaw,
                        trackStock: trackStock
                    };
                });

                const result = await db.bulkAddProducts(productsToImport);
                // Trigger UI refresh
                window.dispatchEvent(new CustomEvent('db-change', { detail: { type: 'import' } }));
                resolve({ success: true, count: result.length });
            } catch (err) {
                console.error("Import Products Error:", err);
                reject(err);
            }
        };
        reader.onerror = (err) => reject(err);
        reader.readAsArrayBuffer(file);
    });
};
