import React, { useState, useEffect, useRef } from 'react';
import { ItineraryResult, ItineraryItem, TravelFormData } from '../types';
import { generateTravelPostcard, getAlternativeActivity } from '../services/geminiService';
import { encodeStateToUrl } from '../utils/shareUtils';
import { MapPin, Clock, DollarSign, Cloud, Sun, ArrowLeft, Heart, Share2, Maximize2, Minimize2, Camera, X, Loader2, Sparkles, UserCircle, Calendar, CreditCard, Activity, ExternalLink, Map as MapIcon, Download, FileText, ImagePlus, Footprints, Bus, Car, Train, Navigation, Home, ChevronRight, Plane, BedDouble, Star, Search, Link as LinkIcon, Check, RefreshCw } from 'lucide-react';
import { translations, Language, budgetLabels, paceLabels } from '../utils/i18n';

interface ItineraryViewProps {
  data: ItineraryResult;
  formData: TravelFormData; // Passed down to access user photo
  onBack: () => void;
  lang: Language;
}

// --- Icon Detection Logic ---
const getItemIconType = (item: ItineraryItem, index: number, totalItems: number): 'plane' | 'hotel' | 'default' => {
    // Safety check: ensure properties exist
    const title = item.title || '';
    const location = item.location || '';
    const text = (title + ' ' + location).toLowerCase();
    
    const airportKeywords = ['airport', 'terminal', 'flight', 'arrival', 'departure', '机场', '航站楼', '飞往', '抵达', '出发'];
    if (airportKeywords.some(k => text.includes(k))) return 'plane';
    const hotelKeywords = ['hotel', 'resort', 'inn', 'stay', 'check-in', 'check-out', 'airbnb', 'villa', 'lodge', '酒店', '宾馆', '民宿', '入住', '退房', '下榻'];
    if (hotelKeywords.some(k => text.includes(k))) return 'hotel';
    return 'default';
};

// --- Smart Image Component with Fallback ---
const LocationImage: React.FC<{ item: ItineraryItem, onClick: () => void }> = ({ item, onClick }) => {
    const [error, setError] = useState(false);
    
    // Logic: 
    // 1. If we have a valid image URL and no error, show the image.
    // 2. If we DON'T have an image URL OR we hit an error, show a "Search Photos" placeholder.
    
    const showPlaceholder = error || !item.imageUrl;

    // Construct a Google Images search URL for the specific location
    const getGoogleImagesUrl = () => {
        const query = `${item.title} ${item.location} travel photography`;
        return `https://www.google.com/search?tbm=isch&q=${encodeURIComponent(query)}`;
    };

    return (
        <div 
            className={`relative w-24 h-24 md:w-32 md:h-24 shrink-0 rounded-xl overflow-hidden cursor-pointer group shadow-sm hover:shadow-md transition-all ml-4 hidden sm:flex items-center justify-center ${
                showPlaceholder ? 'bg-gradient-to-br from-cosmos-50 to-cosmos-100 border border-cosmos-200' : 'border border-white/40'
            }`}
            onClick={(e) => {
                e.stopPropagation();
                // Always open Google Images search on click for better visual experience
                window.open(getGoogleImagesUrl(), '_blank');
            }}
            title="Click to see more photos on Google Images"
        >
            {!showPlaceholder ? (
                <>
                    <img 
                        src={item.imageUrl} 
                        alt={item.title} 
                        className="w-full h-full object-cover transition-transform duration-700 group-hover:scale-110"
                        onError={() => setError(true)}
                    />
                    <div className="absolute inset-0 bg-cosmos-900/0 group-hover:bg-cosmos-900/20 transition-colors flex items-center justify-center">
                        <Search className="text-white opacity-0 group-hover:opacity-100 transform scale-75 group-hover:scale-100 transition-all drop-shadow-md" size={16} />
                    </div>
                </>
            ) : (
                <div className="flex flex-col items-center justify-center text-cosmos-400 group-hover:text-cosmos-600 transition-colors p-2 text-center w-full h-full">
                    <Search size={18} className="mb-1 opacity-70" />
                    <span className="text-[10px] font-medium leading-tight px-1">Search Photos</span>
                </div>
            )}
            
            {/* Overlay Buttons (Stop propagation so they perform their specific action) */}
             <div className="absolute top-1 right-1 flex gap-1">
                 <button 
                    onClick={(e) => {
                        e.stopPropagation();
                        onClick(); // Triggers the Postcard modal
                    }}
                    className="bg-black/40 hover:bg-black/60 backdrop-blur-sm p-1 rounded text-white transition-colors"
                    title="Generate Postcard"
                 >
                     <Camera size={10} />
                 </button>
             </div>
        </div>
    );
};

