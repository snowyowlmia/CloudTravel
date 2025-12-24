import LZString from 'lz-string';
import { ItineraryResult, TravelFormData } from '../types';

export const encodeStateToUrl = (itinerary: ItineraryResult, formData: TravelFormData): string => {
  // We only store the essential data to recreate the view
  // IMPORTANT: Remove large data like base64 images to keep URL length manageable and avoid "Invalid URL" errors
  const cleanFormData = { ...formData };
  delete cleanFormData.imageBase64; 

  const state = { 
    i: itinerary, 
    f: cleanFormData 
  };
  const json = JSON.stringify(state);
  // Compress to a URL-safe string
  const compressed = LZString.compressToEncodedURIComponent(json);
  
  const url = new URL(window.location.href);
  url.searchParams.set('s', compressed);
  return url.toString();
};

export const decodeStateFromUrl = (): { itinerary: ItineraryResult, formData: TravelFormData } | null => {
  const url = new URL(window.location.href);
  const compressed = url.searchParams.get('s');
  if (!compressed) return null;
  
  try {
    const json = LZString.decompressFromEncodedURIComponent(compressed);
    if (!json) return null;
    const state = JSON.parse(json);
    
    // Simple validation
    if (!state.i || !state.f) return null;
    
    return { itinerary: state.i, formData: state.f };
  } catch (e) {
    console.error("Failed to parse share URL", e);
    return null;
  }
};