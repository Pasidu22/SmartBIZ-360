import * as db from './db';
import * as oai from './openAiService';

/**
 * AI Service for Business Insights
 * Focuses on statistical analysis of customer behavior to predict next visits and identify churn risks.
 */

/**
 * Calculates insights for all customers.
 * Returns an object with aggregated insights and individual customer statistics.
 */
export const getAIInsights = async () => {
    try {
        const [sales, customers] = await Promise.all([
            db.getSales(),
            db.getCustomers()
        ]);

        if (!sales.length || !customers.length) {
            return {
                summary: { totalAtRisk: 0, totalDueSoon: 0, loyalCount: 0 },
                customerStats: []
            };
        }

        const now = new Date();
        const customerStats = customers.map(customer => {
            // Find all sales for this specific customer
            // Note: sales usually have customerId or we can match via info if needed, 
            // but we added customerId in the recent POS update.
            const mySales = sales.filter(s => s.customerId === customer.id);
            
            if (mySales.length < 2) {
                return {
                    ...customer,
                    aiStatus: 'new',
                    avgGapDays: 0,
                    lastVisit: mySales.length > 0 ? mySales[0].timestamp : null,
                    predictedNextVisit: null,
                    churnRisk: 'low'
                };
            }

            // Calculate gaps between visits
            const timestamps = mySales.map(s => new Date(s.timestamp).getTime()).sort((a,b) => a - b);
            const gaps = [];
            for (let i = 1; i < timestamps.length; i++) {
                gaps.push((timestamps[i] - timestamps[i-1]) / (1000 * 60 * 60 * 24));
            }

            const avgGap = gaps.reduce((a, b) => a + b, 0) / gaps.length;
            const lastVisit = new Date(timestamps[timestamps.length - 1]);
            const daysSinceLastVisit = (now - lastVisit) / (1000 * 60 * 60 * 24);
            
            const predictedNextVisit = new Date(lastVisit.getTime() + (avgGap * 1000 * 60 * 60 * 24));
            
            // Determine Churn Risk
            let churnRisk = 'low';
            if (daysSinceLastVisit > avgGap * 2) churnRisk = 'high';
            else if (daysSinceLastVisit > avgGap * 1.5) churnRisk = 'medium';

            // Determine AI Status
            let aiStatus = 'regular';
            if (daysSinceLastVisit <= 3 || (now >= predictedNextVisit && daysSinceLastVisit < avgGap * 1.5)) {
                aiStatus = 'due_soon';
            }

            return {
                ...customer,
                aiStatus,
                avgGapDays: Math.round(avgGap),
                lastVisit,
                predictedNextVisit,
                churnRisk,
                totalSpend: mySales.reduce((sum, s) => sum + (parseFloat(s.total) || 0), 0),
                visitCount: mySales.length
            };
        });

        const summary = {
            totalAtRisk: customerStats.filter(c => c.churnRisk === 'high').length,
            totalDueSoon: customerStats.filter(c => c.aiStatus === 'due_soon').length,
            loyalCount: customerStats.filter(c => c.visitCount >= 5).length
        };

        return {
            summary,
            customerStats: customerStats.sort((a, b) => b.totalSpend - a.totalSpend)
        };
    } catch (e) {
        console.error("getAIInsights failed", e);
        return null;
    }
};

/**
 * Predicts if a specific product should be recommended to a customer.
 * (Simple implementation based on most frequent purchase)
 */
export const getProductRecommendations = async (customerId) => {
    try {
        const sales = await db.getSales();
        const mySales = sales.filter(s => s.customerId === customerId);
        
        if (!mySales.length) return [];

        const productCounts = {};
        mySales.forEach(sale => {
            sale.items.forEach(item => {
                productCounts[item.name] = (productCounts[item.name] || 0) + 1;
            });
        });

        return Object.entries(productCounts)
            .sort((a,b) => b[1] - a[1])
            .slice(0, 3)
            .map(entry => entry[0]);
    } catch (e) {
        console.error("getProductRecommendations failed", e);
        return [];
    }
};
/**
 * Generates a personalized message for a customer based on their status.
 */
