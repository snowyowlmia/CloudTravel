import React, { useState, useEffect, useRef } from 'react';
import { ItineraryResult, ItineraryItem, TravelFormData } from '../types';
import { generateTravelPostcard } from '../services/geminiService';
import { MapPin, Clock, DollarSign, Cloud, Sun, ArrowLeft, Heart, Share2, Maximize2, Minimize2, Camera, X, Loader2, Sparkles, UserCircle, Calendar, CreditCard, Activity, ExternalLink, Map as MapIcon, Download, FileText, ImagePlus, Footprints, Bus, Car, Train, Navigation } from 'lucide-react';
import { translations, Language, budgetLabels, paceLabels } from '../utils/i18n';

interface ItineraryViewProps {
  data: ItineraryResult;
  formData: TravelFormData; // Passed down to access user photo
  onBack: () => void;
  lang: Language;
}

// --- Map Component ---
const LeafletMap: React.FC<{ items: ItineraryItem[], allItems: ItineraryItem[], hoveredItem: ItineraryItem | null }> = ({ items, allItems, hoveredItem }) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const markersRef = useRef<any[]>([]);
  const polylineRef = useRef<any>(null);

  useEffect(() => {
    if (!mapRef.current) return;
    const L = (window as any).L;
    if (!L) return;

    if (!mapInstance.current) {
      mapInstance.current = L.map(mapRef.current, {
        zoomControl: false,
        attributionControl: false
      }).setView([0, 0], 2);

      L.tileLayer('https://{s}.basemaps.cartocdn.com/rastertiles/voyager/{z}/{x}/{y}{r}.png', {
        attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors &copy; <a href="https://carto.com/attributions">CARTO</a>',
        subdomains: 'abcd',
        maxZoom: 20
      }).addTo(mapInstance.current);
      
      L.control.zoom({ position: 'bottomleft' }).addTo(mapInstance.current);
    }

    // 1. Clear existing markers and lines
    markersRef.current.forEach(m => m.remove());
    markersRef.current = [];
    if (polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
    }
    
    // 2. Identify Active Day Points for bounds calculation
    const activeDayLatLngs: any[] = [];
    items.forEach(item => {
        if (item.lat && item.lng) {
            activeDayLatLngs.push([item.lat, item.lng]);
        }
    });

    // 3. Render markers for ALL items (with different styles)
    allItems.forEach((item) => {
        if (item.lat && item.lng) {
            const isCurrentDayItem = items.includes(item);
            const isHovered = hoveredItem === item;

            // Custom Icon Logic
            let iconHtml = '';
            let zIndex = 0;

            if (isHovered) {
                // Pulsing large pin for hover
                iconHtml = `
                    <div class="relative flex items-center justify-center">
                        <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-orange-400 opacity-75"></span>
                        <div class="relative w-8 h-8 bg-orange-500 rounded-full border-4 border-white shadow-xl flex items-center justify-center text-white">
                            <svg xmlns="http://www.w3.org/2000/svg" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/></svg>
                        </div>
                    </div>
                `;
                zIndex = 1000;
            } else if (isCurrentDayItem) {
                // Orange Pin for active day
                iconHtml = `
                    <div class="w-8 h-8 bg-orange-500 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white transform hover:scale-110 transition-transform">
                        <span class="font-bold text-xs">${items.indexOf(item) + 1}</span>
                    </div>
                `;
                zIndex = 500;
            } else {
                // Small Blue Dot for other days
                iconHtml = `
                    <div class="w-2.5 h-2.5 bg-blue-400 rounded-full border border-white shadow-sm opacity-50 hover:opacity-100 transition-all"></div>
                `;
                zIndex = 100;
            }

            const customIcon = L.divIcon({
                className: 'custom-div-icon', 
                html: iconHtml,
                iconSize: [30, 42],
                iconAnchor: [15, 21] 
            });

            const marker = L.marker([item.lat, item.lng], {
                icon: customIcon,
                title: item.title,
                zIndexOffset: zIndex
            })
            .bindPopup(`<b>${item.title}</b><br>${item.location}`)
            .addTo(mapInstance.current);

            markersRef.current.push(marker);
        }
    });

    // 4. Draw dashed line for current day items
    if (activeDayLatLngs.length > 1) {
        polylineRef.current = L.polyline(activeDayLatLngs, {
            color: '#f97316', // Orange-500
            weight: 3,
            opacity: 0.8,
            dashArray: '10, 10',
            lineJoin: 'round'
        }).addTo(mapInstance.current);
    }

    // 5. Fit bounds to ACTIVE DAY items only (Auto zoom-in)
    if (activeDayLatLngs.length > 0) {
        const bounds = L.latLngBounds(activeDayLatLngs);
        mapInstance.current.fitBounds(bounds, { padding: [80, 80], maxZoom: 15 });
    } else if (markersRef.current.length > 0) {
         // Fallback if no active items but other items exist
         const group = L.featureGroup(markersRef.current);
         mapInstance.current.fitBounds(group.getBounds(), { padding: [50, 50] });
    }

  }, [items, allItems, hoveredItem]);

  return <div ref={mapRef} className="w-full h-full z-10" />;
};

