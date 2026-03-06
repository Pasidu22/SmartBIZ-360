import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import defaultLogo from '../assets/smartbiz_logo.png';
import { formatCurrency } from '../utils/formatters';

const Receipt = ({ cart, total, subtotal, discount, billDiscountPercentage, taxAmount, taxRate, deliveryFee, customer, paymentMethod, date, orderId, className = '' }) => {
    const { t } = useLanguage();
    const { businessProfile } = useAuth();

    const businessName = businessProfile?.name || 'SmartBIZ 360';
    const address = businessProfile?.address || 'Sri Lanka';
    const phone1 = businessProfile?.phone1 || '+94 xxx xxx xxx';
    const phone2 = businessProfile?.phone2;
    const logo = businessProfile?.logo || defaultLogo;

    // Use props safely with fallbacks
    const safeTotal = parseFloat(total) || 0;
    const safeDiscount = parseFloat(discount) || 0;
    const safeSubtotal = parseFloat(subtotal) || (safeTotal + safeDiscount);
    const safeBillDiscountPercentage = parseFloat(billDiscountPercentage) || 0;
    const safeTaxAmount = parseFloat(taxAmount) || 0;
    const safeTaxRate = parseFloat(taxRate) || 0;
    const safeDeliveryFee = parseFloat(deliveryFee) || 0;

    // Calculate split discounts consistently
    const itemTotalDiscount = cart.reduce((sum, item) => sum + ((parseFloat(item.discount) || 0) * (parseFloat(item.quantity) || 1)), 0);
    const billDiscountAmount = Math.max(0, safeDiscount - itemTotalDiscount);
    const isDeliveryCOD = customer?.isDeliveryCOD || false;


    return (
        <div className={`receipt-container w-[80mm] p-2 font-mono text-sm text-black bg-white printable-area ${className}`}>
            <div className="text-center mb-4 border-b border-black pb-2">
                <img src={logo} alt="Logo" className="h-10 mx-auto mb-2 object-contain" />
                <h1 className="text-xl font-bold uppercase">{businessName}</h1>
                <p className="text-xs break-words px-4 leading-tight">{address}</p>
                <div className="flex flex-col items-center justify-center text-xs mt-1">
                    <p>Tel: {phone1} {phone2 ? `/ ${phone2}` : ''}</p>
                </div>
            </div>

            <div className="mb-2 text-xs">
                <div className="flex justify-between">
                    <span>Date: {new Date(date).toLocaleDateString()}</span>
                    <span>Time: {new Date(date).toLocaleTimeString()}</span>
                </div>
                <div>Order ID: #{orderId}</div>
                {paymentMethod && <div className="uppercase">Payment: <b>{paymentMethod}</b></div>}
            </div>

            {/* Customer Info for Online Orders */}
            {customer && customer.name && (
                <div className="mb-2 text-xs border border-gray-400 p-1 rounded">
                    <div className="font-bold border-b border-gray-300 mb-1 pb-0.5">{t('customerDetails') || 'Customer Details'}:</div>
                    <div className="font-bold">{customer.name}</div>
                    <div>{customer.phone}</div>
                    <div className="break-words leading-tight mt-0.5">{customer.address}</div>
                </div>
            )}

            <div className="border-b border-black mb-2"></div>

            <table className="w-full text-left mb-2 text-xs">
                <thead>
                    <tr>
                        <th className="w-5/12">{t('items') || 'Item'}</th>
                        <th className="w-2/12 text-center">{t('qty') || 'Qty'}</th>
                        <th className="w-2/12 text-right">{t('price') || 'Price'}</th>
                        <th className="w-3/12 text-right">{t('total') || 'Total'}</th>
                    </tr>
                </thead>
                <tbody>
                    {cart.map((item, index) => {
                        const itemDiscount = (item.discount || 0) * item.quantity;
                        const itemTotal = (item.price * item.quantity) - itemDiscount;
                        return (
                            <tr key={index}>
                                <td className="truncate">
                                    {item.name}
                                </td>
                                <td className="text-center align-top">{item.quantity} {t(item.unit || 'units')}</td>
                                <td className="text-right align-top">{formatCurrency(item.price - (item.discount || 0), '')}</td>
                                <td className="text-right align-top">{formatCurrency(itemTotal, '')}</td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            <div className="border-b border-black mb-2"></div>

            <div className="space-y-1 text-xs">
                <div className="flex justify-between font-bold">
                    <span>{t('subtotal') || 'Subtotal'}</span>
                    <span>{formatCurrency(safeSubtotal - itemTotalDiscount)}</span>
                </div>
                {billDiscountAmount > 0 && (
                    <div className="flex justify-between italic">
                        <span>{t('billDiscount') || 'Bill Discount'} ({safeBillDiscountPercentage}%)</span>
                        <span>- {formatCurrency(billDiscountAmount)}</span>
                    </div>
                )}
                {safeTaxAmount > 0 && (
                    <div className="flex justify-between">
                        <span>{t('tax') || 'Tax'} ({safeTaxRate || 0}%)</span>
                        <span>+ {formatCurrency(safeTaxAmount)}</span>
                    </div>
                )}
                {safeDeliveryFee > 0 && (
                    <div className="flex justify-between">
                        <span>{isDeliveryCOD ? t('deliveryCOD') : t('deliveryFee')}</span>
                        <span>+ {formatCurrency(safeDeliveryFee)}</span>
                    </div>
                )}
            </div>

            <div className="border-b border-dashed border-black my-2"></div>

            <div className="flex justify-between font-bold text-lg">
                <span>{t('total') || 'TOTAL'}</span>
                <span>{formatCurrency(safeTotal)}</span>
            </div>

            <div className="border-b border-black mb-4 mt-2"></div>

            <div className="text-center text-xs">
                <p>{t('thankYou') || 'Thank you for your business!'}</p>
                <p>{t('poweredBy') || 'Powered by SmartBIZ 360'}</p>
            </div>
        </div>
    );
};

export default Receipt;
