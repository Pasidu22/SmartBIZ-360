import React, { useState, useEffect } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { 
    Factory, Wrench, Settings, Plus, Save, Box, Play, Trash2, X, 
    Sparkles, AlertTriangle, CheckCircle2, Clock, Ban, Check, Edit 
} from 'lucide-react';
import { 
    getProducts, getBOMs, addBOM, updateBOM, deleteBOM, getProductionRuns, 
    executeProductionRun, updateProductionRunStatus, getSettings 
} from '../services/db';

const Manufacturing = () => {
    const { t } = useLanguage();
    const [activeTab, setActiveTab] = useState('bom');
    const [products, setProducts] = useState([]);
    const [boms, setBoms] = useState([]);
    const [runs, setRuns] = useState([]);
    const [loading, setLoading] = useState(true);

    // BOM Form State
    const [showBomForm, setShowBomForm] = useState(false);
    const [editingBomId, setEditingBomId] = useState(null);
    const [bomName, setBomName] = useState('');
    const [selectedProduct, setSelectedProduct] = useState('');
    const [materials, setMaterials] = useState([]);
    const [labourCost, setLabourCost] = useState(0);
    const [otherOverheads, setOtherOverheads] = useState(0);

    // Production Run State
    const [selectedBomId, setSelectedBomId] = useState('');
    const [produceQty, setProduceQty] = useState(1);
    const [productionStatus, setProductionStatus] = useState('completed'); // 'completed' or 'planned'
    const [isExecuting, setIsExecuting] = useState(false);

    useEffect(() => {
        loadData();
        const handleDbChange = () => loadData();
        window.addEventListener('db-change', handleDbChange);
        return () => window.removeEventListener('db-change', handleDbChange);
    }, []);

    const loadData = async () => {
        setLoading(true);
        const [prods, bomList, runList] = await Promise.all([
            getProducts(),
            getBOMs(),
            getProductionRuns()
        ]);
        
        setProducts(prods);
        setBoms(bomList);
        setRuns(runList);
        setLoading(false);
    };

    // --- BOM Cost Calculation with Wastage ---
    const calculateBomCost = () => {
        const matsCost = materials.reduce((sum, mat) => {
            const p = products.find(prod => prod.id === mat.id);
            const wastageMultiplier = 1 + (parseFloat(mat.wastagePercent || 0) / 100);
            return sum + ((p?.cost || 0) * (parseFloat(mat.qty) || 0) * wastageMultiplier);
        }, 0);
        return matsCost + parseFloat(labourCost || 0) + parseFloat(otherOverheads || 0);
    };

    const handleAddMaterialRow = () => {
        setMaterials([...materials, { id: '', qty: 1, wastagePercent: 0 }]);
    };

    const handleMaterialChange = (index, field, value) => {
        const newMats = [...materials];
        newMats[index][field] = value;
        setMaterials(newMats);
    };

    const handleRemoveMaterial = (index) => {
        setMaterials(materials.filter((_, i) => i !== index));
    };

    const handleSaveBOM = async () => {
        if (!selectedProduct || materials.length === 0) {
            alert('Select a product and add materials.');
            return;
        }
        const prod = products.find(p => p.id === selectedProduct);
        if (!prod) return;

        const bomData = {
            name: bomName || `Recipe for ${prod.name}`,
            productId: prod.id,
            productName: prod.name,
            materials: materials.map(m => {
                const p = products.find(prod => prod.id === m.id);
                return { 
                    id: m.id, 
                    name: p?.name || 'Unknown', 
                    qty: parseFloat(m.qty) || 0, 
                    wastagePercent: parseFloat(m.wastagePercent) || 0,
                    cost: p?.cost || 0 
                };
            }),
            labourCost: parseFloat(labourCost || 0),
            otherOverheads: parseFloat(otherOverheads || 0),
            totalCost: calculateBomCost()
        };

        if (editingBomId) {
            await updateBOM(editingBomId, bomData);
        } else {
            await addBOM(bomData);
        }

        setShowBomForm(false);
        resetBomForm();
        loadData();
    };

    const handleEditBOM = (bom) => {
        setEditingBomId(bom.id);
        setBomName(bom.name);
        setSelectedProduct(bom.productId);
        setMaterials(bom.materials.map(m => ({ 
            id: m.id, 
            qty: m.qty, 
            wastagePercent: m.wastagePercent || 0 
        })));
        setLabourCost(bom.labourCost || 0);
        setOtherOverheads(bom.otherOverheads || 0);
        setShowBomForm(true);
    };

    const resetBomForm = () => {
        setEditingBomId(null);
        setBomName('');
        setSelectedProduct('');
        setMaterials([]);
        setLabourCost(0);
        setOtherOverheads(0);
    };

    const handleDeleteBOM = async (id) => {
        if (window.confirm('Are you sure you want to delete this recipe/BOM?')) {
            await deleteBOM(id);
            loadData();
        }
    };

    // --- Live Stock Pre-check / Shortage Analysis ---
    const getSelectedBomMaterials = () => {
        const selectedBom = boms.find(b => b.id === selectedBomId);
        if (!selectedBom) return [];

        return selectedBom.materials.map(m => {
            const product = products.find(p => p.id === m.id);
            const currentStock = product ? (product.stock || 0) : 0;
            const currentReserved = product ? (product.reservedStock || 0) : 0;
            const netAvailable = Math.max(0, currentStock - currentReserved);

            const wastageMultiplier = 1 + ((m.wastagePercent || 0) / 100);
            const totalRequired = m.qty * produceQty * wastageMultiplier;
            const shortage = Math.max(0, totalRequired - netAvailable);

            return {
                id: m.id,
                name: m.name,
                unit: product?.unit || 'units',
                required: totalRequired,
                available: netAvailable,
                shortage: shortage,
                hasShortage: shortage > 0
            };
        });
    };

    const shortageDetails = getSelectedBomMaterials();
    const hasAnyShortage = shortageDetails.some(m => m.hasShortage);

    const handleExecuteProduction = async () => {
        if (!selectedBomId || produceQty < 1) {
            alert('Select a BOM and enter a valid quantity.');
            return;
        }

        // Standard stock check blocking for completed runs
        if (productionStatus === 'completed' && hasAnyShortage) {
            alert('Cannot complete production immediately due to raw material shortages. Choose "Planned Run" instead to schedule it.');
            return;
        }

        const runMessage = productionStatus === 'planned' 
            ? `Schedule planned run for ${produceQty} units? (This will allocate/reserve raw material stock)`
            : `Deduct raw materials and produce ${produceQty} units?`;

        if (!window.confirm(runMessage)) return;

        setIsExecuting(true);
        const res = await executeProductionRun(selectedBomId, parseInt(produceQty), productionStatus);
        setIsExecuting(false);

        if (res.success) {
            alert(productionStatus === 'planned' ? 'Production Scheduled & Stock Allocated!' : 'Production Run Completed Successfully!');
            setSelectedBomId('');
            setProduceQty(1);
            loadData();
        } else {
            alert('Production Run Failed: ' + res.error);
        }
    };

    // Transition Planned Run Status
    const handleTransitionStatus = async (runId, newStatus) => {
        const run = runs.find(r => r.id === runId);
        if (!run) return;

        if (newStatus === 'completed') {
            // Check stock shortage dynamically for this run quantity
            const bom = boms.find(b => b.id === run.bomId);
            if (!bom) return;

            let runHasShortage = false;
            for (const m of bom.materials) {
                const product = products.find(p => p.id === m.id);
                const currentStock = product ? (product.stock || 0) : 0;
                // Exclude this specific run's reserved stock from checks, since we are fulfilling it
                const otherReserved = product ? Math.max(0, (product.reservedStock || 0) - (m.qty * run.quantityProduced * (1 + (m.wastagePercent || 0)/100))) : 0;
                const netAvailable = Math.max(0, currentStock - otherReserved);

                const wastageMultiplier = 1 + ((m.wastagePercent || 0) / 100);
                const totalRequired = m.qty * run.quantityProduced * wastageMultiplier;

                if (netAvailable < totalRequired) {
                    runHasShortage = true;
                    break;
                }
            }

            if (runHasShortage) {
                alert('Cannot complete production run: Insufficient net raw material stock available.');
                return;
            }
        }

        if (!window.confirm(`Mark this production run as ${newStatus.toUpperCase()}?`)) return;

        setIsExecuting(true);
        const res = await updateProductionRunStatus(runId, newStatus);
        setIsExecuting(false);

        if (res.success) {
            alert(`Production run status updated to ${newStatus.toUpperCase()}!`);
            loadData();
        } else {
            alert('Failed to update status: ' + res.error);
        }
    };

    if (loading) return <div className="p-6 text-center text-gray-500 font-bold">{t('loading') || 'Loading...'}</div>;

    return (
        <div className="h-full flex flex-col p-6 space-y-6 overflow-y-auto bg-gray-50/50">
            {/* Header */}
            <div className="flex justify-between items-end shrink-0">
                <div>
                    <h1 className="text-2xl font-black text-gray-800 flex items-center gap-3 tracking-tight">
                        <div className="p-2 bg-blue-500/10 text-blue-600 rounded-xl">
                            <Factory size={28} />
                        </div>
                        {t('manufacturing') || "Manufacturing Module"}
                    </h1>
                    <p className="text-gray-500 mt-1 font-medium text-sm">
                        {t('manufacturingDesc') || "Manage product recipes, monitor raw material stock check, and record production logs."}
                    </p>
                </div>
            </div>

            {/* Tabs */}
            <div className="flex space-x-1 p-1 bg-gray-200/50 rounded-xl w-max shrink-0">
                <button
                    onClick={() => setActiveTab('bom')}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-bold text-sm transition-all duration-300 ${
                        activeTab === 'bom'
                            ? 'bg-white text-blue-600 shadow-sm'
                            : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                    }`}
                >
                    <Settings size={18} />
                    {t('bom') || 'Bill of Materials (BOM)'}
                </button>
                <button
                    onClick={() => setActiveTab('production')}
                    className={`flex items-center gap-2 px-6 py-2.5 rounded-lg font-bold text-sm transition-all duration-300 ${
                        activeTab === 'production'
                            ? 'bg-white text-blue-600 shadow-sm'
                            : 'text-gray-500 hover:text-gray-700 hover:bg-gray-200/50'
                    }`}
                >
                    <Wrench size={18} />
                    {t('productionRuns') || 'Production Planning & Runs'}
                </button>
            </div>

            {/* Content Area */}
            <div className="flex-1 bg-white border border-gray-100 rounded-2xl shadow-sm p-6 flex flex-col min-h-0">
                {activeTab === 'bom' && (
                    <div className="space-y-6 flex flex-col h-full min-h-0">
                        <div className="flex justify-between items-center pb-4 border-b border-gray-100 shrink-0">
                            <h2 className="text-xl font-bold text-gray-800">{t('productRecipes') || 'Product Recipes'}</h2>
                            {!showBomForm && (
                                <button 
                                    onClick={() => setShowBomForm(true)} 
                                    className="flex items-center gap-2 px-4 py-2 bg-blue-600 hover:bg-blue-700 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-500/20 text-sm animate-in fade-in"
                                >
                                    <Plus size={18} />
                                    {t('createNewBOM') || 'Create New BOM'}
                                </button>
                            )}
                        </div>
                        
                        {showBomForm ? (
                            <div className="bg-gray-50 p-6 rounded-xl border border-gray-200 space-y-4 overflow-y-auto flex-1">
                                <div className="flex justify-between items-center pb-2 border-b border-gray-200">
                                    <h3 className="font-bold text-lg text-gray-800">
                                        {editingBomId ? 'Edit Product Recipe' : (t('newRecipeSetup') || 'New Recipe Setup')}
                                    </h3>
                                    <button onClick={() => { setShowBomForm(false); resetBomForm(); }} className="text-gray-400 hover:text-red-500 transition-colors">
                                        <X size={20}/>
                                    </button>
                                </div>
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">{t('recipeName') || 'Recipe Name'}</label>
                                        <input 
                                            type="text" 
                                            value={bomName} 
                                            onChange={e=>setBomName(e.target.value)} 
                                            placeholder="e.g. Premium Chocolate Cake Batch"
                                            className="w-full p-2.5 bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">{t('finishedGood') || 'Finished Good Output'}</label>
                                        <select 
                                            value={selectedProduct} 
                                            onChange={e=>setSelectedProduct(e.target.value)} 
                                            className="w-full p-2.5 bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 font-medium text-sm"
                                        >
                                            <option value="">-- Select Output Product --</option>
                                            {products.filter(p => !p.isRawMaterial).map(p => (
                                                <option key={p.id} value={p.id}>{p.name}</option>
                                            ))}
                                        </select>
                                    </div>
                                </div>

                                <div className="space-y-3">
                                    <label className="block text-sm font-bold text-gray-700">{t('rawMaterialsRequired') || 'Raw Material Components'}</label>
                                    
                                    <div className="overflow-x-auto">
                                        <table className="w-full text-left text-sm">
                                            <thead>
                                                <tr className="text-gray-400 text-xs font-black uppercase tracking-wider">
                                                    <th className="pb-2 w-1/2">{t('selectMaterial') || 'Raw Material'}</th>
                                                    <th className="pb-2 text-center">{t('qty') || 'Quantity (Per Finished Good)'}</th>
                                                    <th className="pb-2 text-center">{t('wastage') || 'Wastage %'}</th>
                                                    <th className="pb-2 text-right">Actions</th>
                                                </tr>
                                            </thead>
                                            <tbody>
                                                {materials.map((mat, index) => (
                                                    <tr key={index} className="border-t border-gray-100">
                                                        <td className="py-2">
                                                            <select 
                                                                value={mat.id} 
                                                                onChange={e=>handleMaterialChange(index, 'id', e.target.value)} 
                                                                className="w-full p-2 border border-gray-200 rounded-lg text-sm bg-white"
                                                            >
                                                                <option value="">-- Select Component --</option>
                                                                {products.filter(p => !!p.isRawMaterial).map(p => (
                                                                    <option key={p.id} value={p.id}>{p.name} (Stock: {p.stock})</option>
                                                                ))}
                                                            </select>
                                                        </td>
                                                        <td className="py-2 text-center">
                                                            <input 
                                                                type="number" 
                                                                min="0.001" 
                                                                step="0.001" 
                                                                value={mat.qty} 
                                                                onChange={e=>handleMaterialChange(index, 'qty', e.target.value)} 
                                                                className="w-28 p-2 border border-gray-200 rounded-lg text-center text-sm" 
                                                                placeholder="Qty"
                                                            />
                                                        </td>
                                                        <td className="py-2 text-center">
                                                            <input 
                                                                type="number" 
                                                                min="0" 
                                                                max="100" 
                                                                value={mat.wastagePercent} 
                                                                onChange={e=>handleMaterialChange(index, 'wastagePercent', e.target.value)} 
                                                                className="w-20 p-2 border border-gray-200 rounded-lg text-center text-sm" 
                                                                placeholder="0%"
                                                            />
                                                        </td>
                                                        <td className="py-2 text-right">
                                                            <button 
                                                                onClick={()=>handleRemoveMaterial(index)} 
                                                                className="p-2 text-gray-400 hover:text-red-500 hover:bg-red-50 rounded-lg transition-all"
                                                            >
                                                                <Trash2 size={18}/>
                                                            </button>
                                                        </td>
                                                    </tr>
                                                ))}
                                            </tbody>
                                        </table>
                                    </div>

                                    <button 
                                        onClick={handleAddMaterialRow} 
                                        className="text-blue-600 text-sm font-bold hover:text-blue-800 transition-colors flex items-center gap-1.5 pt-2"
                                    >
                                        <Plus size={16} /> {t('addMaterial') || 'Add Raw Material'}
                                    </button>
                                </div>

                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-4 border-t border-gray-200">
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">{t('labourCost') || 'Labour Cost per Unit (LKR)'}</label>
                                        <input 
                                            type="number" 
                                            min="0" 
                                            value={labourCost} 
                                            onChange={e=>setLabourCost(e.target.value)} 
                                            className="w-full p-2.5 bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-sm font-bold text-gray-700 mb-1">{t('otherOverheads') || 'Overheads per Unit (LKR)'}</label>
                                        <input 
                                            type="number" 
                                            min="0" 
                                            value={otherOverheads} 
                                            onChange={e=>setOtherOverheads(e.target.value)} 
                                            className="w-full p-2.5 bg-white border border-gray-200 rounded-lg outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                        />
                                    </div>
                                </div>

                                <div className="flex justify-between items-center pt-4 border-t border-gray-200">
                                    <div className="text-base md:text-lg">
                                        <span className="font-bold text-gray-500">{t('estimatedUnitCost') || 'Estimated Standard Unit Cost'}: </span>
                                        <span className="font-black text-blue-600">LKR {calculateBomCost().toFixed(2)}</span>
                                    </div>
                                    <button 
                                        onClick={handleSaveBOM} 
                                        className="px-6 py-3 bg-green-600 hover:bg-green-700 text-white font-bold rounded-xl shadow-lg shadow-green-500/20 flex items-center gap-2 transition-all active:scale-95"
                                    >
                                        <Save size={18}/> {editingBomId ? 'Update Recipe' : (t('saveRecipe') || 'Save Recipe')}
                                    </button>
                                </div>
                            </div>
                        ) : (
                            <div className="flex-1 overflow-y-auto min-h-0">
                                {boms.length === 0 ? (
                                    <div className="flex flex-col items-center justify-center py-16 text-center">
                                        <div className="w-20 h-20 bg-gray-50 rounded-full flex items-center justify-center mb-4 border border-gray-100">
                                            <Box size={32} className="text-gray-400" />
                                        </div>
                                        <h3 className="text-lg font-bold text-gray-700 mb-1">{t('noBOMs') || 'No Recipes Configured'}</h3>
                                        <p className="text-gray-500 text-sm max-w-sm">{t('noBOMsDesc') || 'Create a recipe first to link finished goods with their raw material formulations.'}</p>
                                    </div>
                                ) : (
                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
                                        {boms.map(bom => (
                                            <div key={bom.id} className="border border-gray-200 p-5 rounded-2xl shadow-sm hover:shadow-md transition-all relative group flex flex-col justify-between">
                                                <div className="absolute top-4 right-4 flex gap-2">
                                                    <button 
                                                        onClick={()=>handleEditBOM(bom)} 
                                                        className="text-gray-300 hover:text-blue-500 transition-colors"
                                                        title="Edit Recipe"
                                                    >
                                                        <Edit size={16}/>
                                                    </button>
                                                    <button 
                                                        onClick={()=>handleDeleteBOM(bom.id)} 
                                                        className="text-gray-300 hover:text-red-500 transition-colors"
                                                        title="Delete Recipe"
                                                    >
                                                        <Trash2 size={16}/>
                                                    </button>
                                                </div>
                                                <div>
                                                    <h3 className="font-bold text-lg text-gray-800 tracking-tight pr-14">{bom.name}</h3>
                                                    <p className="text-sm text-gray-500 mb-4">{t('output') || 'Output finished good'}: <span className="font-bold text-blue-600">{bom.productName}</span></p>
                                                    
                                                    <div className="space-y-2 mb-4 border-t border-b border-gray-50 py-3">
                                                        <p className="text-xs font-black text-gray-400 uppercase tracking-widest">{t('materials') || 'Ingredients'} ({bom.materials.length})</p>
                                                        {bom.materials.map((m, idx) => (
                                                            <div key={idx} className="text-sm flex justify-between">
                                                                <span className="text-gray-600 font-medium">{m.name}</span>
                                                                <span className="font-mono text-gray-800 font-bold">{m.qty} <span className="text-xs text-gray-400 font-normal">+{m.wastagePercent}% waste</span></span>
                                                            </div>
                                                        ))}
                                                    </div>
                                                </div>
                                                <div className="flex justify-between items-center text-sm pt-2 bg-gray-50/50 p-3 rounded-xl">
                                                    <span className="text-gray-500 font-medium">{t('costPerUnit') || 'Std. Cost / Unit'}:</span>
                                                    <span className="font-black text-gray-800 text-base">LKR {(bom.totalCost || 0).toFixed(2)}</span>
                                                </div>
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                )}

                {activeTab === 'production' && (
                    <div className="space-y-6 flex flex-col h-full min-h-0 animate-in fade-in">
                        {/* Interactive Planner & Executor */}
                        <div className="bg-blue-50/40 p-6 rounded-2xl border border-blue-100/60 shrink-0 space-y-4">
                            <h2 className="text-lg font-bold text-blue-900">{t('executeProduction') || 'Production Planning & Run'}</h2>
                            
                            <div className="grid grid-cols-1 md:grid-cols-3 gap-4 items-end">
                                <div>
                                    <label className="block text-xs font-bold text-blue-800 mb-1.5 uppercase tracking-wider">{t('selectRecipe') || 'Recipe Selection'}</label>
                                    <select 
                                        value={selectedBomId} 
                                        onChange={e=>setSelectedBomId(e.target.value)} 
                                        className="w-full p-3 border border-blue-200 rounded-xl font-medium text-blue-900 bg-white focus:outline-none focus:ring-2 focus:ring-blue-500 text-sm"
                                    >
                                        <option value="">-- Select Recipe --</option>
                                        {boms.map(b => (
                                            <option key={b.id} value={b.id}>{b.name} ({b.productName})</option>
                                        ))}
                                    </select>
                                </div>
                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="block text-xs font-bold text-blue-800 mb-1.5 uppercase tracking-wider">{t('quantity') || 'Target Qty'}</label>
                                        <input 
                                            type="number" 
                                            min="1" 
                                            value={produceQty} 
                                            onChange={e=>setProduceQty(e.target.value)} 
                                            className="w-full p-2.5 border border-blue-200 rounded-xl text-center font-black text-blue-950 bg-white"
                                        />
                                    </div>
                                    <div>
                                        <label className="block text-xs font-bold text-blue-800 mb-1.5 uppercase tracking-wider">Run Stage</label>
                                        <select 
                                            value={productionStatus} 
                                            onChange={e=>setProductionStatus(e.target.value)} 
                                            className="w-full p-3 border border-blue-200 rounded-xl font-bold text-blue-900 bg-white text-sm"
                                        >
                                            <option value="completed">Complete Directly</option>
                                            <option value="planned">Schedule Planned</option>
                                        </select>
                                    </div>
                                </div>
                                <button 
                                    onClick={handleExecuteProduction} 
                                    disabled={!selectedBomId || isExecuting}
                                    className="w-full py-3 bg-blue-600 hover:bg-blue-700 disabled:bg-gray-300 text-white font-bold rounded-xl transition-all shadow-md shadow-blue-500/20 flex items-center justify-center gap-2"
                                >
                                    <Play size={18}/> {isExecuting ? 'Processing...' : 'Run Production Action'}
                                </button>
                            </div>

                            {/* Shortage Checklist (Stock Precheck) */}
                            {selectedBomId && (
                                <div className="mt-4 bg-white p-5 rounded-xl border border-gray-200/80 shadow-sm animate-in slide-in-from-top-4 duration-300">
                                    <div className="flex items-center justify-between mb-3">
                                        <h3 className="font-bold text-sm text-gray-800 flex items-center gap-2">
                                            <CheckCircle2 size={16} className="text-blue-500" />
                                            Live Raw Material Allocation Pre-Check
                                        </h3>
                                        {hasAnyShortage && (
                                            <span className="flex items-center gap-1.5 text-xs text-red-600 bg-red-50 font-black px-3 py-1 rounded-full uppercase tracking-wider animate-pulse">
                                                <AlertTriangle size={12} /> Stock Shortage Detected
                                            </span>
                                        )}
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
                                        {shortageDetails.map(m => (
                                            <div 
                                                key={m.id} 
                                                className={`p-3 rounded-lg border flex flex-col justify-between ${
                                                    m.hasShortage 
                                                        ? 'bg-red-50/50 border-red-200' 
                                                        : 'bg-green-50/30 border-green-100'
                                                }`}
                                            >
                                                <div className="flex justify-between items-start">
                                                    <span className="font-bold text-sm text-gray-800">{m.name}</span>
                                                    {m.hasShortage ? (
                                                        <span className="text-[10px] bg-red-100 text-red-700 px-2 py-0.5 rounded font-black uppercase">Shortage</span>
                                                    ) : (
                                                        <span className="text-[10px] bg-green-100 text-green-700 px-2 py-0.5 rounded font-black uppercase">Available</span>
                                                    )}
                                                </div>
                                                <div className="text-xs space-y-0.5 mt-2 text-gray-500">
                                                    <div className="flex justify-between">
                                                        <span>Required:</span>
                                                        <span className="font-mono text-gray-700 font-bold">{m.required.toFixed(2)} {m.unit}</span>
                                                    </div>
                                                    <div className="flex justify-between">
                                                        <span>Available (Net):</span>
                                                        <span className="font-mono text-gray-700 font-bold">{m.available.toFixed(2)} {m.unit}</span>
                                                    </div>
                                                    {m.hasShortage && (
                                                        <div className="flex justify-between text-red-600 font-black pt-1 border-t border-red-100">
                                                            <span>Shortage Quantity:</span>
                                                            <span className="font-mono">-{m.shortage.toFixed(2)} {m.unit}</span>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        ))}
                                    </div>

                                    {hasAnyShortage && productionStatus === 'completed' && (
                                        <div className="mt-3 flex items-start gap-2 bg-amber-50 border border-amber-200 p-3 rounded-lg text-amber-800 text-xs">
                                            <AlertTriangle size={16} className="shrink-0 mt-0.5 text-amber-600" />
                                            <div>
                                                <strong>Warning:</strong> You cannot complete production directly because you are missing ingredients. 
                                                You can select <strong>"Schedule Planned"</strong> to book/plan this run instead, which reserves any available stock until you procure the missing components.
                                            </div>
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>

                        {/* History Table */}
                        <div className="flex-1 overflow-y-auto min-h-0">
                            <h3 className="font-bold text-gray-800 mb-4">{t('productionHistory') || 'Production Runs Logs'}</h3>
                            {runs.length === 0 ? (
                                <div className="text-center py-10">
                                    <p className="text-gray-400 text-sm">{t('noProductionRuns') || 'No production history recorded yet.'}</p>
                                </div>
                            ) : (
                                <div className="overflow-x-auto rounded-xl border border-gray-200">
                                    <table className="w-full text-left text-sm">
                                        <thead className="bg-gray-50 text-gray-400 text-xs font-black uppercase tracking-wider border-b border-gray-200">
                                            <tr>
                                                <th className="p-4">{t('date') || 'Timestamp'}</th>
                                                <th className="p-4">{t('recipeUsed') || 'Recipe'}</th>
                                                <th className="p-4">{t('finishedGood') || 'Output Product'}</th>
                                                <th className="p-4 text-center">{t('qtyProduced') || 'Quantity'}</th>
                                                <th className="p-4 text-right">{t('totalEstCost') || 'Total Value'}</th>
                                                <th className="p-4 text-center">Status</th>
                                                <th className="p-4 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-gray-150">
                                            {runs.map(run => (
                                                <tr key={run.id} className="hover:bg-gray-50 transition-colors">
                                                    <td className="p-4 text-gray-500 font-medium">
                                                        {new Date(run.timestamp).toLocaleString()}
                                                    </td>
                                                    <td className="p-4 font-bold text-gray-800">
                                                        {run.bomName}
                                                    </td>
                                                    <td className="p-4 font-bold text-blue-600">
                                                        {run.productName}
                                                    </td>
                                                    <td className="p-4 text-center font-mono font-black text-sm">
                                                        +{run.quantityProduced}
                                                    </td>
                                                    <td className="p-4 text-right font-black text-gray-800 font-mono">
                                                        LKR {(run.totalCost || 0).toFixed(2)}
                                                    </td>
                                                    <td className="p-4 text-center">
                                                        {run.status === 'COMPLETED' && (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-green-700 bg-green-100 px-3 py-1 rounded-full uppercase tracking-wider">
                                                                <Check size={10} /> Completed
                                                            </span>
                                                        )}
                                                        {run.status === 'PLANNED' && (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-blue-700 bg-blue-100 px-3 py-1 rounded-full uppercase tracking-wider">
                                                                <Clock size={10} /> Planned
                                                            </span>
                                                        )}
                                                        {run.status === 'CANCELLED' && (
                                                            <span className="inline-flex items-center gap-1 text-[10px] font-black text-gray-600 bg-gray-100 px-3 py-1 rounded-full uppercase tracking-wider">
                                                                <Ban size={10} /> Cancelled
                                                            </span>
                                                        )}
                                                    </td>
                                                    <td className="p-4 text-right">
                                                        {run.status === 'PLANNED' && (
                                                            <div className="flex justify-end gap-1.5">
                                                                <button 
                                                                    onClick={() => handleTransitionStatus(run.id, 'completed')}
                                                                    className="px-2.5 py-1 text-[11px] font-bold text-white bg-green-600 hover:bg-green-700 rounded-md shadow-sm transition-all"
                                                                >
                                                                    Complete
                                                                </button>
                                                                <button 
                                                                    onClick={() => handleTransitionStatus(run.id, 'cancelled')}
                                                                    className="px-2.5 py-1 text-[11px] font-bold text-gray-500 hover:text-red-500 hover:bg-red-50 border border-gray-200 rounded-md transition-all"
                                                                >
                                                                    Cancel
                                                                </button>
                                                            </div>
                                                        )}
                                                    </td>
                                                </tr>
                                            ))}
                                        </tbody>
                                    </table>
                                </div>
                            )}
                        </div>
                    </div>
                )}
            </div>
        </div>
    );
};

export default Manufacturing;