export const generateSmartMessage = (customer, insights, language, businessName) => {
    const isSi = language === 'si';
    const name = customer.name;
    const balance = customer.creditBalance || 0;
    const business = businessName || 'SmartBIZ 360 User';

    if (balance > 0) {
        return isSi 
            ? `ආයුබෝවන් ${name}, ඔබගේ ගිණුමේ රු. ${balance.toLocaleString()} ක මුදලක් ගෙවීමට ඇති බව කාරුණිකව මතක් කර සිටිමු. ස්තුතියි - ${business}`
            : `Hi ${name}, this is a friendly reminder that you have an outstanding balance of LKR ${balance.toLocaleString()} in your account. Thank you - ${business}`;
    }

    if (insights?.churnRisk === 'high') {
        return isSi
            ? `ආයුබෝවන් ${name}, ඔබව මෑතකදී අපගේ ආයතනයෙන් දැකීමට නොහැකි වුණා. ඔබ වෙනුවෙන් විශේෂ දීමනා කිහිපයක් අප සතුව ඇත. ඉක්මනින් පැමිණෙන්න! ස්තුතියි - ${business}`
            : `Hi ${name}, we haven't seen you in a while and we miss you! We have some special offers waiting for you. Hope to see you soon! - ${business}`;
    }

    if (insights?.aiStatus === 'due_soon') {
        return isSi
            ? `ආයුබෝවන් ${name}, ඔබගේ අවශ්‍යතා සඳහා නැවත පැමිණීමට කාලය එළඹ ඇති බව අපගේ පද්ධතිය පෙන්වනවා. ඔබට අවශ්‍ය දේ සූදානම් කර තැබීමට අපට දන්වන්න. ස්තුතියි - ${business}`
            : `Hi ${name}, our system suggests it might be time for your next visit. Let us know if we should keep your regular items ready for you. - ${business}`;
    }

    return isSi
        ? `ආයුබෝවන් ${name}, සුබ දවසක් ප්‍රාර්ථනා කරනවා! ස්තුතියි - ${business}`
        : `Hi ${name}, wishing you a great day! Thank you for being our valued customer. - ${business}`;
};

/**
 * Generates an ADVANCED personalized message using OpenAI GPT-4o-mini.
 */
export const generateSmartMessageAI = async (customer, insights, language, businessName, apiKey) => {
    const isSi = language === 'si';
    const name = customer.name;
    const balance = customer.creditBalance || 0;
    const business = businessName || 'SmartBIZ 360 User';
    const langConstraint = isSi ? 'You MUST reply entirely in Sinhala language.' : 'You MUST reply entirely in English language.';

    let prompt = "";
    if (balance > 0) {
        prompt = `Write a polite and professional credit reminder message for customer ${name}. Balance to pay: LKR ${balance}. Business Name: ${business}. ${langConstraint} Include a friendly closing.`;
    } else if (insights?.churnRisk === 'high') {
        prompt = `Write a warm "we miss you" recovery message for customer ${name} who hasn't visited in a while. Offer a warm welcome back. Business Name: ${business}. ${langConstraint}`;
    } else if (insights?.aiStatus === 'due_soon') {
        prompt = `Write a friendly restocking message for customer ${name}. Mention they might need more supplies soon based on their patterns. Business Name: ${business}. ${langConstraint}`;
    } else {
        prompt = `Write a friendly greeting and thank you message for customer ${name}. Business Name: ${business}. ${langConstraint}`;
    }

    try {
        return await oai.generateText(apiKey, prompt, "You are a friendly and polite Sri Lankan business assistant.");
    } catch (error) {
        console.error("Advanced AI Message generation failed", error);
        // Fallback to template
        return generateSmartMessage(customer, insights, language, businessName);
    }
};

/**
 * Generates a supply chain demand forecast based on low stock items.
 */
export const generateDemandForecast = async (lowStockItems, apiKey, language) => {
    if (!apiKey) throw new Error("API Key not configured");
    const isSi = language === 'si';
    
    const itemsList = lowStockItems.map(i => `${i.name} (Current Stock: ${i.stock})`).join(', ');
    const langConstraint = isSi ? 'You MUST reply entirely in Sinhala language.' : 'You MUST reply entirely in English language.';
    const prompt = `Analyze the following low stock items and provide a brief, actionable procurement advice on what to prioritize ordering. Items: ${itemsList}. ${langConstraint} Format as a short paragraph.`;
    
    return await oai.generateText(apiKey, prompt, "You are a supply chain expert assistant.");
};

/**
 * Drafts an email or WhatsApp message to a supplier for a Purchase Order.
 */