// --- Map Component ---
const LeafletMap: React.FC<{ items: ItineraryItem[], allItems: ItineraryItem[], focusedItem: ItineraryItem | null }> = ({ items, allItems, focusedItem }) => {
  const mapRef = useRef<HTMLDivElement>(null);
  const mapInstance = useRef<any>(null);
  const markersRef = useRef<Map<ItineraryItem, any>>(new Map());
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
        attribution: '&copy; OpenStreetMap &copy; CARTO',
        subdomains: 'abcd',
        maxZoom: 20
      }).addTo(mapInstance.current);
      
      L.control.zoom({ position: 'bottomright' }).addTo(mapInstance.current);
    }

    setTimeout(() => {
        mapInstance.current?.invalidateSize();
    }, 100);

    markersRef.current.forEach(m => m.remove());
    markersRef.current.clear();
    
    if (polylineRef.current) {
        polylineRef.current.remove();
        polylineRef.current = null;
    }
    
    const activeDayLatLngs: any[] = [];
    items.forEach(item => {
        if (item.lat && item.lng) {
            activeDayLatLngs.push([item.lat, item.lng]);
        }
    });

    allItems.forEach((item) => {
        if (item.lat && item.lng) {
            const isCurrentDayItem = items.includes(item);
            const isFocused = focusedItem === item;
            const index = items.indexOf(item);
            const iconType = getItemIconType(item, index, items.length);

            let iconHtml = '';
            let zIndex = 0;
            
            const displayIcon = iconType === 'plane' 
                 ? `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M17.8 19.2 16 11l3.5-3.5C21 6 21.5 4 21 3c-1-.5-3 0-4.5 1.5L13 8 4.8 6.2c-.5-.1-.9.2-1.1.7l-1.2 4 6 3.2-2 2-4-1.5L1 16l7.4 1.6c.7.1 1.4-.1 1.9-.4l4.1-2.3 2.3 4.1c.5.9 1.5.9 1.9.9.1 0 .2 0 .2-.1.5-.2.8-.6.7-1.1z"/></svg>`
                 : iconType === 'hotel'
                 ? `<svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M3 20v-8a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v8"/><path d="M5 10V6a2 2 0 0 1 2-2h10a2 2 0 0 1 2 2v4"/><path d="M3 18h18"/></svg>`
                 : `<span class="font-bold text-lg">${items.indexOf(item)}</span>`;

            if (isFocused) {
                // Focus: Bright Blue (Cosmos 500)
                iconHtml = `
                    <div class="relative flex items-center justify-center">
                        <span class="animate-ping absolute inline-flex h-full w-full rounded-full bg-cosmos-400 opacity-75"></span>
                        <div class="relative w-10 h-10 bg-cosmos-500 rounded-full border-4 border-white shadow-2xl flex items-center justify-center text-white transform scale-110 transition-all duration-300">
                             ${displayIcon}
                        </div>
                    </div>
                `;
                zIndex = 1000;
            } else if (iconType !== 'default' && isCurrentDayItem) {
                // Hotel/Plane: Deep Blue (Cosmos 600)
                 iconHtml = `
                    <div class="w-8 h-8 bg-cosmos-600 rounded-full border-2 border-white shadow-lg flex items-center justify-center text-white transition-transform">
                        ${displayIcon}
                    </div>
                `;
                zIndex = 600;
            } else if (isCurrentDayItem) {
                // Regular Stop: Sky Blue (Cosmos 400)
                iconHtml = `
                    <div class="w-8 h-8 bg-cosmos-400 rounded-full border-2 border-white shadow-md flex items-center justify-center text-white transition-transform">
                        <span class="font-bold text-xs">${items.indexOf(item)}</span>
                    </div>
                `;
                zIndex = 500;
            } else {
                // Inactive: Light Blue Grey
                iconHtml = `
                    <div class="w-2.5 h-2.5 bg-cosmos-200 rounded-full border border-white shadow-sm opacity-60 transition-all"></div>
                `;
                zIndex = 100;
            }

            const customIcon = L.divIcon({
                className: 'custom-div-icon', 
                html: iconHtml,
                iconSize: [40, 40],
                iconAnchor: [20, 20] 
            });

            const marker = L.marker([item.lat, item.lng], {
                icon: customIcon,
                title: item.title,
                zIndexOffset: zIndex
            })
            .bindPopup(`<b>${item.title || 'Location'}</b><br>${item.location || ''}`)
            .addTo(mapInstance.current);

            markersRef.current.set(item, marker);
        }
    });

    if (activeDayLatLngs.length > 1) {
        // Path Color: Bright Sky Blue
        polylineRef.current = L.polyline(activeDayLatLngs, {
            color: '#0EA5E9', 
            weight: 4,
            opacity: 0.7,
            dashArray: '10, 10',
            lineJoin: 'round'
        }).addTo(mapInstance.current);
    }

    if (!focusedItem && activeDayLatLngs.length > 0) {
        const bounds = L.latLngBounds(activeDayLatLngs);
        mapInstance.current.fitBounds(bounds, { padding: [80, 80], maxZoom: 15 });
    }

  }, [items, allItems, focusedItem]);

  useEffect(() => {
      if (focusedItem && focusedItem.lat && focusedItem.lng && mapInstance.current) {
          mapInstance.current.flyTo([focusedItem.lat, focusedItem.lng], 14, {
              animate: true,
              duration: 1.5
          });
      }
  }, [focusedItem]);

  return <div ref={mapRef} className="w-full h-full z-10 bg-sand-50" />;
};