// --- Helper for Transit Icons ---
const TransitIcon: React.FC<{ mode: string }> = ({ mode }) => {
    const m = mode.toLowerCase();
    if (m.includes('walk') || m.includes('foot')) return <Footprints size={14} />;
    if (m.includes('bus')) return <Bus size={14} />;
    if (m.includes('train') || m.includes('metro') || m.includes('subway')) return <Train size={14} />;
    if (m.includes('taxi') || m.includes('car') || m.includes('uber')) return <Car size={14} />;
    return <Navigation size={14} />;
};

// --- Postcard Modal Component ---
const PostcardModal: React.FC<{ 
    item: ItineraryItem; 
    userPhoto?: string; 
    onClose: () => void;
    lang: Language; 
}> = ({ item, userPhoto, onClose, lang }) => {
    const [image, setImage] = useState<string | null>(null);
    const [loading, setLoading] = useState(true);
    const t = translations[lang];

    useEffect(() => {
        let mounted = true;
        const generate = async () => {
            try {
                const cleanBase64 = userPhoto ? userPhoto.replace(/^data:image\/(png|jpg|jpeg);base64,/, "") : undefined;
                const base64Data = await generateTravelPostcard(item.title + ", " + item.location, cleanBase64);
                if (mounted) setImage(`data:image/jpeg;base64,${base64Data}`);
            } catch (e) {
                console.error(e);
            } finally {
                if (mounted) setLoading(false);
            }
        };
        generate();
        return () => { mounted = false; };
    }, [item, userPhoto]);

    const handleDownload = () => {
        if (!image) return;
        const link = document.createElement('a');
        link.href = image;
        link.download = `Postcard-${item.title.replace(/\s+/g, '-')}.jpg`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-300">
            <div className="bg-white rounded-lg max-w-4xl w-full overflow-hidden shadow-2xl relative flex flex-col md:flex-row max-h-[90vh]">
                <button onClick={onClose} className="absolute top-4 right-4 z-10 p-2 bg-black/50 text-white rounded-full hover:bg-black/70 transition-colors">
                    <X size={20} />
                </button>

                {/* Left: Image Area */}
                <div className="md:w-2/3 bg-gray-100 min-h-[400px] flex items-center justify-center relative">
                    {loading ? (
                        <div className="flex flex-col items-center gap-4">
                            <Sparkles className="text-morandi-500 w-10 h-10 animate-spin-slow" />
                            <p className="text-morandi-600 font-medium animate-pulse">{t.generating}</p>
                        </div>
                    ) : image ? (
                        <div className="relative w-full h-full group">
                            <img src={image} alt="Postcard" className="w-full h-full object-cover animate-in zoom-in-95 duration-700" />
                            <button 
                                onClick={handleDownload}
                                className="absolute bottom-4 right-4 bg-white/90 text-gray-800 px-4 py-2 rounded-full shadow-lg flex items-center gap-2 hover:bg-white transition-colors"
                            >
                                <Download size={16} /> {t.saveImage}
                            </button>
                        </div>
                    ) : (
                        <p className="text-red-500">{t.failed}</p>
                    )}
                </div>

                {/* Right: Text Area */}
                <div className="md:w-1/3 p-8 flex flex-col justify-between bg-[#fffcf5] border-l border-gray-200 overflow-y-auto">
                    <div>
                        <div className="w-16 h-20 border-2 border-gray-300 ml-auto mb-8 flex items-center justify-center transform rotate-6 opacity-70">
                            <span className="text-[10px] text-gray-400 text-center uppercase tracking-widest -rotate-12">{t.airmail}</span>
                        </div>
                        
                        <h2 className="font-serif text-3xl text-gray-900 mb-2 leading-tight">{item.title}</h2>
                        
                        <div className="flex gap-1 mb-6">
                            {[1,2,3,4,5].map(i => <span key={i} className="text-yellow-400 text-sm">★</span>)}
                            <span className="text-xs text-gray-400 ml-1">4.8</span>
                        </div>

                        <p className="font-serif italic text-gray-600 leading-relaxed mb-6">
                            "{item.description}"
                        </p>

                        {item.tip && (
                            <div className="text-xs text-gray-500 bg-gray-100 p-3 rounded">
                                <span className="font-bold block mb-1 uppercase tracking-wide">{t.insiderTip}:</span>
                                {item.tip}
                            </div>
                        )}
                    </div>

                    <div className="mt-8 border-t border-gray-200 pt-4">
                        <div className="flex justify-between items-end text-xs font-mono text-gray-400 uppercase tracking-widest">
                            <div>
                                <p>{t.location}</p>
                                <p className="text-gray-900">{item.location}</p>
                            </div>
                            <div className="text-right">
                                <p>{t.time}</p>
                                <p className="text-gray-900">{item.time}</p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </div>
    );
};

