import React, { useState, useRef } from 'react';
import { TravelFormData, Budget, Pace, ItineraryResult } from './types';
import { Input, Select } from './components/Input';
import { analyzeGroupPhoto, generateItinerary } from './services/geminiService';
import { ChatAgent } from './components/ChatAgent';
import { ItineraryView } from './components/ItineraryView';
import { Upload, MapPin, Calendar, Users, Loader, Sparkles, ArrowRight, Languages } from 'lucide-react';
import { translations, Language, budgetLabels, paceLabels } from './utils/i18n';

// Default initial state
const initialForm: TravelFormData = {
  destination: '',
  dateRange: '',
  budget: Budget.STANDARD,
  pace: Pace.MODERATE,
  groupDescription: '',
  interests: '',
};

function App() {
  const [step, setStep] = useState<'landing' | 'details' | 'loading' | 'result'>('landing');
  const [formData, setFormData] = useState<TravelFormData>(initialForm);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [itinerary, setItinerary] = useState<ItineraryResult | null>(null);
  const [lang, setLang] = useState<Language>('en');
  const fileInputRef = useRef<HTMLInputElement>(null);

  const t = translations[lang];

  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAnalyzingImage(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      const base64String = (reader.result as string).split(',')[1];
      
      // Update preview
      setFormData(prev => ({ ...prev, imageBase64: reader.result as string }));

      // Call Gemini Vision
      const description = await analyzeGroupPhoto(base64String);
      setFormData(prev => ({ ...prev, groupDescription: description }));
      setAnalyzingImage(false);
    };
    reader.readAsDataURL(file);
  };

  const startPlanning = () => {
    if (formData.destination) {
      setStep('details');
    }
  };

  const handleGenerate = async () => {
    setStep('loading');
    try {
      const result = await generateItinerary(formData, lang);
      setItinerary(result);
      setStep('result');
    } catch (error) {
      alert("Failed to generate itinerary. Please try again.");
      setStep('details');
    }
  };

  const handleAgentApply = (data: Partial<TravelFormData>) => {
    setFormData(prev => ({
        ...prev,
        ...data,
        // Ensure enums are valid if returned roughly
        budget: Object.values(Budget).includes(data.budget as Budget) ? data.budget as Budget : prev.budget,
        pace: Object.values(Pace).includes(data.pace as Pace) ? data.pace as Pace : prev.pace,
    }));
  };

  const toggleLanguage = () => {
    setLang(prev => prev === 'en' ? 'zh' : 'en');
  };

  // --- RENDER STEPS ---

  if (step === 'result' && itinerary) {
    return <ItineraryView data={itinerary} formData={formData} onBack={() => setStep('details')} lang={lang} />;
  }

  if (step === 'loading') {
    return (
      <div className="min-h-screen bg-sand-50 flex flex-col items-center justify-center p-6 text-center">
        <div className="relative">
            <div className="absolute inset-0 bg-morandi-300 blur-xl opacity-20 rounded-full animate-pulse"></div>
            <Sparkles className="text-morandi-500 w-16 h-16 animate-spin-slow mb-6 relative z-10" />
        </div>
        <h2 className="text-2xl font-light text-morandi-800 mb-2">{t.loadingTitle} <span className="font-semibold">{formData.destination}</span>...</h2>
        <p className="text-morandi-500">{t.loadingSub}</p>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-sand-50 font-sans text-morandi-900 selection:bg-morandi-200">
      
      {/* Background Ambience */}
      <div className="fixed top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
         <div className="absolute top-[-10%] right-[-5%] w-[500px] h-[500px] bg-morandi-200/30 rounded-full blur-3xl" />
         <div className="absolute bottom-[-10%] left-[-10%] w-[600px] h-[600px] bg-emerald-50/50 rounded-full blur-3xl" />
      </div>

      <div className="relative z-10 max-w-4xl mx-auto min-h-screen flex flex-col">
        
        {/* Header */}
        <header className="p-8 flex items-center justify-between">
            <div className="flex items-center gap-2">
                <div className="w-8 h-8 bg-morandi-500 rounded-lg flex items-center justify-center text-white font-bold text-lg">C</div>
                <span className="font-semibold tracking-tight text-morandi-800">{t.appName}</span>
            </div>
            <button 
                onClick={toggleLanguage}
                className="flex items-center gap-2 text-sm text-morandi-600 hover:text-morandi-900 bg-white/50 px-3 py-1.5 rounded-full hover:bg-white transition-colors"
            >
                <Languages size={16} />
                {lang === 'en' ? '中文' : 'English'}
            </button>
        </header>

        {/* Main Content */}
        <main className="flex-1 flex flex-col justify-center px-6 pb-20">
            
            {/* Landing State */}
            {step === 'landing' && (
                <div className="space-y-8 animate-in slide-in-from-bottom-8 duration-700">
                    <h1 className="text-5xl md:text-7xl font-light tracking-tight text-morandi-900 leading-[1.1]">
                        {lang === 'zh' ? (
                            <>
                            遇见 <br />
                            <span className="font-serif italic text-morandi-600">下一个旅行.</span>
                            </>
                        ) : (
                            <>
                            Meet your <br />
                            <span className="font-serif italic text-morandi-600">next journey.</span>
                            </>
                        )}
                    </h1>
                    <p className="text-lg text-morandi-500 max-w-md font-light">
                        {t.landingDesc}
                    </p>

                    <div className="flex items-center gap-4 max-w-lg bg-white p-2 pl-6 rounded-full shadow-lg shadow-morandi-200/40 border border-morandi-100 transition-all hover:shadow-xl hover:border-morandi-300">
                        <MapPin className="text-morandi-400" />
                        <input 
                            type="text" 
                            name="destination"
                            value={formData.destination}
                            onChange={handleInputChange}
                            onKeyDown={(e) => e.key === 'Enter' && startPlanning()}
                            placeholder={t.placeholderDest}
                            className="flex-1 bg-transparent border-none outline-none text-morandi-800 placeholder:text-morandi-300 h-10"
                        />
                        <button 
                            onClick={startPlanning}
                            className="bg-morandi-500 hover:bg-morandi-600 text-white rounded-full p-3 transition-colors"
                        >
                            <ArrowRight size={20} />
                        </button>
                    </div>
                </div>
            )}

            {/* Form State */}
            {step === 'details' && (
                <div className="bg-white/80 backdrop-blur-sm rounded-3xl p-8 shadow-xl shadow-morandi-200/20 border border-white animate-in zoom-in-95 duration-500">
                    <div className="flex justify-between items-center mb-8">
                        <div>
                            <h2 className="text-2xl font-semibold text-morandi-800">{t.tripDetails}</h2>
                            <p className="text-morandi-500 text-sm">{t.tripDetailsSub} {formData.destination}</p>
                        </div>
                        {/* Photo Upload Area */}
                        <div className="flex items-center gap-4">
                            {formData.imageBase64 && (
                                <img src={formData.imageBase64} alt="Group" className="w-12 h-12 rounded-full object-cover border-2 border-white shadow-md" />
                            )}
                            <button 
                                onClick={() => fileInputRef.current?.click()}
                                className="flex items-center gap-2 text-sm bg-sand-100 hover:bg-sand-50 text-morandi-700 px-4 py-2 rounded-xl border border-morandi-200 transition-colors"
                            >
                                {analyzingImage ? <Loader className="animate-spin" size={16} /> : <Upload size={16} />}
                                {formData.imageBase64 ? t.changePhoto : t.uploadPhoto}
                            </button>
                            <input 
                                type="file" 
                                ref={fileInputRef} 
                                className="hidden" 
                                accept="image/*" 
                                onChange={handleImageUpload} 
                            />
                        </div>
                    </div>
                    
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        <Input 
                            label={t.labelDest}
                            name="destination" 
                            value={formData.destination} 
                            onChange={handleInputChange} 
                        />
                        
                        <div className="relative">
                           <Input 
                                label={t.labelDates} 
                                name="dateRange" 
                                placeholder={lang === 'zh' ? "例如: 12月20日 - 12月28日" : "e.g., Dec 20 - Dec 28"}
                                value={formData.dateRange} 
                                onChange={handleInputChange} 
                            />
                            <Calendar className="absolute right-3 top-9 text-morandi-400 pointer-events-none" size={16} />
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs uppercase tracking-wider font-semibold text-morandi-600 pl-1">{t.labelBudget}</label>
                            <div className="relative">
                                <select
                                name="budget"
                                value={formData.budget}
                                onChange={handleInputChange}
                                className="appearance-none w-full bg-white/60 border border-morandi-200 rounded-xl px-4 py-3 text-morandi-800 focus:outline-none focus:ring-2 focus:ring-morandi-400 focus:bg-white transition-all"
                                >
                                {Object.values(Budget).map(opt => (
                                    <option key={opt} value={opt}>{budgetLabels[lang][opt]}</option>
                                ))}
                                </select>
                            </div>
                        </div>

                        <div className="flex flex-col gap-1.5">
                            <label className="text-xs uppercase tracking-wider font-semibold text-morandi-600 pl-1">{t.labelPace}</label>
                            <div className="relative">
                                <select
                                name="pace"
                                value={formData.pace}
                                onChange={handleInputChange}
                                className="appearance-none w-full bg-white/60 border border-morandi-200 rounded-xl px-4 py-3 text-morandi-800 focus:outline-none focus:ring-2 focus:ring-morandi-400 focus:bg-white transition-all"
                                >
                                {Object.values(Pace).map(opt => (
                                    <option key={opt} value={opt}>{paceLabels[lang][opt]}</option>
                                ))}
                                </select>
                            </div>
                        </div>

                        <div className="md:col-span-2">
                             <div className="flex flex-col gap-1.5">
                                <label className="text-xs uppercase tracking-wider font-semibold text-morandi-600 pl-1 flex items-center gap-2">
                                    <Users size={12} /> {t.labelGroup}
                                </label>
                                <textarea
                                    name="groupDescription"
                                    value={formData.groupDescription}
                                    onChange={handleInputChange}
                                    placeholder={analyzingImage ? t.analyzing : t.placeholderGroup}
                                    className="bg-white/60 border border-morandi-200 rounded-xl px-4 py-3 text-morandi-800 focus:outline-none focus:ring-2 focus:ring-morandi-400 focus:bg-white transition-all h-24 resize-none placeholder:text-morandi-300"
                                />
                             </div>
                        </div>

                         <div className="md:col-span-2">
                            <Input 
                                label={t.labelInterests}
                                name="interests" 
                                placeholder={lang === 'zh' ? "例如：美食，徒步，历史，动漫" : "e.g. Foodie, Hiking, History, Anime"}
                                value={formData.interests} 
                                onChange={handleInputChange} 
                            />
                        </div>
                    </div>

                    <div className="mt-8 flex justify-end">
                        <button 
                            onClick={handleGenerate}
                            className="bg-morandi-500 hover:bg-morandi-600 text-white text-lg px-8 py-3 rounded-xl shadow-lg shadow-morandi-500/20 transition-all transform hover:scale-[1.02] flex items-center gap-2"
                        >
                            <Sparkles size={18} />
                            {t.btnGenerate}
                        </button>
                    </div>
                </div>
            )}
        </main>

        <ChatAgent onApplyData={handleAgentApply} lang={lang} />
      </div>
    </div>
  );
}

export default App;