export const generateSupplierEmail = async (po, apiKey, language) => {
    if (!apiKey) throw new Error("API Key not configured");
    const isSi = language === 'si';
    
    const itemsList = po.items.map(i => `${i.name} (Qty: ${i.qty})`).join(', ');
    const langConstraint = isSi ? 'You MUST reply entirely in Sinhala language.' : 'You MUST reply entirely in English language.';
    const prompt = `Write a polite and professional message to supplier "${po.supplierName}" to place an order for the following items: ${itemsList}. Request confirmation on pricing and delivery date. ${langConstraint} Keep it concise.`;
    
    return await oai.generateText(apiKey, prompt, "You are a professional procurement manager.");
};

/**
 * Analyzes a Bill of Materials to suggest cost-saving alternatives.
 */
export const analyzeBOM = async (bom, apiKey, language) => {
    if (!apiKey) throw new Error("API Key not configured");
    const isSi = language === 'si';
    
    const materialsList = bom.materials.map(m => `${m.name} (Cost: ${m.cost}, Qty: ${m.qty})`).join(', ');
    const langConstraint = isSi ? 'You MUST reply entirely in Sinhala language.' : 'You MUST reply entirely in English language.';
    const prompt = `Review this Bill of Materials for product "${bom.productName}". Materials: ${materialsList}. Total Labour/Overheads: Rs ${bom.labourCost + bom.otherOverheads}. Suggest 2-3 specific ways to optimize this recipe or reduce manufacturing costs. ${langConstraint} Provide a VERY short, concise, point-wise summary. Avoid long paragraphs.`;
    
    return await oai.generateText(apiKey, prompt, "You are an expert manufacturing and cost reduction consultant.");
};

/**
 * Generates a daily production plan based on raw materials and BOMs.
 */
export const generateProductionPlan = async (rawMaterials, boms, apiKey, language) => {
    if (!apiKey) throw new Error("API Key not configured");
    const isSi = language === 'si';
    
    const matsList = rawMaterials.map(m => `${m.name}:${m.stock}`).join(', ');
    const bomsList = boms.map(b => b.name).join(', ');
    const langConstraint = isSi ? 'You MUST reply entirely in Sinhala language.' : 'You MUST reply entirely in English language.';
    
    const prompt = `Based on the current raw material inventory (${matsList}) and available recipes (${bomsList}), suggest a brief daily production plan. What should we prioritize manufacturing today to maximize resource usage? ${langConstraint}`;
    
    return await oai.generateText(apiKey, prompt, "You are a factory production manager AI.");
};

/**
 * Handles conversational queries about the business state.
 */
