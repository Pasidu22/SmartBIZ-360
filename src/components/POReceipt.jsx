import React from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { useAuth } from '../contexts/AuthContext';
import defaultLogo from '../assets/smartbiz_logo.png';
import { formatCurrency } from '../utils/formatters';

const POReceipt = ({ po, className = '' }) => {
    const { t } = useLanguage();
    const { businessProfile } = useAuth();

    const businessName = businessProfile?.name || 'SmartBIZ 360';
    const address = businessProfile?.address || 'Sri Lanka';
    const phone1 = businessProfile?.phone1 || '+94 xxx xxx xxx';
    const phone2 = businessProfile?.phone2;
    const email = businessProfile?.email;
    const logo = businessProfile?.logo || defaultLogo;

    if (!po) return null;

    return (
        <div className={`po-receipt-container w-[80mm] p-2 font-mono text-sm text-black bg-white printable-area ${className}`}>
            <div className="text-center mb-4 border-b border-black pb-2">
                <img src={logo} alt="Logo" className="h-10 mx-auto mb-2 object-contain" />
                <h1 className="text-xl font-bold uppercase">{businessName}</h1>
                <p className="text-xs break-words px-4 leading-tight">{address}</p>
                <div className="flex flex-col items-center justify-center text-xs mt-1">
                    <p>Tel: {phone1} {phone2 ? `/ ${phone2}` : ''}</p>
                    {email && <p>{email}</p>}
                </div>
            </div>

            <div className="mb-2 text-xs">
                <div className="text-center font-extrabold text-base border-y border-black py-1 mb-2 uppercase">
                    Purchase Order
                </div>
                <div className="flex justify-between">
                    <span>Date: {new Date(po.timestamp).toLocaleDateString()}</span>
                    <span>Time: {new Date(po.timestamp).toLocaleTimeString()}</span>
                </div>
                <div>PO Number: #{po.id}</div>
                <div>Status: <span className="font-bold uppercase">{po.status}</span></div>
            </div>

            <div className="mb-2 text-xs border border-gray-400 p-1.5 rounded">
                <div className="font-bold border-b border-gray-300 mb-1 pb-0.5">Supplier:</div>
                <div className="font-extrabold text-[13px]">{po.supplierName}</div>
            </div>

            <div className="border-b border-black mb-2"></div>

            {/* Items List */}
            <table className="w-full text-left mb-2 text-[11px] table-fixed border-collapse">
                <thead>
                    <tr className="border-b border-black font-bold">
                        <th className="w-[45%] pb-1">Item</th>
                        <th className="w-[15%] pb-1 text-center">Qty</th>
                        <th className="w-[20%] pb-1 text-right">Cost</th>
                        <th className="w-[20%] pb-1 text-right">Total</th>
                    </tr>
                </thead>
                <tbody className="divide-y divide-gray-100/50">
                    {po.items.map((item, index) => {
                        const itemCost = parseFloat(item.cost) || 0;
                        const itemQty = parseFloat(item.qty) || 0;
                        const itemTotal = itemCost * itemQty;
                        return (
                            <tr key={index} className="align-top">
                                <td className="py-1 break-words whitespace-normal font-bold text-gray-950 pr-1">
                                    {item.name}
                                </td>
                                <td className="py-1 text-center font-mono text-gray-700 whitespace-nowrap">
                                    {itemQty}
                                </td>
                                <td className="py-1 text-right font-mono text-gray-700 whitespace-nowrap">
                                    {formatCurrency(itemCost, '')}
                                </td>
                                <td className="py-1 text-right font-bold text-gray-950 font-mono break-words whitespace-nowrap">
                                    {formatCurrency(itemTotal, '')}
                                </td>
                            </tr>
                        );
                    })}
                </tbody>
            </table>

            <div className="border-b border-black mb-2"></div>

            <div className="flex justify-between font-bold text-base">
                <span>ESTIMATED TOTAL</span>
                <span>Rs. {po.totalCost.toFixed(2)}</span>
            </div>

            <div className="border-b border-black mb-4 mt-2"></div>

            <div className="text-center text-xs">
                <p>Authorized Signature</p>
                <div className="h-10 border-b border-dashed border-gray-400 my-2"></div>
                <p>Powered by SmartBIZ 360</p>
            </div>
        </div>
    );
};

export default POReceipt;
