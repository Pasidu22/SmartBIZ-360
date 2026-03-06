import React, { useState, useEffect } from 'react';
import { createPortal } from 'react-dom';
import { Plus, Search, Trash2, Edit, X, Save, Box } from 'lucide-react';
import { useLanguage } from '../contexts/LanguageContext';
import { formatCurrency, formatInputCurrency, unformatCurrency } from '../utils/formatters';

const Products = () => {
    const { t } = useLanguage();
    const [products, setProducts] = useState([]);
    const [loading, setLoading] = useState(true);
    const [showModal, setShowModal] = useState(false);
    const [formData, setFormData] = useState({ name: '', price: '', cost: '', stock: '', stock_major: '', stock_minor: '', trackStock: true, unit: 'units' });
    const [editingId, setEditingId] = useState(null);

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
            const data = await window.api.getProducts();
            setProducts(data || []);
        } catch (error) {
            console.error("Error loading products:", error);
        } finally {
            setLoading(false);
        }
    };

    const handleSubmit = async (e) => {
        e.preventDefault();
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
                unit: formData.unit || 'units'
            };

            if (editingId) {
                await window.api.updateProduct({ ...productData, id: editingId });
            } else {
                await window.api.addProduct(productData);
            }

            setShowModal(false);
            setFormData({ name: '', price: '', cost: '', stock: '', stock_major: '', stock_minor: '', trackStock: true, unit: 'units' });
            setEditingId(null);
            loadProducts();
        } catch (error) {
            console.error("Error saving product:", error);
        }
    };

    const handleDelete = async (id) => {
        if (window.confirm(t('confirmDelete'))) {
            try {
                await window.api.deleteProduct(id);
                loadProducts();
            } catch (error) {
                console.error("Error deleting product:", error);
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
            unit: product.unit || 'units'
        });
        setEditingId(product.id);
        setShowModal(true);
    };

    return (
        <div className="space-y-6">
            <div className="flex justify-between items-center">
                <h2 className="text-2xl font-bold text-gray-800">{t('productManagement')}</h2>
                <button
                    onClick={() => {
                        setFormData({ name: '', price: '', cost: '', stock: '', stock_major: '', stock_minor: '', trackStock: true, unit: 'units' });
                        setEditingId(null);
                        setShowModal(true);
                    }}
                    className="bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg flex items-center gap-2 transition-colors"
                >
                    <Plus size={20} />
                    {t('addProduct')}
                </button>
            </div>

            {/* Product List */}
            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden">
                <div className="p-4 border-b border-gray-100 flex gap-4">
                    <div className="relative flex-1 max-w-md">
                        <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" size={20} />
                        <input
                            type="text"
                            placeholder={t('searchPlaceholder')}
                            className="w-full pl-10 pr-4 py-2 border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-blue-500"
                        />
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <table className="w-full text-left">
                        <thead className="bg-gray-50 text-gray-600 font-medium">
                            <tr>
                                <th className="p-4">{t('name')}</th>
                                <th className="p-4">{t('cost')}</th>
                                <th className="p-4">{t('price')}</th>
                                <th className="p-4">{t('stock')}</th>
                                <th className="p-4 text-right">{t('actions')}</th>
                            </tr>
                        </thead>
                        <tbody className="divide-y divide-gray-100">
                            {loading ? (
                                <tr>
                                    <td colSpan="5" className="p-8 text-center text-gray-500">{t('loading')}</td>
                                </tr>
                            ) : products.length === 0 ? (
                                <tr>
                                    <td colSpan="5" className="p-8 text-center text-gray-500">{t('noProducts')}</td>
                                </tr>
                            ) : (
                                products.map((product) => (
                                    <tr key={product.id} className="hover:bg-gray-50 transition-colors">
                                        <td className="p-4 font-medium text-gray-800">{product.name}</td>
                                        <td className="p-4 text-gray-500">{formatCurrency(product.cost || 0)}</td>
                                        <td className="p-4 text-green-600 font-semibold">{formatCurrency(product.price)}</td>
                                        <td className="p-4">
                                            {product.trackStock === true ? (
                                                <span className={`px-2 py-1 rounded-full text-xs font-medium ${product.stock > 10 ? 'bg-green-100 text-green-700' : 'bg-red-100 text-red-700'}`}>
                                                    {product.stock} {t(product.unit || 'units')} {t('inStock')}
                                                </span>
                                            ) : (
                                                <span className="px-2 py-1 rounded-full text-xs font-medium bg-blue-100 text-blue-700 flex w-fit items-center gap-1">
                                                    Service / Unlimited
                                                </span>
                                            )}
                                        </td>
                                        <td className="p-4 text-right space-x-2">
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
                </div>
            </div>

            {/* Modal */}
            {showModal && createPortal(
                <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-[1000]">
                    <div className="bg-white rounded-xl shadow-lg w-full max-w-md p-6 animate-in fade-in zoom-in duration-200 p-[24px]">
                        <div className="flex justify-between items-center mb-6">
                            <h3 className="text-xl font-bold text-gray-800">
                                {editingId ? t('editProduct') : t('addNewProduct')}
                            </h3>
                            <button
                                onClick={() => setShowModal(false)}
                                className="text-gray-400 hover:text-gray-600"
                            >
                                <X size={24} />
                            </button>
                        </div>

                        <form onSubmit={handleSubmit} className="space-y-4">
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

                            <div className="grid grid-cols-2 gap-4">
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('cost')} (LKR)</label>
                                    <input
                                        type="text"
                                        value={formatInputCurrency(formData.cost)}
                                        onChange={(e) => setFormData({ ...formData, cost: unformatCurrency(e.target.value) })}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                        placeholder="0.00"
                                    />
                                </div>
                                <div>
                                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('price')} (LKR)</label>
                                    <input
                                        type="text"
                                        value={formatInputCurrency(formData.price)}
                                        onChange={(e) => setFormData({ ...formData, price: unformatCurrency(e.target.value) })}
                                        className="w-full px-4 py-2 border border-gray-300 rounded-lg focus:ring-2 focus:ring-blue-500 focus:border-blue-500 outline-none"
                                        placeholder="0.00"
                                    />
                                </div>
                            </div>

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
                                        {formData.trackStock ? 'Stock quantity will decrease with sales.' : 'Unlimited stock (Services, Make-to-Order).'}
                                    </span>
                                </div>
                            </div>

                            {/* Conditional Stock Input */}
                            {formData.trackStock && (
                                <div className="animate-in fade-in slide-in-from-top-2 duration-200">
                                    <label className="block text-sm font-medium text-gray-700 mb-1">{t('stock')}</label>
                                    {['kg', 'l'].includes(formData.unit) ? (
                                        <div className="grid grid-cols-2 gap-2">
                                            <div className="flex items-center gap-2">
                                                <input
                                                    type="number"
                                                    required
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
                                                    required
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
                                            required={formData.trackStock}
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

                            <div className="flex justify-end gap-3 mt-6">
                                <button
                                    type="button"
                                    onClick={() => setShowModal(false)}
                                    className="px-4 py-2 text-gray-700 hover:bg-gray-100 rounded-lg"
                                >
                                    {t('cancel')}
                                </button>
                                <button
                                    type="submit"
                                    className="px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white rounded-lg flex items-center gap-2"
                                >
                                    <Save size={18} />
                                    {t('saveProduct')}
                                </button>
                            </div>
                        </form>
                    </div>
                </div>,
                document.body
            )}
        </div>
    );
};

export default Products;
