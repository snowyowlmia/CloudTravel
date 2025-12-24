import React, { useState, useRef, useEffect } from 'react';
import { TravelFormData, Budget, Pace, ItineraryResult, TripType } from './types';
import { Input, Select } from './components/Input';
import { analyzeGroupPhoto, generateItinerary, extractPlanFromImage } from './services/geminiService';
import { ChatAgent } from './components/ChatAgent';
import { ItineraryView } from './components/ItineraryView';
import { decodeStateFromUrl } from './utils/shareUtils';
import { Upload, MapPin, Calendar, Users, Loader, Sparkles, ArrowRight, Languages, ReceiptText, Check, Cloud, Plane, User, Heart, Baby, CheckCircle2, ImagePlus } from 'lucide-react';
import { translations, Language, budgetLabels, paceLabels } from './utils/i18n';

// Default initial state
const initialForm: TravelFormData = {
  destination: '',
  dateRange: '',
  budget: Budget.STANDARD,
  pace: Pace.MODERATE,
  groupDescription: '',
  interests: '',
  tripType: undefined,
  hasPets: false
};

function App() {
  const [step, setStep] = useState<'landing' | 'tripType' | 'details' | 'loading' | 'result'>('landing');
  const [formData, setFormData] = useState<TravelFormData>(initialForm);
  const [analyzingImage, setAnalyzingImage] = useState(false);
  const [analyzingPlan, setAnalyzingPlan] = useState(false);
  const [planUploaded, setPlanUploaded] = useState(false);
  const [itinerary, setItinerary] = useState<ItineraryResult | null>(null);
  const [lang, setLang] = useState<Language>('zh');
  const [loadingMsgIdx, setLoadingMsgIdx] = useState(0);
  
  const fileInputRef = useRef<HTMLInputElement>(null);
  const planInputRef = useRef<HTMLInputElement>(null);
  const tripTypeFileInputRef = useRef<HTMLInputElement>(null); // Dedicated ref for the Trip Type step

  const t = translations[lang];

  // Check for shared URL on mount
  useEffect(() => {
    const sharedData = decodeStateFromUrl();
    if (sharedData) {
      setFormData(sharedData.formData);
      setItinerary(sharedData.itinerary);
      setStep('result');
      // Detect language from shared destination if possible, or default to zh/en
      if (sharedData.itinerary.destination) {
         // simple heuristic or just keep current default
      }
    }
  }, []);

  // Rotate loading messages
  useEffect(() => {
    let interval: any;
    if (step === 'loading') {
        interval = setInterval(() => {
            setLoadingMsgIdx((prev) => (prev + 1) % t.loadingMessages.length);
        }, 2000);
    } else {
        setLoadingMsgIdx(0);
    }
    return () => clearInterval(interval);
  }, [step, t.loadingMessages.length]);


  const handleInputChange = (e: React.ChangeEvent<HTMLInputElement | HTMLSelectElement | HTMLTextAreaElement>) => {
    const { name, value } = e.target;
    setFormData(prev => ({ ...prev, [name]: value }));
  };

  const handleTripTypeSelect = (type: TripType) => {
    setFormData(prev => ({ ...prev, tripType: type }));
  };

  const handlePetsToggle = (val: boolean) => {
    setFormData(prev => ({ ...prev, hasPets: val }));
  };

  const handleImageUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setAnalyzingImage(true);
    const reader = new FileReader();
    reader.onloadend = async () => {
      setFormData(prev => ({ ...prev, imageBase64: reader.result as string }));
      const base64String = (reader.result as string).split(',')[1];
      const description = await analyzeGroupPhoto(base64String);
      setFormData(prev => ({ ...prev, groupDescription: description }));
      setAnalyzingImage(false);
    };
    reader.readAsDataURL(file);
  };

  const handlePlanUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
      const file = e.target.files?.[0];
      if (!file) return;
  
      setAnalyzingPlan(true);
      const reader = new FileReader();
      reader.onloadend = async () => {
        const base64String = (reader.result as string).split(',')[1];
        
        const extracted = await extractPlanFromImage(base64String);
        
        setFormData(prev => ({ 
            ...prev, 
            destination: extracted.destination || prev.destination,
            dateRange: extracted.dateRange || prev.dateRange,
            interests: (prev.interests ? prev.interests + ". " : "") + (extracted.bookingNotes || "")
        }));
        
        setAnalyzingPlan(false);
        setPlanUploaded(true);
        setTimeout(() => setPlanUploaded(false), 3000);
      };
      reader.readAsDataURL(file);
  };

  const goToTripType = () => {
    if (formData.destination) {
      setStep('tripType');
    }
  };

  const goToDetails = () => {
      // Auto-fill group description if empty based on trip type
      if (!formData.groupDescription && formData.tripType) {
          let desc = formData.tripType as string;
          if (formData.hasPets) desc += " with pets";
          setFormData(prev => ({ ...prev, groupDescription: desc }));
      }
      setStep('details');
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
      <div className="min-h-screen bg-sand-50 flex flex-col items-center justify-center p-6 text-center overflow-hidden">
        {/* Animated Background (Blue/Cyan) */}
        <div className="fixed top-0 left-0 w-full h-full pointer-events-none z-0">
             <div className="absolute top-[20%] left-[20%] w-[400px] h-[400px] bg-cosmos-300/30 rounded-full blur-[100px] animate-pulse"></div>
             <div className="absolute bottom-[20%] right-[20%] w-[300px] h-[300px] bg-blue-400/30 rounded-full blur-[100px] animate-bounce delay-1000"></div>
        </div>

        <div className="relative z-10 bg-white/20 backdrop-blur-xl p-12 rounded-3xl border border-white/40 shadow-2xl max-w-lg w-full">
            <Sparkles className="text-cosmos-500 w-16 h-16 animate-spin-slow mb-6 mx-auto" />
            <h2 className="text-2xl font-light text-cosmos-900 mb-4">{t.loadingTitle} <span className="font-semibold">{formData.destination}</span>...</h2>
            
            <div className="h-12 flex items-center justify-center">
                 <p className="text-cosmos-600 font-medium animate-in fade-in slide-in-from-bottom-2 duration-500 key={loadingMsgIdx}">
                     {t.loadingMessages[loadingMsgIdx]}
                 </p>
            </div>

            {/* Simple progress bar visual */}
            <div className="w-full h-1 bg-cosmos-100 rounded-full mt-6 overflow-hidden">
                <div className="h-full bg-cosmos-400 w-1/3 animate-[translateX_3s_ease-in-out_infinite] rounded-full relative">
                    <div className="absolute top-0 right-0 w-4 h-full bg-white/50 blur-[2px]"></div>
                </div>
            </div>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-sand-50 font-sans text-cosmos-900 selection:bg-cosmos-200 overflow-x-hidden">
      
      {/* "Little Universe" Transparent Blue Ambience */}
      <div className="fixed top-0 left-0 w-full h-full overflow-hidden pointer-events-none z-0">
         {/* Top Right Cyan/Blue */}
         <div className="absolute top-[-20%] right-[-10%] w-[800px] h-[800px] bg-gradient-to-br from-cosmos-200/40 to-blue-200/40 rounded-full blur-[120px]" />
         {/* Bottom Left Blue/Purple */}
         <div className="absolute bottom-[-10%] left-[-20%] w-[900px] h-[900px] bg-gradient-to-tr from-sky-200/50 to-indigo-100/40 rounded-full blur-[120px]" />
         {/* Center Light */}
         <div className="absolute top-[40%] left-[30%] w-[300px] h-[300px] bg-white/40 rounded-full blur-[80px]" />
      </div>

      <div className="relative z-10 max-w-7xl mx-auto min-h-screen flex flex-col">
        
        {/* Header */}
        <header className="p-8 flex items-center justify-between">
            <div className="flex items-center gap-3 cursor-pointer group" onClick={() => setStep('landing')}>
                {/* Cloud + Plane Icon Design */}
                <div className="relative w-10 h-10 flex items-center justify-center">
                    <Cloud className="text-cosmos-500 w-10 h-10 fill-cosmos-50 stroke-cosmos-500 absolute" strokeWidth={1.5} />
                    <Plane className="text-cosmos-600 w-5 h-5 absolute -bottom-1 -right-1 transform -rotate-12 group-hover:translate-x-1 group-hover:-translate-y-1 transition-transform" fill="currentColor" strokeWidth={0} />
                </div>
                <span className="font-bold tracking-tight text-cosmos-800 text-lg">{t.appName}</span>
            </div>
            <button 
                onClick={toggleLanguage}
                className="flex items-center gap-2 text-sm text-cosmos-700 hover:text-cosmos-900 bg-white/30 backdrop-blur-md px-4 py-2 rounded-full border border-white/40 shadow-sm hover:bg-white/50 transition-all"
            >
                <Languages size={16} />
                {lang === 'en' ? '中文' : 'English'}
            </button>
        </header>

        {/* Main Content */}
        <main className="flex-1 flex flex-col justify-center px-6 pb-20">
            
            {/* 1. Landing State */}
            {step === 'landing' && (
                <div className="space-y-10 animate-in slide-in-from-bottom-8 duration-700 text-center md:text-left max-w-4xl mx-auto md:mx-0">
                    <h1 className="text-6xl md:text-8xl font-light tracking-tight text-cosmos-900 leading-[1] drop-shadow-sm">
                        {lang === 'zh' ? (
                            <>
                            遇见 <br />
                            <span className="font-serif italic text-cosmos-500/90">下一个旅行.</span>
                            </>
                        ) : (
                            <>
                            Meet your <br />
                            <span className="font-serif italic text-cosmos-500/90">next journey.</span>
                            </>
                        )}
                    </h1>
                    <p className="text-xl text-cosmos-600/80 max-w-lg font-light leading-relaxed mx-auto md:mx-0">
                        {t.landingDesc}
                    </p>

                    <div className="flex items-center gap-4 max-w-lg bg-white/40 backdrop-blur-xl p-2 pl-6 rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-white/40 transition-all hover:shadow-[0_8px_30px_rgb(0,0,0,0.08)] hover:scale-[1.01] mx-auto md:mx-0 group focus-within:bg-white/60">
                        <MapPin className="text-cosmos-400 group-focus-within:text-cosmos-500 transition-colors" />
                        <input 
                            type="text" 
                            name="destination"
                            value={formData.destination}
                            onChange={handleInputChange}
                            onKeyDown={(e) => e.key === 'Enter' && goToTripType()}
                            placeholder={t.placeholderDest}
                            className="flex-1 bg-transparent border-none outline-none text-cosmos-800 placeholder:text-cosmos-400 h-12 text-lg"
                        />
                        <button 
                            onClick={goToTripType}
                            className="bg-cosmos-500 hover:bg-cosmos-600 text-white rounded-full p-4 transition-colors shadow-lg shadow-cosmos-500/30"
                        >
                            <ArrowRight size={20} />
                        </button>
                    </div>
                </div>
            )}

            {/* 2. Trip Type Selection State (New) */}
            {step === 'tripType' && (
                <div className="w-full max-w-4xl mx-auto animate-in fade-in slide-in-from-bottom-6 duration-500">
                    {/* Progress Bar (25%) */}
                    <div className="h-1 bg-cosmos-100 rounded-full mb-12 overflow-hidden max-w-md mx-auto">
                        <div className="h-full bg-cosmos-600 w-1/4 rounded-full"></div>
                    </div>

                    <h2 className="text-3xl md:text-4xl font-bold text-center text-cosmos-900 mb-2">{t.tripTypeTitle}</h2>
                    <p className="text-center text-cosmos-500 mb-10">{t.tripTypeSelectOne}</p>

                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-8">
                        {[
                            { id: 'Solo', icon: User, label: t.tripTypeSolo },
                            { id: 'Partner', icon: Heart, label: t.tripTypePartner },
                            { id: 'Friends', icon: Users, label: t.tripTypeFriends },
                            { id: 'Family', icon: Baby, label: t.tripTypeFamily },
                        ].map((type) => {
                            const isSelected = formData.tripType === type.id;
                            const Icon = type.icon;
                            return (
                                <button
                                    key={type.id}
                                    onClick={() => handleTripTypeSelect(type.id as TripType)}
                                    className={`relative p-6 rounded-2xl border-2 transition-all duration-300 flex flex-col items-start justify-between min-h-[160px] group ${
                                        isSelected 
                                        ? 'border-cosmos-600 bg-cosmos-600 text-white shadow-lg shadow-cosmos-500/20' 
                                        : 'border-cosmos-200 bg-white/60 hover:border-cosmos-400 hover:bg-white text-cosmos-800'
                                    }`}
                                >
                                    <Icon size={28} className={isSelected ? 'text-white' : 'text-cosmos-600'} />
                                    <span className="font-semibold text-lg mt-4">{type.label}</span>
                                    {isSelected && (
                                        <div className="absolute top-4 right-4">
                                            <CheckCircle2 size={20} className="text-white" />
                                        </div>
                                    )}
                                </button>
                            );
                        })}
                    </div>

                    {/* NEW: Early Cloud Travel Photo Upload Section */}
                    <div className="mb-10 w-full max-w-lg mx-auto">
                        <input type="file" ref={tripTypeFileInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} />
                        <div 
                            onClick={() => tripTypeFileInputRef.current?.click()}
                            className="bg-white/40 hover:bg-white/70 border-2 border-dashed border-cosmos-300 hover:border-cosmos-500 rounded-2xl p-4 md:p-6 cursor-pointer transition-all group relative overflow-hidden flex items-center gap-4"
                        >
                             <div className="bg-cosmos-100 p-3 rounded-full text-cosmos-600 group-hover:bg-cosmos-600 group-hover:text-white transition-colors shrink-0">
                                 {analyzingImage ? <Loader size={24} className="animate-spin" /> : formData.imageBase64 ? <Check size={24} /> : <ImagePlus size={24} />}
                             </div>
                             
                             <div className="flex-1 text-left">
                                 <h3 className="font-semibold text-cosmos-900 group-hover:text-cosmos-600 transition-colors">
                                     {formData.imageBase64 ? t.changePhoto : t.tripTypeUploadTitle}
                                 </h3>
                                 <p className="text-sm text-cosmos-500 leading-tight mt-1">
                                     {formData.imageBase64 ? t.goodStart : t.tripTypeUploadDesc}
                                 </p>
                             </div>

                             {formData.imageBase64 && (
                                 <div className="w-12 h-12 rounded-lg overflow-hidden border border-white shadow-sm shrink-0">
                                     <img src={formData.imageBase64} className="w-full h-full object-cover" />
                                 </div>
                             )}
                        </div>
                    </div>

                    <div className="flex flex-col items-center gap-6">
                        <p className="text-cosmos-700 font-medium">{t.tripTypePets}</p>
                        <div className="flex bg-white/50 p-1.5 rounded-full border border-cosmos-200 shadow-sm">
                            <button 
                                onClick={() => handlePetsToggle(true)}
                                className={`px-8 py-2 rounded-full text-sm font-semibold transition-all ${
                                    formData.hasPets 
                                    ? 'bg-cosmos-600 text-white shadow-sm' 
                                    : 'text-cosmos-600 hover:bg-white/50'
                                }`}
                            >
                                {t.yes}
                            </button>
                            <button 
                                onClick={() => handlePetsToggle(false)}
                                className={`px-8 py-2 rounded-full text-sm font-semibold transition-all ${
                                    !formData.hasPets 
                                    ? 'bg-cosmos-600 text-white shadow-sm' 
                                    : 'text-cosmos-600 hover:bg-white/50'
                                }`}
                            >
                                {t.no}
                            </button>
                        </div>
                    </div>

                    <div className="flex justify-between items-center mt-12 max-w-lg mx-auto w-full">
                        <button 
                            onClick={() => setStep('landing')}
                            className="text-cosmos-500 hover:text-cosmos-700 font-medium px-4 py-2 hover:bg-white/40 rounded-lg transition-colors"
                        >
                            {t.back}
                        </button>
                        <button 
                            onClick={goToDetails}
                            disabled={!formData.tripType}
                            className={`px-8 py-3 rounded-full font-bold text-white transition-all transform ${
                                formData.tripType 
                                ? 'bg-cosmos-900 hover:bg-cosmos-800 shadow-lg hover:scale-105' 
                                : 'bg-cosmos-300 cursor-not-allowed'
                            }`}
                        >
                            {t.next}
                        </button>
                    </div>
                </div>
            )}

            {/* 3. Form State */}
            {step === 'details' && (
                <div className="flex flex-col md:flex-row gap-8 items-center md:items-start max-w-6xl mx-auto w-full">
                    {/* Left Column */}
                    <div className="w-full md:w-1/3 pt-4 md:pt-10 text-center md:text-left space-y-6 animate-in slide-in-from-left-8 duration-700">
                        <button onClick={() => setStep('tripType')} className="mb-4 text-cosmos-400 hover:text-cosmos-600 flex items-center gap-1 text-sm font-medium transition-colors md:hidden mx-auto">
                            ← {t.back}
                        </button>
                        
                        <h2 className="text-4xl md:text-6xl font-bold text-cosmos-900 tracking-tight leading-tight">{t.tripDetails}</h2>
                        <div className="space-y-2">
                             <p className="text-cosmos-500 text-lg font-medium uppercase tracking-widest text-xs">Destination</p>
                             <p className="text-3xl text-cosmos-800 font-serif italic">{formData.destination}</p>
                        </div>
                        
                        <div className="hidden md:block mt-12 space-y-6 pt-8 border-t border-cosmos-200/50">
                             <div className="flex items-center gap-4 text-cosmos-600 text-sm">
                                 <div className="w-10 h-10 rounded-full bg-white/50 flex items-center justify-center shadow-sm text-cosmos-500"><Sparkles size={18}/></div>
                                 <span>AI-Powered Personalization</span>
                             </div>
                             <div className="flex items-center gap-4 text-cosmos-600 text-sm">
                                 <div className="w-10 h-10 rounded-full bg-white/50 flex items-center justify-center shadow-sm text-cosmos-500"><MapPin size={18}/></div>
                                 <span>Smart Route Optimization</span>
                             </div>
                        </div>

                         <button onClick={() => setStep('tripType')} className="mt-8 text-cosmos-400 hover:text-cosmos-600 flex items-center gap-1 text-sm font-medium transition-colors hidden md:flex">
                            ← {t.back}
                        </button>
                    </div>

                    {/* Right Column: Glassmorphism Form */}
                    <div className="w-full md:w-2/3">
                        <div className="bg-white/30 backdrop-blur-2xl rounded-[2.5rem] p-8 md:p-10 shadow-[0_8px_32px_0_rgba(31,38,135,0.05)] border border-white/40 relative overflow-hidden animate-in zoom-in-95 duration-500">
                            {/* Decorative glare */}
                            <div className="absolute -top-20 -right-20 w-64 h-64 bg-white/10 rounded-full blur-3xl pointer-events-none"></div>

                            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-10 gap-6">
                                <div className="md:hidden">
                                     <p className="text-cosmos-600 text-base mt-1">{t.tripDetailsSub} <span className="font-semibold text-cosmos-800">{formData.destination}</span></p>
                                </div>
                                
                                <div className="flex gap-3 w-full md:w-auto">
                                    <button 
                                        onClick={() => planInputRef.current?.click()}
                                        disabled={analyzingPlan}
                                        className={`flex-1 md:flex-none flex items-center justify-center gap-2 text-xs font-medium px-4 py-3 rounded-xl border transition-all ${
                                            planUploaded 
                                            ? "bg-green-500/10 text-green-700 border-green-500/20" 
                                            : "bg-white/40 hover:bg-white/60 text-cosmos-700 border-white/50"
                                        }`}
                                    >
                                        {analyzingPlan ? <Loader className="animate-spin" size={14} /> : planUploaded ? <Check size={14} /> : <ReceiptText size={14} />}
                                        {analyzingPlan ? t.analyzingPlan : t.uploadPlan}
                                    </button>
                                    <input type="file" ref={planInputRef} className="hidden" accept="image/*" onChange={handlePlanUpload} />

                                    <button 
                                        onClick={() => fileInputRef.current?.click()}
                                        className="flex-1 md:flex-none flex items-center justify-center gap-2 text-xs font-medium bg-white/40 hover:bg-white/60 text-cosmos-700 px-4 py-3 rounded-xl border border-white/50 transition-colors"
                                    >
                                        {analyzingImage ? <Loader className="animate-spin" size={14} /> : formData.imageBase64 ? <img src={formData.imageBase64} className="w-4 h-4 rounded-full object-cover" /> : <Upload size={14} />}
                                        {formData.imageBase64 ? t.changePhoto : t.uploadPhoto}
                                    </button>
                                    <input type="file" ref={fileInputRef} className="hidden" accept="image/*" onChange={handleImageUpload} />
                                </div>
                            </div>
                            
                            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                                <Input 
                                    label={t.labelDest}
                                    name="destination" 
                                    value={formData.destination} 
                                    onChange={handleInputChange} 
                                    className="bg-white/40 border-white/40 focus:bg-white/70"
                                />
                                
                                <div className="relative">
                                <Input 
                                        label={t.labelDates} 
                                        name="dateRange" 
                                        placeholder={lang === 'zh' ? "例如: 12月20日 - 12月28日" : "e.g., Dec 20 - Dec 28"}
                                        value={formData.dateRange} 
                                        onChange={handleInputChange} 
                                        className="bg-white/40 border-white/40 focus:bg-white/70"
                                    />
                                    <Calendar className="absolute right-4 top-[2.4rem] text-cosmos-400 pointer-events-none" size={18} />
                                </div>

                                <Select 
                                    label={t.labelBudget}
                                    name="budget"
                                    value={formData.budget}
                                    onChange={handleInputChange}
                                    options={Object.values(Budget)}
                                    className="bg-white/40 border-white/40 focus:bg-white/70"
                                />

                                <Select 
                                    label={t.labelPace}
                                    name="pace"
                                    value={formData.pace}
                                    onChange={handleInputChange}
                                    options={Object.values(Pace)}
                                    className="bg-white/40 border-white/40 focus:bg-white/70"
                                />

                                <div className="md:col-span-2">
                                    <div className="flex flex-col gap-2">
                                        <label className="text-xs uppercase tracking-wider font-bold text-cosmos-500/80 pl-1 flex items-center gap-2">
                                            <Users size={14} /> {t.labelGroup}
                                        </label>
                                        <textarea
                                            name="groupDescription"
                                            value={formData.groupDescription}
                                            onChange={handleInputChange}
                                            placeholder={analyzingImage ? t.analyzing : t.placeholderGroup}
                                            className="bg-white/40 border border-white/40 rounded-xl px-5 py-4 text-cosmos-800 focus:outline-none focus:ring-2 focus:ring-cosmos-400/50 focus:bg-white/70 transition-all h-24 resize-none placeholder:text-cosmos-400"
                                        />
                                    </div>
                                </div>

                                <div className="md:col-span-2">
                                    <Input 
                                        label={t.labelInterests}
                                        name="interests" 
                                        placeholder={lang === 'zh' ? "例如：美食，徒步，历史，已预订Arizona Grand Resort..." : "e.g. Foodie, Hiking, Booked Hyatt Hotel..."}
                                        value={formData.interests} 
                                        onChange={handleInputChange} 
                                        className="bg-white/40 border-white/40 focus:bg-white/70"
                                    />
                                </div>
                            </div>

                            <div className="mt-10 flex justify-end">
                                <button 
                                    onClick={handleGenerate}
                                    className="bg-cosmos-500 hover:bg-cosmos-600 text-white text-lg px-10 py-4 rounded-2xl shadow-xl shadow-cosmos-500/30 transition-all transform hover:scale-[1.02] flex items-center gap-2 backdrop-blur-sm w-full md:w-auto justify-center"
                                >
                                    <Sparkles size={18} />
                                    {t.btnGenerate}
                                </button>
                            </div>
                        </div>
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