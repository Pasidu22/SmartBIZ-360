import React, { useState, useEffect, useRef } from 'react';
import { MessageCircle, X, Send, Sparkles, Loader2, Maximize2, Minimize2, Bot, Clock, ArrowLeft } from 'lucide-react';
import * as aiService from '../services/aiService';
import * as db from '../services/db';
import logo from '../assets/smartbiz_logo.png';
import { useLanguage } from '../contexts/LanguageContext';

const GlobalAIChat = () => {
    const { t, language } = useLanguage();
    const [isOpen, setIsOpen] = useState(false);
    const [apiKey, setApiKey] = useState(null);
    const [messages, setMessages] = useState([]);
    const [input, setInput] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [isExpanded, setIsExpanded] = useState(false);
    const messagesEndRef = useRef(null);

    // Chat history and daily renew states
    const todayStr = new Date().toLocaleDateString('en-CA'); // YYYY-MM-DD
    const [selectedSessionDate, setSelectedSessionDate] = useState(todayStr);
    const [showHistoryList, setShowHistoryList] = useState(false);
    const [sessionHistory, setSessionHistory] = useState([]);

    useEffect(() => {
        const loadSettings = async () => {
            const settings = await db.getSettings('ai');
            if (settings?.apiKey) {
                setApiKey(settings.apiKey);
            }
        };
        loadSettings();
    }, [isOpen]);

    // Load session when open or when the selected session date changes
    useEffect(() => {
        if (isOpen && apiKey) {
            loadSessionMessages();
        }
    }, [isOpen, selectedSessionDate, apiKey, language]);

    const loadSessionMessages = async () => {
        setIsLoading(true);
        try {
            const session = await db.getAiChatSession(selectedSessionDate);
            if (session && session.messages && session.messages.length > 0) {
                setMessages(session.messages);
            } else {
                // Initialize new daily session
                const initialMsg = [
                    { 
                        role: 'assistant', 
                        content: language === 'si' 
                            ? 'ආයුබෝවන්! මම ඔබේ SmartBIZ AI සහායකයා. ඔබේ ව්‍යාපාරයේ අද දවසේ විකුණුම්, වියදම් සහ ගබඩා තොරතුරු විශ්ලේෂණය කර ඔබට උපදෙස් ලබා දීමට මට පුළුවන්. ඔබට දැනගන්න අවශ්‍ය කුමක්ද?' 
                            : 'Hi there! I am your SmartBIZ AI Assistant. I know all about your sales, inventory, recipes, and expenses. How can I help you analyze your business today?' 
                    }
                ];
                setMessages(initialMsg);
                if (selectedSessionDate === todayStr) {
                    await db.saveAiChatSession(todayStr, initialMsg);
                }
            }
        } catch (e) {
            console.error("Failed to load chat session", e);
        } finally {
            setIsLoading(false);
        }
    };

    const handleLoadHistoryList = async () => {
        setIsLoading(true);
        const list = await db.getAiChatSessionsList();
        setSessionHistory(list);
        setShowHistoryList(true);
        setIsLoading(false);
    };

    const handleSelectSession = (date) => {
        setSelectedSessionDate(date);
        setShowHistoryList(false);
    };

    const handleReturnToToday = () => {
        setSelectedSessionDate(todayStr);
        setShowHistoryList(false);
    };

    useEffect(() => {
        if (messagesEndRef.current) {
            messagesEndRef.current.scrollIntoView({ behavior: 'smooth' });
        }
    }, [messages]);

    const quickPrompts = language === 'si' ? [
        "අද දවසේ විකුණුම් සාරාංශය කියන්න",
        "තොග අඩු භාණ්ඩ සහ අමුද්‍රව්‍ය මොනවාද?",
        "වියදම් කාණ්ඩ අනුව විස්තරය කියන්න",
        "ලබන මාසයේ විකුණුම් සහ ලාභය පුරෝකථනය කරන්න",
        "වඩාත්ම නිෂ්පාදන පිරිවැය වැඩි වට්ටෝරු මොනවාද?",
        "මෑතකදී සිදුවූ නිෂ්පාදන ධාවන ඉතිහාසය පෙන්වන්න"
    ] : [
        "Summarize today's sales and business performance",
        "Which products and raw materials are low in stock?",
        "Provide a breakdown of our expenses",
        "Forecast next month's sales and profit logically",
        "Which recipes have the highest cost?",
        "Show recent production run history"
    ];

    const handleSend = async (textToSend = null) => {
        const queryText = textToSend || input.trim();
        if (!queryText || !apiKey) return;
        
        // Cannot send messages on historical view (read-only)
        if (selectedSessionDate !== todayStr) return;

        const userMsg = { role: 'user', content: queryText, timestamp: new Date().toISOString() };
        const newHistory = [...messages, userMsg];
        
        setMessages(newHistory);
        if (!textToSend) setInput('');
        setIsLoading(true);

        try {
            const lang = localStorage.getItem('language') || 'en';
            // Only send the last 10 messages to keep context window small and fast
            const contextHistory = newHistory.slice(-10);
            const response = await aiService.chatWithBusinessAI(contextHistory, apiKey, lang);
            
            const finalMessages = [...newHistory, { role: 'assistant', content: response, timestamp: new Date().toISOString() }];
            setMessages(finalMessages);
            await db.saveAiChatSession(todayStr, finalMessages);
        } catch (error) {
            console.error("AI Chat Error:", error);
            const errorMessages = [...newHistory, { role: 'assistant', content: t('aiError') || 'Sorry, I encountered an error connecting to the AI. Please check your API key.', timestamp: new Date().toISOString() }];
            setMessages(errorMessages);
            await db.saveAiChatSession(todayStr, errorMessages);
        } finally {
            setIsLoading(false);
        }
    };

    const handleQuickPromptClick = (promptText) => {
        if (isLoading || selectedSessionDate !== todayStr) return;
        handleSend(promptText);
    };

    const handleKeyPress = (e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
            e.preventDefault();
            handleSend();
        }
    };

    if (!apiKey) return null; // Hide if no API key is configured

    return (
        <>
            {/* Floating Action Button */}
            {!isOpen && (
                <button
                    onClick={() => setIsOpen(true)}
                    className="fixed bottom-[calc(2rem+var(--sab))] right-8 z-[100] w-14 h-14 bg-gradient-to-tr from-blue-600 via-cyan-500 to-indigo-500 text-white rounded-full shadow-[0_8px_30px_rgb(59,130,246,0.3)] flex items-center justify-center hover:scale-110 active:scale-95 transition-all duration-300 group hover:shadow-[0_8px_30px_rgb(59,130,246,0.6)] animate-in fade-in slide-in-from-bottom-5"
                >
                    <div className="absolute inset-0 bg-blue-500 rounded-full animate-ping opacity-20 scale-125"></div>
                    <Bot size={26} className="drop-shadow-lg group-hover:rotate-12 transition-transform" />
                </button>
            )}

            {/* Chat Window */}
            {isOpen && (
                <div className={`fixed bottom-0 sm:bottom-6 right-0 sm:right-6 z-[110] bg-white sm:rounded-2xl shadow-2xl flex flex-col overflow-hidden animate-in fade-in slide-in-from-bottom-10 sm:slide-in-from-bottom-4 duration-300 transition-all ${isExpanded ? 'w-full sm:w-[500px] h-full sm:h-[650px]' : 'w-full sm:w-[380px] h-[550px]'}`}>
                    
                    {/* Header */}
                    <div className="bg-gradient-to-r from-blue-700 via-blue-600 to-cyan-600 p-4 text-white flex justify-between items-center shrink-0 shadow-md z-10">
                        <div className="flex items-center gap-3">
                            {/* Dark themed logo circle wrapper using sidebar color #0f1523 */}
                            <div className="w-10 h-10 bg-[#0f1523] rounded-full flex items-center justify-center border border-white/20 p-1.5 shadow-inner">
                                <img src={logo} alt="SmartBIZ" className="w-full h-full object-contain drop-shadow-md" />
                            </div>
                            <div>
                                <h3 className="font-black text-lg leading-tight tracking-tight">
                                    {showHistoryList ? 'Chat History' : 'SmartBIZ AI'}
                                </h3>
                                <p className="text-[10px] text-blue-100 font-bold uppercase tracking-widest flex items-center gap-1">
                                    <span className="w-1.5 h-1.5 bg-green-400 rounded-full animate-pulse"></span> {t('online')}
                                </p>
                            </div>
                        </div>
                        <div className="flex items-center gap-1 text-white/80">
                            {!showHistoryList && (
                                <button 
                                    onClick={handleLoadHistoryList} 
                                    className="p-2 hover:bg-white/10 rounded-xl transition-colors"
                                    title="View Previous Chats"
                                >
                                    <Clock size={18} />
                                </button>
                            )}
                            <button onClick={() => setIsExpanded(!isExpanded)} className="p-2 hover:bg-white/10 rounded-xl transition-colors hidden sm:block">
                                {isExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                            </button>
                            <button onClick={() => { setIsOpen(false); setShowHistoryList(false); }} className="p-2 hover:bg-white/10 rounded-xl transition-colors">
                                <X size={22} />
                            </button>
                        </div>
                    </div>

                    {/* Historical Mode Alert Banner */}
                    {selectedSessionDate !== todayStr && !showHistoryList && (
                        <div className="bg-amber-500 text-white text-xs px-4 py-2 flex justify-between items-center shrink-0 font-medium">
                            <span>Viewing history from <strong>{selectedSessionDate}</strong> (Read Only)</span>
                            <button 
                                onClick={handleReturnToToday}
                                className="bg-white text-amber-700 font-black px-2 py-0.5 rounded text-[10px] hover:bg-amber-50 transition-all uppercase tracking-wider"
                            >
                                Back to Today
                            </button>
                        </div>
                    )}

                    {/* Chat Area & History List Switcher */}
                    {showHistoryList ? (
                        /* History Sessions List */
                        <div className="flex-1 overflow-y-auto p-4 bg-gray-50 space-y-3 chat-scrollbar">
                            <div className="flex items-center gap-2 mb-2">
                                <button 
                                    onClick={() => setShowHistoryList(false)}
                                    className="p-1 hover:bg-gray-200 rounded-lg text-gray-500 transition-colors"
                                >
                                    <ArrowLeft size={16} />
                                </button>
                                <span className="text-xs font-black text-gray-400 uppercase tracking-widest">Select Previous Session</span>
                            </div>

                            {sessionHistory.length === 0 ? (
                                <div className="text-center py-10 text-gray-500 text-sm font-medium">No previous sessions found.</div>
                            ) : (
                                sessionHistory.map(session => (
                                    <div 
                                        key={session.date}
                                        onClick={() => handleSelectSession(session.date)}
                                        className={`p-4 bg-white border rounded-xl cursor-pointer hover:border-blue-400 hover:shadow-sm transition-all flex flex-col justify-between ${selectedSessionDate === session.date ? 'border-blue-500 ring-2 ring-blue-500/10' : 'border-gray-200'}`}
                                    >
                                        <div className="flex justify-between items-center mb-1">
                                            <span className="font-bold text-gray-800 text-sm">{session.date} {session.date === todayStr && <span className="text-[10px] bg-green-100 text-green-700 font-black px-1.5 py-0.5 rounded ml-1">TODAY</span>}</span>
                                            <span className="text-[10px] text-gray-400 font-bold">{session.messages.length} messages</span>
                                        </div>
                                        <p className="text-xs text-gray-500 truncate mt-1">
                                            {session.messages[session.messages.length - 1]?.content || 'Empty session.'}
                                        </p>
                                    </div>
                                ))
                            )}
                        </div>
                    ) : (
                        /* Standard Chat Messages Feed */
                        <div className="flex-1 overflow-y-auto p-4 space-y-4 bg-gray-50 flex flex-col chat-scrollbar">
                            {messages.map((msg, idx) => (
                                <div key={idx} className={`flex ${msg.role === 'user' ? 'justify-end' : 'justify-start'} animate-in fade-in slide-in-from-bottom-2`}>
                                    <div className={`max-w-[85%] rounded-2xl p-3.5 shadow-sm text-sm leading-relaxed ${
                                        msg.role === 'user' 
                                        ? 'bg-gradient-to-br from-blue-600 to-blue-500 text-white rounded-tr-sm' 
                                        : 'bg-white text-gray-800 border border-gray-100 rounded-tl-sm'
                                    }`}>
                                        <div className="whitespace-pre-wrap">{msg.content}</div>

                                        {/* Display suggested quick prompts on first message */}
                                        {idx === 0 && messages.length === 1 && selectedSessionDate === todayStr && (
                                            <div className="flex flex-col gap-2 mt-4 pt-3 border-t border-gray-100 animate-in fade-in duration-500">
                                                <p className="text-[10px] font-bold text-gray-400 mb-1 uppercase tracking-wider">
                                                    💡 {language === 'si' ? 'නිතර අසන ප්‍රශ්න' : 'Suggested Questions'}:
                                                </p>
                                                <div className="flex flex-col gap-1.5">
                                                    {quickPrompts.slice(0, 4).map((prompt, pIdx) => (
                                                        <button
                                                            key={pIdx}
                                                            onClick={() => handleQuickPromptClick(prompt)}
                                                            disabled={isLoading}
                                                            className="text-xs text-left text-blue-600 hover:text-blue-700 bg-blue-50 hover:bg-blue-100 border border-blue-100/50 rounded-xl px-3 py-2.5 transition-all duration-200 active:scale-[0.98] font-medium flex items-center gap-1.5 shadow-sm"
                                                        >
                                                            <Sparkles size={12} className="text-blue-500 shrink-0" />
                                                            <span>{prompt}</span>
                                                        </button>
                                                    ))}
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                </div>
                            ))}
                            
                            {isLoading && (
                                <div className="flex justify-start animate-in fade-in">
                                    <div className="bg-white border border-gray-100 text-gray-800 rounded-2xl rounded-tl-sm p-3.5 shadow-sm text-sm flex items-center gap-2">
                                        <Loader2 size={16} className="animate-spin text-blue-500" />
                                        <span className="text-gray-500 font-medium">{t('analyzingData') || 'Analyzing business data...'}</span>
                                    </div>
                                </div>
                            )}
                            <div ref={messagesEndRef} />
                        </div>
                    )}

                    {/* Input Area */}
                    <div className="p-3 bg-white border-t border-gray-100 shrink-0">
                        {/* Quick Questions Dropdown - Disabled in history view */}
                        <div className="mb-2">
                            <select
                                onChange={(e) => {
                                    if (e.target.value) {
                                        handleQuickPromptClick(e.target.value);
                                        e.target.value = ""; // Reset dropdown
                                    }
                                }}
                                disabled={selectedSessionDate !== todayStr || isLoading || showHistoryList}
                                className="w-full bg-gray-50 border border-gray-200 rounded-xl px-3 py-2.5 text-xs font-semibold text-gray-600 outline-none cursor-pointer focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                                value=""
                            >
                                <option value="" disabled>
                                    ✨ {language === 'si' ? 'නිතර අසන ප්‍රශ්නයක් තෝරන්න...' : 'Select a Quick Question...'}
                                </option>
                                {quickPrompts.map((prompt, idx) => (
                                    <option key={idx} value={prompt}>
                                        {prompt}
                                    </option>
                                ))}
                            </select>
                        </div>

                        <div className="relative flex items-center">
                            <textarea
                                value={input}
                                onChange={(e) => setInput(e.target.value)}
                                onKeyDown={handleKeyPress}
                                disabled={selectedSessionDate !== todayStr || isLoading || showHistoryList}
                                placeholder={
                                    selectedSessionDate !== todayStr 
                                        ? "Session history is read-only..." 
                                        : (language === 'si' 
                                            ? "ඔබේ ව්‍යාපාරය ගැන ඕනෑම දෙයක් smartAI ගෙන් අසන්න..." 
                                            : "Ask smartAI anything about your business...")
                                }
                                className="w-full bg-gray-50 border border-gray-200 rounded-2xl py-3 pl-4 pr-12 text-sm outline-none focus:ring-2 focus:ring-blue-500/20 focus:border-blue-500 transition-all resize-none h-[52px] min-h-[52px] max-h-[120px] custom-scrollbar text-gray-800 disabled:opacity-50 disabled:cursor-not-allowed"
                                rows="1"
                            />
                            <button 
                                onClick={() => handleSend()}
                                disabled={!input.trim() || isLoading || selectedSessionDate !== todayStr || showHistoryList}
                                className="absolute right-2 p-2 bg-blue-600 text-white rounded-xl hover:bg-blue-700 disabled:opacity-50 disabled:hover:bg-blue-600 transition-colors shadow-md disabled:cursor-not-allowed"
                            >
                                <Send size={16} className="translate-x-0.5" />
                            </button>
                        </div>
                        <div className="text-center mt-2">
                            <span className="text-[9px] font-bold text-gray-400 uppercase tracking-widest">powered by smartAI</span>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
};

export default GlobalAIChat;
