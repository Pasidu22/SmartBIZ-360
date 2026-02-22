import React, { useState, useRef } from 'react';
import { useLanguage } from '../contexts/LanguageContext';
import { Share2, Facebook, Instagram, Send, Upload, Wand2, Copy, FileText, Download, Check, Sparkles, Image as ImageIcon, Video } from 'lucide-react';
import jsPDF from 'jspdf';
import 'jspdf-autotable';

const SocialMedia = () => {
    const { t } = useLanguage();
    const [activeTab, setActiveTab] = useState('creator'); // creator, tools
    const [generating, setGenerating] = useState(false);
    const [generatingImage, setGeneratingImage] = useState(false);

    // Content Creator State
    const [topic, setTopic] = useState('');
    const [imagePrompt, setImagePrompt] = useState('');
    const [tone, setTone] = useState('excited');
    const [caption, setCaption] = useState('');
    const [image, setImage] = useState(null);
    const [imagePreview, setImagePreview] = useState(null);
    const [copied, setCopied] = useState(false);

    // AI Image Generator (Pollinations.ai)
    const generateImage = async () => {
        if (!imagePrompt) return;
        setGeneratingImage(true);
        setImagePreview(null); // Clear previous

        // Use a free AI image generation API (Pollinations.ai)
        // Add random seed to force refresh
        const randomSeed = Math.floor(Math.random() * 1000);
        const url = `https://image.pollinations.ai/prompt/${encodeURIComponent(imagePrompt)}?seed=${randomSeed}&nologo=true`;

        // Pre-fetch/check if image loads
        const img = new Image();
        img.onload = () => {
            setImagePreview(url);
            setGeneratingImage(false);
        };
        img.onerror = () => {
            alert("Failed to generate image. Please try again.");
            setGeneratingImage(false);
        };
        img.src = url;
    };

    // Mock AI Caption Generator with Smart Templates
    const generateCaption = () => {
        if (!topic) return;
        setGenerating(true);

        // Simulate AI delay
        setTimeout(() => {
            const isSinhala = /[\u0D80-\u0DFF]/.test(topic);

            const templates = {
                sinhala: [
                    `🎉 **${topic}** දැන් ලබාගන්න! 🛍️\nඅපගේ SmartBIZ වෙතින් විශේෂ වට්ටම් සහිතව.\n📞 අමතන්න: +94 7X XXX XXXX\n📍 පිවිසෙන්න: අපගේ ප්‍රදර්ශනාගාරයට.\n#${topic.replace(/\s/g, '_')} #SmartBIZ #NewArrivals #LKA`,
                    `✨ **${topic}** - ඔබ සොයන හොඳම තේරීම! 😍\nඋසස් තත්වයෙන් යුත් භාණ්ඩ දැන්ම ඇණවුම් කරන්න.\n🚚 දිවයින පුරා බෙදාහැරීම.\n\nවැඩි විස්තර සඳහා Inbox කරන්න! 📩\n#${topic.replace(/\s/g, '')} #BestQuality #ShoppingLanka`,
                    `🔥 **${topic}** විශේෂ දීමනාව! 😱\nසීමිත තොග පමණයි! අතපසු කරගන්න එපා.\nදැන්ම ඇණවුම් කරන්න 👉 Send Message\n\n#SpecialOffer #Discount #${topic.replace(/\s/g, '')} #SmartBIZOnline`
                ],
                excited: [
                    `🔥 HUGE NEWS! ${topic} is finally here! 🚀 Don't miss out on this amazing opportunity. Shop now at SmartBIZ! #NewArrival #${topic.replace(/\s/g, '')} #SmartBIZ`,
                    `✨ Ready for something special? Introducing ${topic}! 😍 It's everything you've been waiting for. Limited stock available! 🏃‍♂️💨 #${topic.replace(/\s/g, '')}`,
                    `🎉 SURPRISE! We just launched ${topic} and it is FIRE! 🔥 Grab yours before it's gone. Link in bio! 📲`
                ],
                professional: [
                    `We are pleased to announce the arrival of ${topic}. Quality and excellence, now available at your service. Visit us today to learn more. #Business #Quality #${topic.replace(/\s/g, '')}`,
                    `Elevate your experience with ${topic}. Designed for those who appreciate premium quality. Available now at SmartBIZ.`,
                    `Now in Stock: ${topic}. Experience the difference with our latest addition. Contact us for details.`
                ],
                urgent: [
                    `⏰ LAST CHANCE! ${topic} is selling out fast! 😱 Only a few left in stock. Order NOW or regret it later! 🏃‍♀️💨 #FlashSale #${topic.replace(/\s/g, '')}`,
                    `⚠️ URGENT UPDATE: ${topic} is almost gone! 📉 Secure yours immediately. Don't wait! 🚫`,
                    `⏳ Tick tock! Time is running out to get ${topic}. Shop before the timer hits zero! 🕛`
                ]
            };

            let options = [];
            if (isSinhala) {
                options = templates.sinhala;
            } else {
                options = templates[tone] || templates.excited;
            }

            const randomCaption = options[Math.floor(Math.random() * options.length)];
            setCaption(randomCaption);
            setGenerating(false);
        }, 1500);
    };

    const handleImageUpload = (e) => {
        const file = e.target.files[0];
        if (file) {
            setImage(file);
            const reader = new FileReader();
            reader.onloadend = () => {
                setImagePreview(reader.result);
            };
            reader.readAsDataURL(file);
        }
    };

    const copyToClipboard = () => {
        navigator.clipboard.writeText(caption);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const shareToPlatform = (platform) => {
        const encodedCaption = encodeURIComponent(caption);
        let url = '';

        if (platform === 'whatsapp') {
            url = `https://wa.me/?text=${encodedCaption}`;
        } else if (platform === 'facebook') {
            url = `https://www.facebook.com/sharer/sharer.php?u=https://smartbiz.com&quote=${encodedCaption}`;
        } else if (platform === 'twitter') {
            url = `https://twitter.com/intent/tweet?text=${encodedCaption}`;
        } else if (platform === 'instagram') {
            url = `https://www.instagram.com/`; // No direct share intent for web, open home
        } else if (platform === 'tiktok') {
            url = `https://www.tiktok.com/upload`; // Direct upload page
        }

        if (url) {
            copyToClipboard(); // Auto-copy text for user convenience
            window.open(url, '_blank', 'width=600,height=400');
        }
    };

    const generateCatalog = async () => {
        setGenerating(true);
        try {
            const products = await window.api.getProducts();
            const availableProducts = products.filter(p => p.stock > 0);

            const doc = new jsPDF();

            // Header
            doc.setFontSize(22);
            doc.setTextColor(41, 128, 185); // Blue
            doc.text("Product Catalog", 105, 20, null, null, "center");

            doc.setFontSize(12);
            doc.setTextColor(100);
            doc.text(`Generated on: ${new Date().toLocaleDateString()}`, 105, 30, null, null, "center");
            doc.text("Contact us to order!", 105, 36, null, null, "center");

            // Table
            const tableColumn = ["Product Name", "Price (LKR)", "Status"];
            const tableRows = [];

            availableProducts.forEach(product => {
                const productData = [
                    product.name,
                    `Rs. ${parseFloat(product.price).toFixed(2)}`,
                    "In Stock"
                ];
                tableRows.push(productData);
            });

            doc.autoTable({
                head: [tableColumn],
                body: tableRows,
                startY: 45,
                theme: 'striped',
                headStyles: { fillColor: [41, 128, 185] },
                styles: { fontSize: 12, cellPadding: 3 },
            });

            // Footer
            const pageCount = doc.internal.getNumberOfPages();
            for (let i = 1; i <= pageCount; i++) {
                doc.setPage(i);
                doc.setFontSize(10);
                doc.text(`Page ${i} of ${pageCount}`, 190, 285, null, null, "right");
                doc.text("SmartBIZ 360", 20, 285);
            }

            doc.save(`Product_Catalog_${new Date().toISOString().split('T')[0]}.pdf`);

        } catch (error) {
            console.error("Error generating catalog:", error);
            alert("Failed to generate catalog. Please try again.");
        } finally {
            setGenerating(false);
        }
    };

    return (
        <div className="h-full overflow-y-auto bg-gray-50 scrollbar-thin scrollbar-thumb-gray-200">
            {/* Inner Content Wrapper - Relative to contain overlay and min-h-full to expand with content */}
            <div className="min-h-full p-6 relative">

                <div className="flex justify-between items-center mb-6">
                    <div>
                        <h1 className="text-2xl font-bold text-gray-800">{t('socialMedia') || 'Social Media Manager'}</h1>
                        <p className="text-gray-500 text-sm">Create, Optimize & Share content in seconds</p>
                    </div>
                    <div className="flex bg-white rounded-lg p-1 shadow-sm border border-gray-200">
                        <button
                            onClick={() => setActiveTab('creator')}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'creator' ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                        >
                            Content Creator
                        </button>
                        <button
                            onClick={() => setActiveTab('tools')}
                            className={`px-4 py-2 rounded-md text-sm font-medium transition-all ${activeTab === 'tools' ? 'bg-blue-100 text-blue-700' : 'text-gray-600 hover:bg-gray-50'}`}
                        >
                            Tools & Catalog
                        </button>
                    </div>
                </div>

                {activeTab === 'creator' && (
                    <div className="flex flex-col lg:flex-row gap-6 pb-6">
                        {/* Left: Input & AI */}
                        <div className="flex-1 bg-white p-6 rounded-xl shadow-sm border border-gray-100 h-fit space-y-8">

                            {/* 1. AI Image Generator */}
                            <div>
                                <div className="flex items-center gap-2 mb-3">
                                    <div className="p-1.5 bg-purple-100 rounded-lg text-purple-600">
                                        <Sparkles size={18} />
                                    </div>
                                    <h3 className="font-bold text-gray-800">1. AI Image Generator</h3>
                                </div>

                                <div className="mb-4">
                                    <label className="block text-sm font-semibold text-gray-700 mb-2">Describe image to generate</label>
                                    <div className="flex gap-2">
                                        <input
                                            type="text"
                                            value={imagePrompt}
                                            onChange={(e) => setImagePrompt(e.target.value)}
                                            placeholder="e.g., Luxury watch on a wooden table, dark background"
                                            className="flex-1 p-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-purple-500 outline-none"
                                            onKeyDown={(e) => e.key === 'Enter' && generateImage()}
                                        />
                                        <button
                                            onClick={generateImage}
                                            disabled={generatingImage || !imagePrompt}
                                            className="px-6 py-2 bg-purple-600 text-white font-bold rounded-lg hover:bg-purple-700 transition-colors disabled:opacity-50 flex items-center gap-2"
                                        >
                                            {generatingImage ? <div className="w-4 h-4 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> : <Sparkles size={18} />}
                                            Generate
                                        </button>
                                    </div>
                                    <p className="text-xs text-gray-400 mt-1">Powered by AI. Enter English description for best results.</p>
                                </div>
                            </div>

                            <div className="h-[1px] bg-gray-100 w-full"></div>

                            {/* 2. Caption Generator */}
                            <div>
                                <div className="flex items-center gap-2 mb-3">
                                    <div className="p-1.5 bg-blue-100 rounded-lg text-blue-600">
                                        <Wand2 size={18} />
                                    </div>
                                    <h3 className="font-bold text-gray-800">2. AI Caption Writer</h3>
                                </div>

                                <div className="mb-4">
                                    <label className="block text-sm font-semibold text-gray-700 mb-2">What is this post about? (English or Sinhala)</label>
                                    <input
                                        type="text"
                                        value={topic}
                                        onChange={(e) => setTopic(e.target.value)}
                                        placeholder="e.g., Summer Sale or අවුරුදු සෙල්"
                                        className="w-full p-3 border border-gray-200 rounded-lg focus:ring-2 focus:ring-blue-500 outline-none"
                                    />
                                </div>

                                <div className="mb-4">
                                    <label className="block text-sm font-semibold text-gray-700 mb-2">Select Tone</label>
                                    <div className="flex gap-2">
                                        {['excited', 'professional', 'urgent'].map(type => (
                                            <button
                                                key={type}
                                                onClick={() => setTone(type)}
                                                className={`flex-1 py-2 px-3 rounded-lg border capitalize text-sm transition-all ${tone === type ? 'bg-blue-50 border-blue-500 text-blue-700 font-bold' : 'border-gray-200 text-gray-600 hover:bg-gray-50'}`}
                                            >
                                                {type}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                <button
                                    onClick={generateCaption}
                                    disabled={generating || !topic}
                                    className="w-full py-3 bg-gradient-to-r from-blue-600 to-indigo-600 text-white font-bold rounded-xl shadow-lg hover:shadow-blue-200 hover:scale-[1.02] active:scale-[0.98] transition-all flex items-center justify-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
                                >
                                    {generating ? (
                                        <><div className="w-5 h-5 border-2 border-white/30 border-t-white rounded-full animate-spin"></div> Writing Magic...</>
                                    ) : (
                                        <><Wand2 size={20} /> Generate Caption</>
                                    )}
                                </button>
                            </div>

                            <div className="h-[1px] bg-gray-100 w-full"></div>

                            {/* 3. Upload (Fallback) */}
                            <div>
                                <div className="flex items-center gap-2 mb-3">
                                    <div className="p-1.5 bg-gray-100 rounded-lg text-gray-600">
                                        <Upload size={18} />
                                    </div>
                                    <h3 className="font-bold text-gray-800">3. Upload Predesigned Post</h3>
                                </div>
                                <div className="relative border-2 border-dashed border-gray-300 rounded-xl p-6 text-center hover:bg-gray-50 transition-colors group cursor-pointer">
                                    <input
                                        type="file"
                                        accept="image/*"
                                        onChange={handleImageUpload}
                                        className="absolute inset-0 w-full h-full opacity-0 cursor-pointer"
                                    />
                                    <div className="flex flex-col items-center gap-2 text-gray-400 group-hover:text-blue-500 transition-colors">
                                        <Upload size={24} />
                                        <span className="text-xs font-medium">Click to upload design manually</span>
                                    </div>
                                </div>
                            </div>
                        </div>

                        {/* Right: Preview & Share */}
                        <div className="flex-1 space-y-6">
                            {/* Simulation Preview Card */}
                            <div className="bg-white rounded-xl shadow-sm border border-gray-100 overflow-hidden max-w-md mx-auto w-full sticky top-6">
                                <div className="p-3 border-b border-gray-100 flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-full bg-gradient-to-tr from-yellow-400 to-pink-600"></div>
                                    <span className="font-semibold text-sm">SmartBIZ 360</span>
                                </div>

                                <div className="aspect-square bg-gray-100 flex items-center justify-center overflow-hidden relative group">
                                    {imagePreview ? (
                                        <>
                                            <img src={imagePreview} alt="Post" className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-105" />
                                            {/* Download Button overlay */}
                                            <a
                                                href={imagePreview}
                                                download="ai_generated_post.jpg"
                                                target="_blank"
                                                rel="noreferrer"
                                                className="absolute bottom-4 right-4 p-2 bg-white/90 rounded-full shadow-lg opacity-0 group-hover:opacity-100 transition-opacity hover:bg-white text-gray-800"
                                                title="Download Image"
                                            >
                                                <Download size={20} />
                                            </a>
                                        </>
                                    ) : (
                                        <div className="text-gray-300 flex flex-col items-center animate-pulse">
                                            <ImageIcon size={48} className="mb-2" />
                                            <span className="text-sm">Image Preview</span>
                                        </div>
                                    )}
                                    {generatingImage && (
                                        <div className="absolute inset-0 bg-black/50 flex flex-col items-center justify-center text-white backdrop-blur-sm">
                                            <div className="w-10 h-10 border-4 border-white/30 border-t-white rounded-full animate-spin mb-2"></div>
                                            <span className="font-bold text-sm">Generating AI Art...</span>
                                        </div>
                                    )}
                                </div>

                                <div className="p-4">
                                    <textarea
                                        value={caption}
                                        onChange={(e) => setCaption(e.target.value)}
                                        placeholder="Your AI generated caption will appear here..."
                                        className="w-full h-24 p-2 text-sm text-gray-700 resize-none border-none outline-none focus:ring-0 bg-transparent"
                                    />
                                    <div className="mt-2 flex justify-between items-center pt-2 border-t border-gray-50">
                                        <span className="text-xs text-blue-500 font-medium flex items-center gap-1">
                                            <Sparkles size={12} /> AI Powered
                                        </span>
                                        <button
                                            onClick={copyToClipboard}
                                            className="text-xs flex items-center gap-1 text-gray-500 hover:text-blue-600"
                                        >
                                            {copied ? <Check size={14} className="text-green-500" /> : <Copy size={14} />} {copied ? 'Copied' : 'Copy Text'}
                                        </button>
                                    </div>
                                </div>
                            </div>

                            {/* Share Actions */}
                            <div className="bg-white p-6 rounded-xl shadow-sm border border-gray-100 sticky top-[500px]">
                                <h3 className="font-bold text-gray-800 mb-4 flex items-center gap-2">
                                    <Send size={18} className="text-blue-600" /> Smart Share Broadcast
                                </h3>
                                <p className="text-xs text-gray-500 mb-4">Clicking buttons will auto-copy text and open the app.</p>

                                <div className="grid grid-cols-2 gap-3">
                                    <button
                                        onClick={() => shareToPlatform('whatsapp')}
                                        className="p-3 bg-green-50 text-green-700 rounded-lg hover:bg-green-100 flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        disabled={!caption && !imagePreview}
                                    >
                                        <div className="w-8 h-8 bg-green-500 text-white rounded-full flex items-center justify-center">
                                            <Send size={16} />
                                        </div>
                                        WhatsApp
                                    </button>
                                    <button
                                        onClick={() => shareToPlatform('facebook')}
                                        className="p-3 bg-blue-50 text-blue-700 rounded-lg hover:bg-blue-100 flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        disabled={!caption && !imagePreview}
                                    >
                                        <div className="w-8 h-8 bg-blue-600 text-white rounded-full flex items-center justify-center">
                                            <Facebook size={18} />
                                        </div>
                                        Facebook
                                    </button>
                                    <button
                                        onClick={() => shareToPlatform('instagram')}
                                        className="p-3 bg-pink-50 text-pink-700 rounded-lg hover:bg-pink-100 flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        disabled={!caption && !imagePreview}
                                    >
                                        <div className="w-8 h-8 bg-pink-600 text-white rounded-full flex items-center justify-center">
                                            <Instagram size={18} />
                                        </div>
                                        Instagram
                                    </button>
                                    <button
                                        onClick={() => shareToPlatform('tiktok')}
                                        className="p-3 bg-gray-100 text-black rounded-lg hover:bg-gray-200 flex items-center justify-center gap-2 font-semibold transition-colors disabled:opacity-50 disabled:cursor-not-allowed"
                                        disabled={!caption && !imagePreview}
                                    >
                                        <div className="w-8 h-8 bg-black text-white rounded-full flex items-center justify-center">
                                            <Video size={18} />
                                        </div>
                                        TikTok
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {activeTab === 'tools' && (
                    <div className="flex items-center justify-center p-12">
                        <div className="bg-gray-50 p-12 rounded-xl border border-dashed border-gray-300 flex flex-col items-center justify-center text-center opacity-70 max-w-lg w-full">
                            <div className="mb-6 w-16 h-16 bg-gray-200 text-gray-400 rounded-2xl flex items-center justify-center">
                                <Share2 size={32} />
                            </div>
                            <h3 className="text-xl font-bold text-gray-500 mb-2">More Tools Coming Soon</h3>
                            <p className="text-gray-400">Campaign Manager, Analytics & Catalog Generator</p>
                        </div>
                    </div>
                )}

                {/* Development Mode Overlay */}
                {/* Fixed positioning relative to the inner content wrapper (absolute inset-0) */}
                <div className="absolute inset-0 bg-white/40 z-50 flex flex-col items-center justify-center text-center p-6 h-full">
                    <div className="sticky top-1/2 -translate-y-1/2">
                        <div className="bg-white/90 p-8 rounded-2xl shadow-2xl border border-gray-100 max-w-md animate-in fade-in zoom-in duration-300 backdrop-blur-sm">
                            <div className="w-16 h-16 bg-blue-100 text-blue-600 rounded-full flex items-center justify-center mx-auto mb-6">
                                <Sparkles size={32} />
                            </div>
                            <h2 className="text-2xl font-bold text-gray-800 mb-2">Coming Soon! 🚀</h2>
                            <p className="text-gray-500 mb-6">
                                We are currently building this powerful Social Media Manager to help you grow your business. Stay tuned for updates!
                            </p>
                            <div className="flex items-center justify-center gap-2 text-sm font-medium text-blue-600 bg-blue-50 py-2 px-4 rounded-full">
                                <div className="w-2 h-2 bg-blue-600 rounded-full animate-pulse"></div>
                                Under Active Development
                            </div>
                        </div>
                    </div>
                </div>

            </div>
        </div>
    );
};

export default SocialMedia;