// --- Helper for Transit Icons ---
const TransitIcon: React.FC<{ mode: string }> = ({ mode }) => {
    const m = (mode || '').toLowerCase();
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
        <div className="fixed inset-0 z-[60] flex items-center justify-center p-4 bg-cosmos-900/30 backdrop-blur-md animate-in fade-in duration-300">
            <div className="bg-white rounded-2xl max-w-4xl w-full overflow-hidden shadow-2xl relative flex flex-col md:flex-row max-h-[90vh] border border-white/50">
                <button onClick={onClose} className="absolute top-4 right-4 z-10 p-2 bg-white/50 text-cosmos-900 rounded-full hover:bg-white transition-colors backdrop-blur-sm shadow-sm">
                    <X size={20} />
                </button>

                <div className="md:w-2/3 bg-sand-50 min-h-[400px] flex items-center justify-center relative">
                    {loading ? (
                        <div className="flex flex-col items-center gap-4">
                            <Sparkles className="text-cosmos-500 w-10 h-10 animate-spin-slow" />
                            <p className="text-cosmos-600 font-medium animate-pulse">{t.generating}</p>
                        </div>
                    ) : image ? (
                        <div className="relative w-full h-full group">
                            <img src={image} alt="Postcard" className="w-full h-full object-cover animate-in zoom-in-95 duration-700" />
                            <button 
                                onClick={handleDownload}
                                className="absolute bottom-4 right-4 bg-white/90 text-cosmos-900 px-4 py-2 rounded-full shadow-lg flex items-center gap-2 hover:bg-white transition-colors"
                            >
                                <Download size={16} /> {t.saveImage}
                            </button>
                        </div>
                    ) : (
                        <p className="text-red-500">{t.failed}</p>
                    )}
                </div>

                <div className="md:w-1/3 p-8 flex flex-col justify-between bg-white/80 backdrop-blur-xl border-l border-cosmos-100 overflow-y-auto no-scrollbar">
                    <div>
                        <div className="w-16 h-20 border-2 border-cosmos-200 ml-auto mb-8 flex items-center justify-center transform rotate-6 opacity-70">
                            <span className="text-[10px] text-cosmos-400 text-center uppercase tracking-widest -rotate-12">{t.airmail}</span>
                        </div>
                        <h2 className="font-serif text-3xl text-cosmos-900 mb-2 leading-tight">{item.title}</h2>
                        <div className="flex gap-1 mb-6">
                            {[1,2,3,4,5].map(i => <span key={i} className="text-yellow-400 text-sm">★</span>)}
                            <span className="text-xs text-cosmos-400 ml-1">4.8</span>
                        </div>
                        <p className="font-serif italic text-cosmos-600 leading-relaxed mb-6">"{item.description}"</p>
                        {item.tip && (
                            <div className="text-xs text-cosmos-600 bg-sand-50 border border-cosmos-100 p-3 rounded">
                                <span className="font-bold block mb-1 uppercase tracking-wide text-cosmos-500">{t.insiderTip}:</span>
                                {item.tip}
                            </div>
                        )}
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
        <div className={`fixed inset-y-0 right-0 w-full md:w-96 bg-white/90 backdrop-blur-2xl border-l border-white/50 shadow-2xl z-[70] transform transition-transform duration-500 ease-out ${isOpen ? 'translate-x-0' : 'translate-x-full'}`}>
            <div className="p-6 h-full overflow-y-auto no-scrollbar">
                <div className="flex justify-between items-center mb-8">
                    <h3 className="text-lg font-medium text-cosmos-900 flex items-center gap-2">
                        <Activity size={16} className="text-cosmos-500" /> {t.context}
                    </h3>
                    <button onClick={onClose} className="text-cosmos-400 hover:text-cosmos-800 transition-colors"><X size={20}/></button>
                </div>

                <div className="space-y-8">
                    <div>
                        <div className="flex justify-between text-xs mb-2">
                            <span className="text-cosmos-500">{t.planReadiness}</span>
                            <span className="text-cosmos-600 font-medium">{t.goodStart} (100%)</span>
                        </div>
                        <div className="h-1 bg-cosmos-100 rounded-full overflow-hidden">
                            <div className="h-full bg-cosmos-500 w-full" />
                        </div>
                    </div>

                    <div>
                        <p className="text-xs font-bold text-cosmos-400 uppercase tracking-wider mb-4">{t.travelers}</p>
                        <div className="flex gap-2">
                             {formData.imageBase64 ? (
                                <img src={formData.imageBase64} alt="Group" className="w-12 h-12 rounded-full border-2 border-cosmos-100 shadow-sm object-cover" />
                             ) : (
                                <div className="w-12 h-12 rounded-full bg-cosmos-50 flex items-center justify-center border-2 border-dashed border-cosmos-200">
                                    <UserCircle className="text-cosmos-400" />
                                </div>
                             )}
                        </div>
                        <p className="text-sm text-cosmos-600 mt-2 line-clamp-2">{formData.groupDescription || "No group description."}</p>
                    </div>

                    <div className="space-y-4">
                         <div>
                            <p className="text-xs font-bold text-cosmos-400 uppercase tracking-wider mb-1">{t.labelDest}</p>
                            <div className="bg-white/40 p-3 rounded-xl border border-white/60 shadow-sm flex items-center gap-2 text-sm text-cosmos-800">
                                <MapPin size={14} className="text-cosmos-500" /> {formData.destination}
                            </div>
                         </div>
                         <div>
                            <p className="text-xs font-bold text-cosmos-400 uppercase tracking-wider mb-1">{t.labelDates}</p>
                            <div className="bg-white/40 p-3 rounded-xl border border-white/60 shadow-sm flex items-center gap-2 text-sm text-cosmos-800">
                                <Calendar size={14} className="text-cosmos-500" /> {formData.dateRange}
                            </div>
                         </div>
                         <div className="grid grid-cols-2 gap-4">
                             <div>
                                <p className="text-xs font-bold text-cosmos-400 uppercase tracking-wider mb-1">{t.labelBudget}</p>
                                <div className="bg-white/40 p-3 rounded-xl border border-white/60 shadow-sm flex items-center gap-2 text-sm text-cosmos-800">
                                    <CreditCard size={14} className="text-cosmos-500" /> {b[formData.budget as keyof typeof b]}
                                </div>
                             </div>
                             <div>
                                <p className="text-xs font-bold text-cosmos-400 uppercase tracking-wider mb-1">{t.labelPace}</p>
                                <div className="bg-white/40 p-3 rounded-xl border border-white/60 shadow-sm flex items-center gap-2 text-sm text-cosmos-800">
                                    <Activity size={14} className="text-cosmos-500" /> {p[formData.pace as keyof typeof p]}
                                </div>
                             </div>
                         </div>
                    </div>
                </div>
            </div>
        </div>
    );
}

