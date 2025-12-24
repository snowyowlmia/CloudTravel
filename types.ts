
export enum Pace {
  RELAXED = 'Relaxed',
  MODERATE = 'Moderate',
  FAST = 'Fast Paced'
}

export enum Budget {
  ECONOMY = 'Economy',
  STANDARD = 'Standard',
  LUXURY = 'Luxury'
}

export type TripType = 'Solo' | 'Partner' | 'Friends' | 'Family';

export interface TravelFormData {
  destination: string;
  dateRange: string;
  budget: Budget;
  pace: Pace;
  groupDescription: string;
  interests: string;
  imageBase64?: string;
  // New fields
  tripType?: TripType;
  hasPets?: boolean;
}

export interface TransitInfo {
  mode: string; // e.g., 'walk', 'bus', 'taxi', 'metro'
  duration: string;
  distance: string;
  details: string; // e.g. "Take Bus 55"
}

export interface ItineraryItem {
  time: string;
  title: string;
  description: string;
  location: string;
  type: 'food' | 'activity' | 'relax' | 'transit';
  estimatedCost?: string;
  tip?: string;
  lat?: number;
  lng?: number;
  website?: string;
  imageUrl?: string; // New: Public image URL
  reviewUrl?: string; // New: Link to reviews (TripAdvisor/Google Maps)
  transitToNext?: TransitInfo; // Info on how to get to the NEXT item
}

export interface ItineraryDay {
  day: number;
  date?: string;
  theme: string;
  weatherForecast?: string; // Simulated
  items: ItineraryItem[];
}

export interface ItineraryResult {
  destination: string;
  totalEstimatedCost: string;
  summary: string;
  days: ItineraryDay[];
}

export interface ChatMessage {
  role: 'user' | 'model';
  text: string;
}