import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';

export const generateReceiptPDF = (sale, businessProfile, t) => {
    try {
        // Using A4 size but formatting like a centralized receipt
        const doc = new jsPDF();
        const pageWidth = doc.internal.pageSize.getWidth();
        const centerX = pageWidth / 2;

        const safeT = (key, fallback) => {
            const val = (typeof t === 'function' ? t(key) : null) || fallback;
            // jsPDF fallback: If value has Unicode (Sinhala/Tamil), use English fallback to avoid garbled text
            return /[^\x00-\x7F]/.test(val) ? fallback : val;
        };

        // Business Info
        const businessName = businessProfile?.name || 'SmartBIZ 360';
        const address = businessProfile?.address || 'Sri Lanka';
        const phone1 = businessProfile?.phone1 || '+94 xxx xxx xxx';
        const phone2 = businessProfile?.phone2;

        let yPos = 20;

        // Header
        doc.setFont("helvetica", "bold");
        doc.setFontSize(22);
        doc.text(businessName.toUpperCase(), centerX, yPos, { align: "center" });
        yPos += 7;

        doc.setFont("helvetica", "normal");
        doc.setFontSize(10);
        doc.text(address, centerX, yPos, { align: "center" });
        yPos += 5;

        const phoneText = `Tel: ${phone1}${phone2 ? ` / ${phone2}` : ''}`;
        doc.text(phoneText, centerX, yPos, { align: "center" });
        yPos += 10;

        // Order Meta
        doc.setFontSize(10);
        doc.text(`${safeT('orderId', 'Order ID')}: #${new Date(sale.timestamp).getTime().toString().slice(-6)}`, 14, yPos);
        doc.text(`${safeT('date', 'Date')}: ${new Date(sale.timestamp).toLocaleDateString()}  ${safeT('time', 'Time')}: ${new Date(sale.timestamp).toLocaleTimeString()}`, pageWidth - 14, yPos, { align: "right" });
        yPos += 5;

        if (sale.paymentMethod) {
            doc.setFont("helvetica", "bold");
            doc.text(`${safeT('paymentMethod', 'Payment')}: ${sale.paymentMethod.toUpperCase()}`, 14, yPos);
            doc.setFont("helvetica", "normal");
            yPos += 5;
        }

        // Customer Details Box (for Online Orders)
        if (sale.customerInfo && sale.customerInfo.name) {
            yPos += 2;
            doc.setDrawColor(200);
            doc.rect(14, yPos, pageWidth - 28, 25);
            yPos += 5;

            doc.setFont("helvetica", "bold");
            doc.text(`${safeT('customerDetails', 'Customer Details')}:`, 16, yPos);
            yPos += 5;

            doc.setFont("helvetica", "normal");
            doc.text(`${safeT('name', 'Name')}: ${sale.customerInfo.name}`, 16, yPos);
            doc.text(`${safeT('phone', 'Phone')}: ${sale.customerInfo.phone}`, pageWidth / 2, yPos);
            yPos += 5;

            doc.text(`${safeT('address', 'Address')}: ${sale.customerInfo.address}`, 16, yPos, { maxWidth: pageWidth - 36 });
            yPos += 10;
        } else {
            yPos += 2; // minor spacing if no customer
        }

        // Item Table
        const tableColumn = [safeT('items', 'Item'), safeT('qty', 'Qty'), safeT('price', 'Price'), safeT('total', 'Total')];
        const tableRows = sale.items.map(item => {
            const itemTotal = (item.price * item.quantity) - ((item.discount || 0) * item.quantity);
            return [
                item.name, // Strictly removed discount annotation
                `${item.quantity} ${safeT(item.unit || 'units', item.unit || 'Units')}`,
                (item.price - (item.discount || 0)).toFixed(2),
                itemTotal.toFixed(2)
            ];
        });

        autoTable(doc, {
            startY: yPos + 2,
            head: [tableColumn],
            body: tableRows,
            theme: 'plain',
            styles: { fontSize: 10, cellPadding: 2 },
            headStyles: { fillColor: [240, 240, 240], textColor: 20, fontStyle: 'bold', halign: 'center' },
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

        doc.setFont("helvetica", "bold");
        doc.setFontSize(14);
        doc.text(`${safeT('total', 'Total').toUpperCase()}:`, 140, yPos, { align: "right" });
        doc.text(`LKR ${safeTotal.toFixed(2)}`, rightColX, yPos, { align: "right" });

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
        doc.setFont("helvetica", "italic");
        doc.setFontSize(8);
        doc.text("Thank you for your business!", centerX, yPos, { align: "center" });
        doc.text("Powered by SmartBIZ 360", centerX, yPos + 4, { align: "center" });

        const fileName = sale.customerInfo && sale.customerInfo.name
            ? `Invoice_${sale.customerInfo.name.replace(/\s+/g, '_')}_${new Date(sale.timestamp).getTime().toString().slice(-6)}.pdf`
            : `Order_${new Date(sale.timestamp).getTime().toString().slice(-6)}.pdf`;

        doc.save(fileName);
        return true;
    } catch (error) {
        console.error("PDF Generation Error:", error);
        return false;
    }
};