// --- Main View (Split Screen) ---
export const ItineraryView: React.FC<ItineraryViewProps> = ({ data: initialData, formData, onBack, lang }) => {
    // Local state for data to allow updates (flip)
    const [data, setData] = useState<ItineraryResult | null>(initialData);

    // Safety check: if no data, render nothing or a simple error
    if (!data) return null;

    const [activeDay, setActiveDay] = useState(0);
    const [selectedItemForPostcard, setSelectedItemForPostcard] = useState<ItineraryItem | null>(null);
    const [showContext, setShowContext] = useState(false);
    const [focusedItem, setFocusedItem] = useState<ItineraryItem | null>(null);
    const [copied, setCopied] = useState(false);
    
    // Track which item is currently "flipping"
    const [flippingItem, setFlippingItem] = useState<{dayIndex: number, itemIndex: number} | null>(null);
    
    const t = translations[lang];

    const scrollContainerRef = useRef<HTMLDivElement>(null);
    const itemRefs = useRef<Map<ItineraryItem, HTMLDivElement>>(new Map());

    // Defensive check: Ensure data.days is an array before using flatMap
    const safeDays = data.days || [];
    const allItems = safeDays.flatMap(d => (d.items || []));
    const activeDayData = safeDays[activeDay];
    const activeItems = activeDayData?.items || [];

    // Scroll Observer to sync List -> Map
    useEffect(() => {
        const observer = new IntersectionObserver(
            (entries) => {
                entries.forEach((entry) => {
                    if (entry.isIntersecting) {
                        const item = Array.from(itemRefs.current.entries()).find(
                            ([_, el]) => el === entry.target
                        )?.[0];
                        if (item) setFocusedItem(item);
                    }
                });
            },
            {
                root: scrollContainerRef.current,
                threshold: 0.6,
                rootMargin: "-20% 0px -20% 0px"
            }
        );

        itemRefs.current.forEach((el) => observer.observe(el));
        return () => observer.disconnect();
    }, [activeDay, safeDays, activeItems]); // Depend on activeItems to re-attach observer on flip

    const handleExport = () => {
        const header = `TRIP TO ${(data.destination || '').toUpperCase()}\nTotal Est. Cost: ${data.totalEstimatedCost}\nSummary: ${data.summary}\n\n`;
        const body = safeDays.map(day => {
            const items = (day.items || []).map(i => 
                `[${i.time}] ${i.title}\nLocation: ${i.location}\nNote: ${i.description}\n`
            ).join('\n');
            return `DAY ${day.day} - ${day.theme}\n${items}`;
        }).join('\n\n----------------\n\n');

        const blob = new Blob([header + body], { type: 'application/msword' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `Trip-to-${(data.destination || 'trip').replace(/\s+/g, '-')}.doc`;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
    };

    const handleShare = async () => {
        const url = encodeStateToUrl(data, formData);
        
        // 1. Try native mobile share (Navigator Share API)
        if (navigator.share) {
            try {
                await navigator.share({
                    title: `Trip to ${data.destination}`,
                    text: `Check out my itinerary to ${data.destination}!`,
                    url: url
                });
                return;
            } catch (err: any) {
                console.warn("Navigator Share failed:", err);
                // Continue to copy fallbacks if it wasn't a user cancellation
                if (err.name === 'AbortError') return;
            }
        }
        
        // Helper for success UI
        const onSuccess = () => {
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        };

        // 2. Try Clipboard API (Modern, requires HTTPS and focus)
        try {
            await navigator.clipboard.writeText(url);
            onSuccess();
            return;
        } catch (err) {
            console.warn("Clipboard API failed:", err);
        }

        // 3. Try deprecated execCommand('copy') as a fallback
        try {
            const textArea = document.createElement("textarea");
            textArea.value = url;
            
            // Ensure element is part of DOM but invisible-ish
            textArea.style.position = "fixed";
            textArea.style.left = "0";
            textArea.style.top = "0";
            textArea.style.opacity = "0"; 
            textArea.setAttribute('readonly', ''); // Prevent keyboard popping up on mobile

            document.body.appendChild(textArea);
            textArea.focus();
            textArea.select();
            
            const successful = document.execCommand('copy');
            document.body.removeChild(textArea);
            
            if (successful) {
                onSuccess();
                return;
            } else {
                console.warn("execCommand copy failed");
            }
        } catch (fallbackErr) {
             console.error("All copy methods failed", fallbackErr);
        }

        // 4. Ultimate Fallback: Window Prompt
        window.prompt("Copy this link to share:", url);
    };

    const handleFlipItem = async (dayIdx: number, itemIdx: number) => {
        if (flippingItem) return; // Prevent multiple flips at once
        
        const originalItem = data.days[dayIdx].items[itemIdx];
        const nextItem = data.days[dayIdx].items[itemIdx + 1];
        
        // NEW: Gather all existing titles across all days to prevent duplicates
        // We use titles as the primary key for uniqueness for simplicity
        const existingTitles = data.days.flatMap(day => day.items.map(i => i.title));

        setFlippingItem({ dayIndex: dayIdx, itemIndex: itemIdx });

        try {
            const newItem = await getAlternativeActivity(
                originalItem,
                data.destination,
                formData.groupDescription || '',
                nextItem?.location,
                existingTitles, // NEW arg: Pass the list of current activities
                lang
            );

            // Update state
            const newData = { ...data };
            newData.days[dayIdx].items[itemIdx] = newItem;
            setData(newData);
            // Update focus to new item so map updates
            setFocusedItem(newItem);
        } catch (e) {
            console.error("Flip failed", e);
            alert(lang === 'zh' ? "找不到替代方案，请稍后再试。" : "Could not find an alternative. Please try again.");
        } finally {
            setFlippingItem(null);
        }
    };

    const getGoogleMapsUrl = (item: ItineraryItem) => {
        return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent((item.title || '') + ' ' + (item.location || ''))}`;
    };

    return (
        <div className="h-screen flex flex-col md:flex-row bg-sand-50 text-cosmos-900 overflow-hidden font-sans relative">
            
            <ContextPanel formData={formData} isOpen={showContext} onClose={() => setShowContext(false)} lang={lang} />
            
            {selectedItemForPostcard && (
                <PostcardModal 
                    item={selectedItemForPostcard} 
                    userPhoto={formData.imageBase64}
                    onClose={() => setSelectedItemForPostcard(null)}
                    lang={lang} 
                />
            )}

            {/* LEFT PANEL: CONTENT (Order 2 Mobile, Order 1 Desktop) */}
            <div 
                ref={scrollContainerRef}
                className="w-full md:w-[45%] lg:w-[42%] h-full flex flex-col overflow-y-auto bg-sand-50 relative z-20 order-2 md:order-1 shadow-[4px_0_24px_rgba(0,0,0,0.02)] no-scrollbar"
            >
                {/* Fixed Header */}
                <div className="sticky top-0 z-40 bg-sand-50/95 backdrop-blur-xl border-b border-cosmos-200/50 px-6 py-4 flex justify-between items-center transition-all">
                    <div className="flex gap-2">
                        <button onClick={onBack} className="flex items-center gap-2 text-sm font-medium hover:bg-white/60 transition-colors bg-white/40 px-3 py-1.5 rounded-full border border-cosmos-200/50 text-cosmos-700 shadow-sm">
                            <ArrowLeft size={16} /> <span className="hidden sm:inline">{t.edit}</span>
                        </button>
                        <button onClick={handleExport} className="flex items-center gap-2 text-sm font-medium hover:bg-blue-50 transition-colors bg-blue-500/5 px-3 py-1.5 rounded-full border border-blue-500/10 text-blue-600 shadow-sm">
                            <FileText size={16} /> <span className="hidden sm:inline">{t.export}</span>
                        </button>
                    </div>
                    
                    <button onClick={() => setShowContext(true)} className="flex items-center gap-2 text-sm font-medium hover:bg-white/60 transition-colors bg-white/40 px-3 py-1.5 rounded-full border border-cosmos-200/50 text-cosmos-700 shadow-sm">
                        <UserCircle size={16} /> {t.context}
                    </button>
                </div>

                {/* Main Content Area */}
                <div className="px-6 md:px-8 py-8">
                     <div className="mb-8">
                         <div className="flex items-start justify-between mb-4">
                            <h1 className="text-3xl md:text-4xl font-bold tracking-tight text-cosmos-900">{data.destination}</h1>
                            <div className="text-right">
                                <p className="text-[10px] text-cosmos-500 font-bold tracking-wider uppercase">{t.totalCost}</p>
                                <p className="text-xl font-light text-cosmos-800">{data.totalEstimatedCost}</p>
                            </div>
                         </div>
                         <p className="text-cosmos-600 leading-relaxed bg-white/50 p-5 rounded-2xl border border-white/60 shadow-sm text-sm md:text-base">
                             {data.summary}
                         </p>
                     </div>

                     {/* Sticky Day Selector */}
                     {safeDays.length > 0 ? (
                        <>
                            <div className="sticky top-[72px] z-30 -mx-6 md:-mx-8 px-6 md:px-8 bg-sand-50/95 backdrop-blur-md py-4 border-b border-cosmos-200/50 overflow-x-auto no-scrollbar flex gap-3 mb-8">
                                {safeDays.map((day, idx) => (
                                    <button
                                        key={idx}
                                        onClick={() => {
                                            setActiveDay(idx);
                                            const headerHeight = 180;
                                            scrollContainerRef.current?.scrollTo({ top: headerHeight, behavior: 'smooth' });
                                        }}
                                        className={`whitespace-nowrap px-4 py-2 rounded-full text-sm font-medium transition-all duration-300 flex-shrink-0 ${
                                            activeDay === idx 
                                            ? 'bg-cosmos-500 text-white shadow-lg shadow-cosmos-500/30 transform scale-105' 
                                            : 'bg-white/60 border border-white text-cosmos-600 hover:bg-white hover:text-cosmos-900'
                                        }`}
                                    >
                                        Day {day.day} <span className="opacity-60 mx-1">•</span> {day.theme}
                                    </button>
                                ))}
                            </div>

                             {/* Timeline Items */}
                             <div className="pb-24">
                                {activeItems.map((item, index) => {
                                    const isLastItem = index === activeItems.length - 1;
                                    const isFocused = focusedItem === item;
                                    const isFlipping = flippingItem?.dayIndex === activeDay && flippingItem?.itemIndex === index;
                                    
                                    const iconType = getItemIconType(item, index, activeItems.length);
                                    const dayNumber = activeDayData?.day || 1;

                                    // Determine if this item can be flipped (usually not transit/hotel arrival/departures which are structural)
                                    // A simple heuristic: 'activity', 'food', 'relax' types are good candidates.
                                    const canFlip = ['activity', 'food', 'relax'].includes(item.type) && iconType === 'default';

                                    return (
                                        <div 
                                            key={index} 
                                            ref={(el) => {
                                                if (el) itemRefs.current.set(item, el);
                                                else itemRefs.current.delete(item);
                                            }}
                                            className={`relative pl-6 pb-12 group transition-opacity duration-500 ${isFocused ? 'opacity-100' : 'opacity-70 hover:opacity-100'}`}
                                            onClick={() => setFocusedItem(item)}
                                        >
                                            {/* Timeline Graphics */}
                                            {index !== activeItems.length - 1 && (
                                                <div className="absolute left-[9px] top-8 bottom-0 w-[2px] bg-gradient-to-b from-cosmos-200 to-transparent" />
                                            )}

                                            <div className={`absolute left-0 top-1.5 w-5 h-5 rounded-full border-2 transition-all duration-300 flex items-center justify-center z-10 ${
                                                isFocused ? 'border-cosmos-400 bg-cosmos-400 scale-125 shadow-lg' : 'border-cosmos-300 bg-sand-50'
                                            }`}>
                                               {iconType === 'plane' ? (
                                                   <Plane size={10} className={isFocused ? 'text-white' : 'text-cosmos-500'} fill="currentColor" />
                                               ) : iconType === 'hotel' ? (
                                                   <BedDouble size={10} className={isFocused ? 'text-white' : 'text-cosmos-500'} fill="currentColor" />
                                               ) : index === 0 ? (
                                                   // First item logic: Day 1 = Home/Arrival, Day > 1 = Sun/Start
                                                   dayNumber > 1 ? (
                                                      <Sun size={10} className={isFocused ? 'text-white' : 'text-cosmos-400'} fill="currentColor" />
                                                   ) : (
                                                      <Home size={10} className={isFocused ? 'text-white' : 'text-cosmos-400'} fill="currentColor" />
                                                   )
                                               ) : (
                                                   (isFocused) ? null : <div className="w-1.5 h-1.5 rounded-full bg-cosmos-300" />
                                               )}
                                               {isFocused && iconType === 'default' && index !== 0 && <span className="text-[9px] font-bold text-white">{index}</span>}
                                            </div>

                                            {/* Card Content */}
                                            <div className={`transition-all duration-300 ${isFocused ? 'translate-x-1' : ''}`}>
                                                <div className={`p-5 rounded-2xl border transition-all duration-300 relative overflow-hidden ${
                                                    isFocused 
                                                    ? 'bg-white border-white shadow-[0_4px_20px_rgb(0,0,0,0.06)]' 
                                                    : 'bg-white/40 border-transparent hover:bg-white/60 hover:shadow-sm'
                                                }`}>
                                                    {isFlipping && (
                                                        <div className="absolute inset-0 bg-white/80 z-20 flex items-center justify-center backdrop-blur-sm">
                                                            <div className="flex flex-col items-center text-cosmos-600 animate-pulse">
                                                                <RefreshCw size={24} className="animate-spin mb-2" />
                                                                <span className="text-xs font-medium">Flipping...</span>
                                                            </div>
                                                        </div>
                                                    )}

                                                    <div className="flex justify-between items-start gap-4">
                                                        <div className="flex-1">
                                                            <div className="flex items-center gap-3 mb-2">
                                                                <span className={`text-xs font-mono font-bold tracking-wider ${isFocused ? 'text-cosmos-500' : 'text-cosmos-400'}`}>{item.time}</span>
                                                                {item.type === 'food' && <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-orange-50 text-orange-600">Dining</span>}
                                                                {item.type === 'activity' && <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-emerald-50 text-emerald-600">Activity</span>}
                                                                {item.type === 'relax' && <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-purple-50 text-purple-600">Relax</span>}
                                                                {item.type === 'transit' && <span className="px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider bg-gray-100 text-gray-500">Transit</span>}
                                                            </div>
                                                            
                                                            <h3 className="text-lg font-bold text-cosmos-900 mb-1">{item.title}</h3>
                                                            <div className="flex items-center gap-1.5 text-xs text-cosmos-500 mb-3">
                                                                <MapPin size={12} className="shrink-0"/> <span className="line-clamp-1">{item.location}</span>
                                                            </div>

                                                            <p className="text-sm text-cosmos-700 leading-relaxed mb-4">{item.description}</p>
                                                            
                                                            <div className="flex flex-wrap gap-2 mb-4">
                                                                <button 
                                                                    onClick={(e) => { e.stopPropagation(); setSelectedItemForPostcard(item); }}
                                                                    className="flex items-center gap-1.5 text-xs font-medium text-cosmos-600 hover:text-cosmos-700 bg-blue-50 hover:bg-blue-100 px-3 py-1.5 rounded-lg transition-colors"
                                                                >
                                                                    <Camera size={13} /> Postcard
                                                                </button>
                                                                <a 
                                                                    href={getGoogleMapsUrl(item)}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    onClick={(e) => e.stopPropagation()}
                                                                    className="flex items-center gap-1.5 text-xs font-medium text-cosmos-600 hover:text-cosmos-900 bg-white border border-cosmos-100 hover:border-cosmos-300 px-3 py-1.5 rounded-lg transition-colors"
                                                                >
                                                                    <MapIcon size={13} /> Map
                                                                </a>
                                                                
                                                                {/* Flip Button */}
                                                                {canFlip && (
                                                                     <button 
                                                                        onClick={(e) => { 
                                                                            e.stopPropagation(); 
                                                                            handleFlipItem(activeDay, index);
                                                                        }}
                                                                        disabled={!!flippingItem}
                                                                        title={lang === 'zh' ? "换一换" : "Swap Activity"}
                                                                        className="flex items-center gap-1.5 text-xs font-medium text-purple-600 hover:text-purple-800 bg-purple-50 hover:bg-purple-100 border border-purple-100 px-3 py-1.5 rounded-lg transition-colors"
                                                                    >
                                                                        <RefreshCw size={13} /> {lang === 'zh' ? "换一换" : "Flip"}
                                                                    </button>
                                                                )}

                                                                {item.website && (
                                                                    <a 
                                                                        href={item.website}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        onClick={(e) => e.stopPropagation()}
                                                                        className="flex items-center gap-1.5 text-xs font-medium text-cosmos-600 hover:text-cosmos-900 bg-white border border-cosmos-100 hover:border-cosmos-300 px-3 py-1.5 rounded-lg transition-colors"
                                                                    >
                                                                        <ExternalLink size={13} /> {item.website.includes('tripadvisor') ? 'TripAdvisor' : t.website}
                                                                    </a>
                                                                )}
                                                            </div>

                                                            {item.tip && (
                                                                <div className="bg-sand-100/50 p-3 rounded-lg border border-cosmos-100/50 text-xs text-cosmos-600 italic">
                                                                    <span className="not-italic font-bold text-cosmos-500 mr-1">Tip:</span> {item.tip}
                                                                </div>
                                                            )}
                                                        </div>

                                                        {/* Smart Image Thumbnail */}
                                                        <LocationImage item={item} onClick={() => setSelectedItemForPostcard(item)} />
                                                    </div>

                                                    {item.transitToNext && (
                                                        <div className="mt-4 pt-4 border-t border-dashed border-cosmos-200">
                                                             <div className="flex items-center gap-3 text-xs text-cosmos-500">
                                                                 <div className="w-6 h-6 rounded-full bg-cosmos-100 flex items-center justify-center text-cosmos-600 shrink-0">
                                                                     <TransitIcon mode={item.transitToNext.mode} />
                                                                 </div>
                                                                 <div className="flex-1">
                                                                     <span className="font-semibold text-cosmos-700 mr-1">{isLastItem ? t.returnToHotel : t.transitDetails}:</span>
                                                                     {item.transitToNext.details}
                                                                 </div>
                                                                 <div className="text-right whitespace-nowrap">
                                                                     <div className="font-medium text-cosmos-800">{item.transitToNext.duration}</div>
                                                                     <div className="scale-90 opacity-70">{item.transitToNext.distance}</div>
                                                                 </div>
                                                             </div>
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                             </div>
                         </>
                     ) : (
                         <div className="text-center py-20 opacity-50">
                             <p>No itinerary items found. Please try generating again.</p>
                         </div>
                     )}
                </div>
            </div>

            {/* RIGHT PANEL: MAP */}
            <div className="w-full md:w-[55%] lg:w-[58%] h-[40vh] md:h-full relative order-1 md:order-2 bg-sand-50 shadow-inner z-10">
                 <LeafletMap items={activeItems} allItems={allItems} focusedItem={focusedItem} />
                 
                 <div className="absolute top-6 right-6 z-[400] flex flex-col items-end gap-2 pointer-events-none">
                     <div className="bg-white/90 backdrop-blur-md p-4 rounded-2xl shadow-lg border border-white/50 pointer-events-auto animate-in fade-in slide-in-from-top-4 duration-700">
                         <div className="flex items-center gap-3">
                             <div className="p-2 bg-blue-50 rounded-full text-blue-500">
                                 <Cloud size={20} />
                             </div>
                             <div>
                                 <p className="text-2xl font-light text-cosmos-900 leading-none">
                                     {activeDayData?.weatherForecast?.split(' ')[0] || "24°C"}
                                 </p>
                                 <p className="text-[10px] uppercase tracking-wider text-cosmos-500 font-bold mt-1">Forecast</p>
                             </div>
                         </div>
                     </div>
                 </div>
                 
                 <div className="absolute bottom-8 right-8 z-[400] pointer-events-auto">
                     <button 
                        onClick={handleShare}
                        className={`p-3.5 rounded-full shadow-xl transition-all hover:scale-110 flex items-center justify-center ${
                            copied 
                            ? 'bg-green-500 text-white border-green-500' 
                            : 'bg-white hover:bg-gray-50 text-cosmos-900 border-gray-100'
                        }`}
                        title="Copy Link to Share"
                     >
                        {copied ? <Check size={20} /> : <Share2 size={20} />}
                     </button>
                 </div>
            </div>

        </div>
    );
};