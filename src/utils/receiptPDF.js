import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { registerFonts } from './fonts';

export const generateReceiptPDF = (sale, businessProfile, t, tEn) => {
    try {
        // Using A4 size but formatting like a centralized receipt
        const doc = new jsPDF();
        registerFonts(doc);
        doc.setFont("Iskoola Pota", "normal"); // Default font to support Sinhala/Tamil Unicode

        const pageWidth = doc.internal.pageSize.getWidth();
        const centerX = pageWidth / 2;

        const safeT = (key, fallback) => {
            const val = (typeof tEn === 'function' ? tEn(key) : (typeof t === 'function' ? t(key) : null)) || fallback;
            // Use translation directly if possible. registerFonts allows for Unicode support.
            return val;
        };

        // Business Info
        const businessName = businessProfile?.name || 'SmartBIZ 360';
        const address = businessProfile?.address || 'Sri Lanka';
        const phone1 = businessProfile?.phone1 || '+94 xxx xxx xxx';
        const phone2 = businessProfile?.phone2;
        const email = businessProfile?.email;
        const br = businessProfile?.br;

        let yPos = 20;

        // Header
        doc.setFont("Iskoola Pota", "bold");
        doc.setFontSize(22);
        doc.text(businessName.toUpperCase(), centerX, yPos, { align: "center" });
        yPos += 7;

        doc.setFont("Iskoola Pota", "normal");
        doc.setFontSize(10);
        doc.text(address, centerX, yPos, { align: "center" });
        yPos += 5;

        const phoneText = `Tel: ${phone1}${phone2 ? ` / ${phone2}` : ''}`;
        doc.text(phoneText, centerX, yPos, { align: "center" });
        yPos += 5;

        if (email) {
            doc.text(email, centerX, yPos, { align: "center" });
            yPos += 5;
        }

        if (br) {
            doc.text(`${safeT('businessRegistration', 'BR')}: ${br}`, centerX, yPos, { align: "center" });
            yPos += 5;
        }

        yPos += 5;

        // Order Meta
        doc.setFontSize(10);
        doc.text(`${safeT('orderId', 'Order ID')}: #${new Date(sale.timestamp).getTime().toString().slice(-6)}`, 14, yPos);
        doc.text(`${safeT('date', 'Date')}: ${new Date(sale.timestamp).toLocaleDateString()}  ${safeT('time', 'Time')}: ${new Date(sale.timestamp).toLocaleTimeString()}`, pageWidth - 14, yPos, { align: "right" });
        yPos += 5;

        if (sale.cashier) {
            doc.text(`Cashier: ${sale.cashier}`, 14, yPos);
            yPos += 5;
        }

        if (sale.paymentMethod) {
            doc.setFont("Iskoola Pota", "bold");
            doc.text(`${safeT('paymentMethod', 'Payment')}: ${sale.paymentMethod.toUpperCase()}`, 14, yPos);
            doc.setFont("Iskoola Pota", "normal");
            yPos += 5;
        }

        // Customer Details Box
        if (sale.customerInfo && sale.customerInfo.name) {
            const hasExtraDetails = (sale.customerInfo.phone && sale.customerInfo.phone !== 'undefined' && sale.customerInfo.phone !== '') || 
                                    (sale.customerInfo.address && sale.customerInfo.address !== 'undefined' && sale.customerInfo.address !== '');
            yPos += 2;
            doc.setDrawColor(200);
            
            if (hasExtraDetails) {
                doc.rect(14, yPos, pageWidth - 28, 25);
                yPos += 5;
                doc.setFont("Iskoola Pota", "bold");
                doc.text(`${safeT('customerDetails', 'Customer Details')}:`, 16, yPos);
                yPos += 5;

                doc.setFont("Iskoola Pota", "normal");
                doc.text(`${safeT('name', 'Name')}: ${sale.customerInfo.name}`, 16, yPos);
                if (sale.customerInfo.phone && sale.customerInfo.phone !== 'undefined' && sale.customerInfo.phone !== '') {
                    doc.text(`${safeT('phone', 'Phone')}: ${sale.customerInfo.phone}`, pageWidth / 2, yPos);
                }
                yPos += 5;

                if (sale.customerInfo.address && sale.customerInfo.address !== 'undefined' && sale.customerInfo.address !== '') {
                    doc.text(`${safeT('address', 'Address')}: ${sale.customerInfo.address}`, 16, yPos, { maxWidth: pageWidth - 36 });
                }
                yPos += 10;
            } else {
                // Name only - simpler display for direct sales
                doc.setFont("Iskoola Pota", "bold");
                doc.text(`${safeT('customer', 'Customer')}: ${sale.customerInfo.name}`, 14, yPos);
                yPos += 5;
            }
        } else {
            yPos += 2; // minor spacing if no customer
        }

        // Item Table
        const tableColumn = [safeT('items', 'Item'), safeT('qty', 'Qty'), safeT('price', 'Price'), safeT('total', 'Total')];
        const tableRows = sale.items.map(item => {
            const itemTotal = (item.price * item.quantity) - ((item.discount || 0) * item.quantity);
            return [
                item.name,
                `${item.quantity} ${safeT(item.unit || 'units', item.unit || 'Units')}`,
                (item.price - (item.discount || 0)).toFixed(2),
                itemTotal.toFixed(2)
            ];
        });

        // Use Iskoola Pota for tables and other body text to support Unicode
        doc.setFont("Iskoola Pota", "normal");

        autoTable(doc, {
            startY: yPos + 2,
            head: [tableColumn],
            body: tableRows,
            theme: 'plain',
            styles: { fontSize: 10, cellPadding: 2, font: "Iskoola Pota" },
            headStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: 'bold', halign: 'center', font: "Iskoola Pota" },
            columnStyles: {
                0: { halign: 'left' },
                1: { halign: 'center' },
                2: { halign: 'right' },
                3: { halign: 'right' }
            },
            didDrawPage: (data) => {
                yPos = data.cursor.y;
            }
        });

        // Totals Section
        yPos = doc.lastAutoTable.finalY + 5;
        doc.line(14, yPos, pageWidth - 14, yPos); // Divider
        yPos += 7;

        const rightColX = pageWidth - 14;

        // Use same safe calculation as Receipt.jsx
        const safeTotal = parseFloat(sale.total) || 0;
        const safeDiscount = parseFloat(sale.discount) || 0;
        const safeSubtotal = parseFloat(sale.subtotal) || (safeTotal + safeDiscount);
        const safeBillDiscountPercentage = parseFloat(sale.billDiscountPercentage) || 0;
        const safeTaxAmount = parseFloat(sale.taxAmount) || 0;
        const safeTaxRate = parseFloat(sale.taxRate) || 0;
        const safeDeliveryFee = parseFloat(sale.deliveryFee) || 0;

        const itemTotalDiscount = sale.items.reduce((sum, item) =>
            sum + ((parseFloat(item.discount) || 0) * (parseFloat(item.quantity) || 1)), 0
        );
        const billDiscountAmount = Math.max(0, safeDiscount - itemTotalDiscount);

        // Net Subtotal
        doc.text(`${safeT('subtotal', 'Subtotal')}:`, 140, yPos, { align: "right" });
        doc.text(`LKR ${(safeSubtotal - itemTotalDiscount).toFixed(2)}`, rightColX, yPos, { align: "right" });
        yPos += 5;

        // Bill Discount
        if (billDiscountAmount > 0) {
            doc.setTextColor(34, 197, 94); // Green-600 approx
            const discLabel = `${safeT('billDiscount', 'Bill Discount')} (${safeBillDiscountPercentage}%):`;
            doc.text(discLabel, 140, yPos, { align: "right" });
            doc.text(`- LKR ${billDiscountAmount.toFixed(2)}`, rightColX, yPos, { align: "right" });
            doc.setTextColor(0);
            yPos += 5;
        }

        // Tax (Strictly below discount)
        if (safeTaxAmount > 0) {
            doc.setTextColor(75, 85, 99); // Gray-600 approx
            const taxLabel = `${safeT('tax', 'Tax')} (${safeTaxRate}%):`;
            doc.text(taxLabel, 140, yPos, { align: "right" });
            doc.text(`+ LKR ${safeTaxAmount.toFixed(2)}`, rightColX, yPos, { align: "right" });
            doc.setTextColor(0);
            yPos += 5;
        }

        doc.setFont("Iskoola Pota", "normal");

        // Delivery Fee
        const isDeliveryCOD = sale.customerInfo?.isDeliveryCOD; // Re-declare for scope if needed, or ensure it's available.
        if (safeDeliveryFee > 0) {
            doc.setTextColor(37, 99, 235); // Blue-600 approx
            const feeLabel = isDeliveryCOD ? safeT('deliveryCOD', 'Delivery (COD)') : safeT('deliveryFee', 'Delivery Fee');
            doc.text(`${feeLabel}:`, 140, yPos, { align: "right" });
            doc.text(`+ LKR ${safeDeliveryFee.toFixed(2)}`, rightColX, yPos, { align: "right" });
            doc.setTextColor(0);
            yPos += 5;
        }

        // Final Total
        yPos += 2;
        doc.line(130, yPos, rightColX, yPos); // Small divider
        yPos += 7;

        doc.setFont("Iskoola Pota", "bold");
        doc.setFontSize(14);
        doc.text(`${safeT('total', 'Total').toUpperCase()}:`, 140, yPos, { align: "right" });
        doc.text(`LKR ${safeTotal.toFixed(2)}`, rightColX, yPos, { align: "right" });
        yPos += 7;

        if (sale.paymentMethod === 'cash' && sale.cashReceived > 0) {
            doc.setFont("Iskoola Pota", "normal");
            doc.setFontSize(10);
            
            doc.text(`${safeT('cashReceived', 'Cash Received') || 'Cash Received'}:`, 140, yPos, { align: "right" });
            doc.text(`LKR ${parseFloat(sale.cashReceived).toFixed(2)}`, rightColX, yPos, { align: "right" });
            yPos += 5;
            
            doc.setFont("Iskoola Pota", "bold");
            doc.text(`${safeT('change', 'Change / Balance') || 'Change / Balance'}:`, 140, yPos, { align: "right" });
            doc.text(`LKR ${parseFloat(sale.changeAmount || 0).toFixed(2)}`, rightColX, yPos, { align: "right" });
            yPos += 5;
        }

        // Footer
        if (safeDeliveryFee > 0 && isDeliveryCOD) {
            yPos += 8;
            doc.setFontSize(10);
            doc.setTextColor(100, 100, 100); // Gray
            doc.text(`${safeT('deliveryCOD', 'Delivery (To Pay Courier)')}:`, 140, yPos, { align: "right" });
            doc.text(`LKR ${parseFloat(sale.deliveryFee).toFixed(2)}`, rightColX, yPos, { align: "right" });
            doc.setTextColor(0);
        }

        yPos += 15;
        doc.setFont("Iskoola Pota", "normal");
        doc.setFontSize(8);
        doc.text("Thank you for your business!", centerX, yPos, { align: "center" });
        doc.text("Powered by SmartBIZ 360", centerX, yPos + 4, { align: "center" });

        const fileName = sale.customerInfo && sale.customerInfo.name
            ? `Invoice_${sale.customerInfo.name.replace(/\s+/g, '_')}_${new Date(sale.timestamp).getTime().toString().slice(-6)}.pdf`
            : `Order_${new Date(sale.timestamp).getTime().toString().slice(-6)}.pdf`;

        return { doc, fileName };
    } catch (error) {
        console.error("PDF Generation Error:", error);
        return false;
    }
};