export const chatWithBusinessAI = async (chatHistory, apiKey, language) => {
    if (!apiKey) throw new Error("API Key not configured");
    const isSi = language === 'si';
    
    // Fetch a snapshot of business data
    const [sales, products, expenses, boms, runs] = await Promise.all([
        db.getSales(),
        db.getProducts(),
        db.getExpenses(),
        db.getBOMs(),
        db.getProductionRuns()
    ]);
    
    // Summarize the data for the AI context
    const today = new Date().toLocaleDateString();
    const todaySales = sales.filter(s => new Date(s.timestamp).toLocaleDateString() === today);
    const todayTotal = todaySales.reduce((sum, s) => sum + parseFloat(s.total || 0), 0);
    
    const lowStock = products.filter(p => (p.trackStock === true || parseInt(p.trackStock) === 1) && p.stock <= 5);
    const totalExpenses = expenses.reduce((sum, e) => sum + parseFloat(e.amount || 0), 0);
    
    // Group expenses by category
    const expenseCategories = expenses.reduce((acc, e) => {
        acc[e.category || 'Other'] = (acc[e.category || 'Other'] || 0) + parseFloat(e.amount || 0);
        return acc;
    }, {});
    const expenseDetails = Object.entries(expenseCategories).map(([cat, amt]) => `${cat}: Rs ${amt}`).join(', ');

    // Summarize products and raw materials catalog
    const productCatalog = products.map(p => 
        `- ${p.name} (Stock: ${p.stock}, Cost: Rs ${p.cost}, Price: Rs ${p.price || 0}, Type: ${p.isRawMaterial ? 'Raw Material' : 'Finished Product'})`
    ).slice(0, 40).join('\n'); // limit to 40 items to prevent huge prompts

    // Summarize recipes (BOM)
    const bomSummary = boms.map(b => 
        `- BOM: ${b.name} for output ${b.productName} (Cost: Rs ${b.totalCost || 0})`
    ).slice(0, 15).join('\n');

    // Summarize production runs
    const runSummary = runs.slice(0, 10).map(r => 
        `- Run on ${new Date(r.timestamp).toLocaleDateString()}: Produced ${r.quantityProduced} units of ${r.productName} (${r.status})`
    ).join('\n');
    
    const businessContext = `
Current Date: ${today}
Today's Sales Count: ${todaySales.length}
Today's Sales Revenue: Rs ${todayTotal}
Total Products in Catalog: ${products.length}
Low Stock Items Count: ${lowStock.length} (${lowStock.map(i => `${i.name}: ${i.stock} left`).join(', ')})
Total Expenses Recorded: Rs ${totalExpenses}
Expense Categories: ${expenseDetails || 'None'}

--- Catalog Summary (up to 40 items) ---
${productCatalog || 'No products registered.'}

--- Manufacturing Recipes (BOM) ---
${bomSummary || 'No BOMs registered.'}

--- Recent Production Run History ---
${runSummary || 'No production history recorded.'}
    `;

    const systemPrompt = `You are a SmartBIZ Global Business Assistant. 
You answer the user's questions about their business concisely and accurately.
You have the following real-time database context:
${businessContext}

CRITICAL GUARDRAILS (STRICT COMPLIANCE REQUIRED):
1. NO HALLUCINATIONS: Do not fabricate any names, dates, product stock levels, sales counts, or transaction values. If the requested information is not explicitly provided in the database context above, reply honestly that you do not have that data point.
2. LOGICAL PREDICTIONS: If the user asks for predictions, projections, or recommendations (e.g. sales forecast for next month, when stock will run out), compute them logically based on the provided data (e.g., historical sales, current stock levels, expense trends) and explain the logic clearly. Do not guess.
3. READ-ONLY: You are a strictly read-only assistant. You CANNOT perform any system actions (e.g., you cannot delete records, add products, make sales, or modify expenses).
4. BOUNDARIES: If a user asks you to perform an action (like "delete a record" or "add an item"), politely inform them that you do not have permission to modify the system and that they must perform the action manually through the interface.
5. SECURITY: Never output internal system codes, passwords, or raw database structures.
6. LANGUAGE CONSTRAINT: ${isSi ? 'You MUST reply entirely in Sinhala language, even if the user asks the question in English. Do not mix languages.' : 'You MUST reply entirely in English language.'}

Keep your answers concise, helpful, and professional.`;

    return await oai.generateChatCompletion(apiKey, chatHistory, systemPrompt);
};

/**
 * HR: Evaluates employees based on attendance and advances.
 */
export const evaluateEmployeesAI = async (employees, payrolls, apiKey, language) => {
    if (!apiKey) throw new Error("API Key not configured");
    const isSi = language === 'si';
    
    // Summarize data
    const empData = employees.map(e => {
        const empPayrolls = payrolls.filter(p => p.employeeId === e.id);
        const totalAdvances = empPayrolls.reduce((sum, p) => sum + parseFloat(p.advances), 0);
        const avgDaysWorked = empPayrolls.length ? (empPayrolls.reduce((sum, p) => sum + parseFloat(p.workedDays), 0) / empPayrolls.length).toFixed(1) : 'No data';
        return `${e.name} (Role: ${e.role}, Basic: ${e.basicSalary}, Avg Days Worked: ${avgDaysWorked}, Total Advances: ${totalAdvances})`;
    }).join('\n');

    const langConstraint = isSi ? 'You MUST reply entirely in Sinhala language.' : 'You MUST reply entirely in English language.';
    
    const prompt = `Review the following employee data:\n${empData}\n\nIdentify any employees who are taking too many advances compared to their basic salary or have poor attendance. Give a short, concise, point-wise evaluation. ${langConstraint}`;
    
    return await oai.generateText(apiKey, prompt, "You are a strict but fair HR manager AI.");
};

/**
 * HR: Generates a professional HR letter (Warning, Promotion, etc.)
 */
export const generateHRLetterAI = async (employee, type, reason, apiKey, language) => {
    if (!apiKey) throw new Error("API Key not configured");
    const isSi = language === 'si';
    const langConstraint = isSi ? 'You MUST write the letter entirely in Sinhala language.' : 'You MUST write the letter entirely in English language.';
    
    const prompt = `Write a professional HR ${type} letter for employee "${employee.name}" (Role: ${employee.role}). Reason: ${reason}. ${langConstraint} Make it ready to be printed and handed over.`;
    
    return await oai.generateText(apiKey, prompt, "You are an expert HR professional.");
};