// --- Context Side Panel ---
const ContextPanel: React.FC<{ formData: TravelFormData, isOpen: boolean, onClose: () => void, lang: Language }> = ({ formData, isOpen, onClose, lang }) => {
    const t = translations[lang];
    const b = budgetLabels[lang];
    const p = paceLabels[lang];

    return (
        <div className={`fixed inset-y-0 right-0 w-80 bg-[#1c1c1e] border-l border-white/10 z-50 transform transition-transform duration-300 ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
            <div className="p-6 h-full overflow-y-auto">
                <div className="flex justify-between items-center mb-8">
                    <h3 className="text-lg font-medium text-white flex items-center gap-2">
                        <Activity size={16} className="text-blue-400" /> {t.context}
                    </h3>
                    <button onClick={onClose} className="text-gray-400 hover:text-white"><X size={20}/></button>
                </div>

                <div className="space-y-8">
                    {/* Plan Readiness */}
                    <div>
                        <div className="flex justify-between text-xs mb-2">
                            <span className="text-gray-400">{t.planReadiness}</span>
                            <span className="text-blue-400">{t.goodStart} (100%)</span>
                        </div>
                        <div className="h-1 bg-white/10 rounded-full overflow-hidden">
                            <div className="h-full bg-blue-500 w-full" />
                        </div>
                    </div>

                    {/* Travelers */}
                    <div>
                        <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-4">{t.travelers}</p>
                        <div className="flex gap-2">
                             {formData.imageBase64 ? (
                                <img src={formData.imageBase64} alt="Group" className="w-12 h-12 rounded-full border-2 border-blue-500 object-cover" />
                             ) : (
                                <div className="w-12 h-12 rounded-full bg-white/10 flex items-center justify-center border-2 border-dashed border-gray-600">
                                    <UserCircle className="text-gray-400" />
                                </div>
                             )}
                        </div>
                        <p className="text-sm text-gray-400 mt-2 line-clamp-2">{formData.groupDescription || "No group description."}</p>
                    </div>

                    {/* Details */}
                    <div className="space-y-4">
                         <div>
                            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">{t.labelDest}</p>
                            <div className="bg-white/5 p-3 rounded-lg border border-white/5 flex items-center gap-2 text-sm text-gray-200">
                                <MapPin size={14} className="text-blue-400" /> {formData.destination}
                            </div>
                         </div>
                         <div>
                            <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">{t.labelDates}</p>
                            <div className="bg-white/5 p-3 rounded-lg border border-white/5 flex items-center gap-2 text-sm text-gray-200">
                                <Calendar size={14} className="text-blue-400" /> {formData.dateRange}
                            </div>
                         </div>
                         <div className="grid grid-cols-2 gap-4">
                             <div>
                                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">{t.labelBudget}</p>
                                <div className="bg-white/5 p-3 rounded-lg border border-white/5 flex items-center gap-2 text-sm text-gray-200">
                                    <CreditCard size={14} className="text-gray-400" /> {b[formData.budget as keyof typeof b]}
                                </div>
                             </div>
                             <div>
                                <p className="text-xs font-bold text-gray-500 uppercase tracking-wider mb-1">{t.labelPace}</p>
                                <div className="bg-white/5 p-3 rounded-lg border border-white/5 flex items-center gap-2 text-sm text-gray-200">
                                    <Activity size={14} className="text-gray-400" /> {p[formData.pace as keyof typeof p]}
                                </div>
                             </div>
                         </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// --- Main View ---
export const ItineraryView: React.FC<ItineraryViewProps> = ({ data, formData, onBack, lang }) => {
    const [activeDay, setActiveDay] = useState(0);
    const [isMapExpanded, setIsMapExpanded] = useState(false);
    const [selectedItemForPostcard, setSelectedItemForPostcard] = useState<ItineraryItem | null>(null);
    const [showContext, setShowContext] = useState(false);
    const [hoveredItem, setHoveredItem] = useState<ItineraryItem | null>(null);
    const t = translations[lang];

    const allItems = data.days.flatMap(d => d.items);
    const activeItems = data.days[activeDay]?.items || [];

    const handleExport = () => {
        const header = `TRIP TO ${data.destination.toUpperCase()}\nTotal Est. Cost: ${data.totalEstimatedCost}\nSummary: ${data.summary}\n\n`;
        const body = data.days.map(day => {
            const items = day.items.map(i => 
                `[${i.time}] ${i.title}\nLocation: ${i.location}\nNote: ${i.description}\n`
            ).join('\n');
            return `DAY ${day.day} - ${day.theme}\n${items}`;
        }).join('\n\n----------------\n\n');

        const content = header + body;
        const blob = new Blob([content], { type: 'application/msword' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Trip-to-${data.destination.replace(/\s+/g, '-')}.doc`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleShare = async () => {
        const shareData = {
            title: `Trip to ${data.destination}`,
            text: `Check out my itinerary to ${data.destination}! ${data.summary}`,
            url: window.location.href
        };
        try {
            if (navigator.share) {
                await navigator.share(shareData);
            } else {
                navigator.clipboard.writeText(shareData.text);
                alert("Trip details copied to clipboard!");
            }
        } catch (err) {
            console.error(err);
        }
    };

    const getGoogleMapsUrl = (item: ItineraryItem) => {
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(item.title + ' ' + item.location)}`;
    };

    return (
        <div className="min-h-screen bg-[#1c1c1e] text-white overflow-x-hidden animate-in fade-in duration-700 font-sans relative">
            
            {/* Context Panel */}
            <ContextPanel formData={formData} isOpen={showContext} onClose={() => setShowContext(false)} lang={lang} />

            {/* Postcard Modal */}
            {selectedItemForPostcard && (
                <PostcardModal 
                    item={selectedItemForPostcard} 
                    userPhoto={formData.imageBase64}
                    onClose={() => setSelectedItemForPostcard(null)}
                    lang={lang} 
                />
            )}

            {/* Header / Nav */}
            <div className="fixed top-0 left-0 right-0 z-40 bg-gradient-to-b from-black/80 via-black/40 to-transparent p-6 flex justify-between items-start pointer-events-none h-32">
                <div className="flex gap-2 pointer-events-auto">
                    <button onClick={onBack} className="flex items-center gap-2 text-sm font-medium hover:opacity-80 transition-opacity bg-black/20 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                        <ArrowLeft size={16} /> {t.edit}
                    </button>
                    <button onClick={handleExport} className="flex items-center gap-2 text-sm font-medium hover:opacity-80 transition-opacity bg-blue-600/20 backdrop-blur-md px-3 py-1.5 rounded-full border border-blue-500/30 text-blue-200">
                        <FileText size={16} /> {t.export}
                    </button>
                </div>
                
                <div className="text-right pointer-events-auto flex gap-4">
                     <button onClick={() => setShowContext(true)} className="flex items-center gap-2 text-sm font-medium hover:bg-white/10 transition-colors bg-black/20 backdrop-blur-md px-3 py-1.5 rounded-full border border-white/10">
                        <UserCircle size={16} /> {t.context}
                    </button>
                    <div>
                        <h1 className="text-xl font-bold tracking-tight drop-shadow-md">{data.destination}</h1>
                        <div className="flex flex-col items-end">
                            <p className="text-[10px] text-blue-200 font-medium tracking-wider uppercase opacity-80">{t.totalCost}</p>
                            <p className="text-xl font-light drop-shadow-sm">{data.totalEstimatedCost}</p>
                        </div>
                    </div>
                </div>
            </div>

            {/* Map Area */}
            <div className={`relative w-full transition-all duration-500 ease-in-out ${isMapExpanded ? 'h-[80vh]' : 'h-[45vh]'} bg-morandi-800 overflow-hidden`}>
                <LeafletMap items={activeItems} allItems={allItems} hoveredItem={hoveredItem} />
                
                <div className="absolute inset-0 bg-gradient-to-b from-transparent via-transparent to-[#1c1c1e] pointer-events-none z-[1000]" />
                
                {/* Map Controls */}
                <div className="absolute top-24 left-6 z-[1000] pointer-events-auto">
                    <div className="bg-white/10 backdrop-blur-md border border-white/20 rounded-lg p-1.5 flex gap-2">
                        <button 
                            onClick={() => setIsMapExpanded(!isMapExpanded)}
                            className="p-1.5 hover:bg-white/10 rounded-md transition-colors text-white"
                            title={isMapExpanded ? "Collapse Map" : "Expand Map"}
                        >
                            {isMapExpanded ? <Minimize2 size={18} /> : <Maximize2 size={18} />}
                        </button>
                    </div>
                </div>

                {!isMapExpanded && (
                     <div className="absolute bottom-12 left-6 max-w-sm pointer-events-auto z-[1000]">
                        <div className="flex items-center gap-3 mb-2 animate-in slide-in-from-left-4 duration-700">
                            <Cloud className="text-blue-300 drop-shadow-lg" size={32} />
                            <h2 className="text-4xl font-light drop-shadow-md">
                                {data.days[activeDay]?.weatherForecast?.split(' ')[0] || "24°C"}
                            </h2>
                        </div>
                        <p className="text-sm text-gray-200 leading-relaxed drop-shadow-md line-clamp-2">
                            {data.summary}
                        </p>
                    </div>
                )}
            </div>

            {/* Day Selector */}
            <div className="sticky top-0 z-30 bg-[#1c1c1e]/95 backdrop-blur-md border-b border-white/10 py-4 px-6 overflow-x-auto no-scrollbar">
                <div className="flex gap-4">
                    {data.days.map((day, idx) => (
                        <button
                            key={idx}
                            onClick={() => setActiveDay(idx)}
                            className={`whitespace-nowrap px-5 py-2 rounded-full text-sm font-medium transition-all duration-300 ${
                                activeDay === idx 
                                ? 'bg-blue-600/90 text-white shadow-[0_0_15px_rgba(37,99,235,0.5)]' 
                                : 'bg-white/5 text-gray-400 hover:bg-white/10'
                            }`}
                        >
                            Day {day.day} • {day.theme}
                        </button>
                    ))}
                </div>
            </div>

            {/* Timeline Content */}
            <div className="max-w-3xl mx-auto px-6 py-12 pb-32">
                {data.days[activeDay]?.items.map((item, index) => (
                    <div 
                        key={index} 
                        className="relative pl-8 pb-16 group"
                        onMouseEnter={() => setHoveredItem(item)}
                        onMouseLeave={() => setHoveredItem(null)}
                    >
                        {/* Timeline Line */}
                        {index !== data.days[activeDay].items.length - 1 && (
                            <div className="absolute left-[11px] top-8 bottom-0 w-[2px] bg-gradient-to-b from-blue-500/50 to-transparent" />
                        )}

                        {/* Timeline Dot */}
                        <div className={`absolute left-0 top-1.5 w-6 h-6 rounded-full border-2 transition-colors duration-300 flex items-center justify-center z-10 ${hoveredItem === item ? 'border-orange-500 bg-[#1c1c1e]' : 'border-blue-400 bg-[#1c1c1e]'}`}>
                           {index % 2 === 0 || hoveredItem === item ? <div className={`w-2 h-2 rounded-full ${hoveredItem === item ? 'bg-orange-500' : 'bg-blue-400'}`} /> : null}
                        </div>

                        {/* Content Card */}
                        <div className="grid grid-cols-1 md:grid-cols-[1fr_180px] gap-6 animate-in slide-in-from-bottom-4 duration-700" style={{animationDelay: `${index * 100}ms`}}>
                            
                            <div>
                                <div className="flex items-center gap-3 mb-2">
                                    <span className="text-xs font-mono text-blue-300 tracking-wider">{item.time}</span>
                                    {item.type === 'food' && <span className="text-[10px] uppercase bg-orange-500/20 text-orange-300 px-2 py-0.5 rounded">{t.dining}</span>}
                                    {item.type === 'activity' && <span className="text-[10px] uppercase bg-emerald-500/20 text-emerald-300 px-2 py-0.5 rounded">{t.mustDo}</span>}
                                    {item.type === 'relax' && <span className="text-[10px] uppercase bg-purple-500/20 text-purple-300 px-2 py-0.5 rounded">{t.leisure}</span>}
                                    {item.type === 'transit' && <span className="text-[10px] uppercase bg-gray-500/20 text-gray-300 px-2 py-0.5 rounded">{t.transit}</span>}
                                </div>
                                
                                <h3 className="text-xl font-bold mb-1 group-hover:text-blue-200 transition-colors cursor-pointer" onClick={() => setSelectedItemForPostcard(item)}>
                                    {item.title}
                                </h3>
                                
                                <div className="flex items-center gap-1 text-xs text-gray-400 mb-3">
                                    <MapPin size={12} />
                                    {item.location}
                                </div>

                                <p className="text-gray-400 text-sm leading-relaxed mb-4">
                                    {item.description}
                                </p>
                                
                                {item.tip && (
                                    <div className="bg-white/5 border-l-2 border-blue-400 p-3 rounded-r-lg mb-4">
                                        <p className="text-xs italic text-gray-300">"{item.tip}"</p>
                                    </div>
                                )}
                                
                                {/* Action Buttons */}
                                <div className="flex flex-wrap gap-2">
                                    <button 
                                        onClick={() => setSelectedItemForPostcard(item)}
                                        className="flex items-center gap-2 text-xs font-medium text-blue-300 hover:text-blue-200 transition-colors bg-blue-500/10 hover:bg-blue-500/20 px-3 py-2 rounded-lg"
                                    >
                                        <Camera size={14} /> {t.cloudPostcard}
                                    </button>
                                    <a 
                                        href={getGoogleMapsUrl(item)}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                        className="flex items-center gap-2 text-xs font-medium text-gray-400 hover:text-white transition-colors bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg"
                                    >
                                        <MapIcon size={14} /> {t.maps}
                                    </a>
                                    {item.website && (
                                        <a 
                                            href={item.website}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="flex items-center gap-2 text-xs font-medium text-gray-400 hover:text-white transition-colors bg-white/5 hover:bg-white/10 px-3 py-2 rounded-lg"
                                        >
                                            <ExternalLink size={14} /> {t.website}
                                        </a>
                                    )}
                                </div>

                                {/* Transit Info to Next Stop */}
                                {item.transitToNext && (
                                    <div className="mt-6 flex items-center gap-4 text-xs text-gray-400 border-t border-white/10 pt-4">
                                        <div className="flex flex-col items-center gap-1">
                                            <div className="h-8 w-[1px] bg-gradient-to-b from-blue-500/50 to-transparent"></div>
                                        </div>
                                        <div className="flex-1 bg-white/5 p-3 rounded-lg border border-white/5 flex items-center justify-between group-hover:bg-white/10 transition-colors">
                                             <div className="flex items-center gap-3">
                                                 <div className="p-2 bg-blue-500/20 rounded-full text-blue-300">
                                                     <TransitIcon mode={item.transitToNext.mode} />
                                                 </div>
                                                 <div>
                                                     <p className="font-bold text-gray-300 mb-0.5">{t.transitDetails}</p>
                                                     <p className="text-gray-400 line-clamp-1">{item.transitToNext.details}</p>
                                                 </div>
                                             </div>
                                             <div className="text-right pl-4 border-l border-white/10">
                                                 <p className="font-mono text-blue-300">{item.transitToNext.duration}</p>
                                                 <p className="scale-90 opacity-70">{item.transitToNext.distance}</p>
                                             </div>
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Visual Placeholder for Postcard */}
                            <div 
                                className="relative rounded-2xl overflow-hidden aspect-video md:aspect-square group/image cursor-pointer shadow-lg shadow-black/50 bg-white/5 border-2 border-dashed border-white/10 hover:border-blue-400/50 transition-colors flex flex-col items-center justify-center p-4 text-center"
                                onClick={() => setSelectedItemForPostcard(item)}
                            >
                                <div className="w-12 h-12 rounded-full bg-blue-500/20 flex items-center justify-center mb-3 group-hover/image:scale-110 transition-transform">
                                   <ImagePlus className="text-blue-300" size={24} />
                                </div>
                                <span className="text-blue-200 text-sm font-medium">{t.placeholderImage}</span>
                                <span className="text-gray-500 text-xs mt-1">{t.reimagineScene}</span>
                                
                                <div className="absolute inset-0 bg-gradient-to-t from-black/60 to-transparent opacity-0 group-hover/image:opacity-100 transition-opacity flex flex-col items-center justify-center p-3 z-10">
                                   <Camera className="text-white mb-1" size={24} />
                                   <span className="text-white text-xs font-medium">{t.reimagineScene}</span>
                                </div>
                            </div>
                        </div>
                    </div>
                ))}
            </div>

            {/* Floating Actions */}
            <div className="fixed bottom-6 right-6 flex flex-col gap-4 z-40">
                 <button 
                    onClick={handleShare}
                    className="bg-white/10 hover:bg-white/20 backdrop-blur text-white p-3 rounded-full transition-all border border-white/5"
                 >
                    <Share2 size={24} />
                 </button>
                 <div className="bg-gradient-to-r from-pink-500 to-rose-500 text-white p-4 rounded-full shadow-lg shadow-rose-900/40 flex items-center justify-center cursor-pointer hover:scale-105 transition-transform">
                    <Heart className="fill-white" size={24} />
                    <span className="ml-2 font-bold text-sm">367</span>
                 </div>
            </div>
        </div>
    );
};