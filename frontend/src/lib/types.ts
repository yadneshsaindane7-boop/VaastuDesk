export type PropertyCategory = "1BHK" | "2BHK" | "3BHK" | "Commercial" | "Plot" | "Rent";
export type LeadStatus = "NEW" | "CONTACTED" | "SITE_VISIT" | "NEGOTIATION" | "CLOSED" | "COLD";
export type IntentType = "BUY" | "SELL" | "RENT" | "INVEST" | "INQUIRY" | "UNKNOWN";
export type UrgencyLevel = "HIGH" | "MEDIUM" | "LOW" | "UNKNOWN";

export interface Lead {
  id: string;
  phone: string;
  name?: string;
  whatsapp_wa_id?: string;
  raw_message: string;
  category?: PropertyCategory;
  intent_type: IntentType;
  preferred_locality?: string;
  budget_inr_min?: number;
  budget_inr_max?: number;
  urgency: UrgencyLevel;
  status: LeadStatus;
  broker_notes?: string;
  broker_called_at?: string;
  site_visit_date?: string;
  parsed_json?: Record<string, unknown>;
  source: string;
  firebase_alert_id?: string;
  created_at: string;
  updated_at: string;
}

export interface LeadsListResponse {
  total: number;
  page: number;
  page_size: number;
  items: Lead[];
}

export interface Property {
  id: string;
  title: string;
  category: PropertyCategory;
  locality: string;
  price_inr?: number;
  rent_inr_month?: number;
  area_sqft?: number;
  floor_number?: number;
  total_floors?: number;
  bedrooms?: number;
  bathrooms?: number;
  parking: boolean;
  furnished: boolean;
  description?: string;
  broker_remarks?: string;
  is_available: boolean;
  broker_id?: string | null;
  images: string[];
  created_at: string;
  updated_at: string;
}

export interface MessageRecord {
  id: string;
  lead_id: string;
  direction: "INBOUND" | "OUTBOUND";
  message_text: string;
  wa_message_id?: string;
  sent_at: string;
}

export interface LiveAlert {
  id: string;
  lead_id: string;
  phone: string;
  name?: string;
  category?: PropertyCategory;
  raw_message: string;
  status: string;
  read: boolean;
  created_at: string;
}

export const ALL_CATEGORIES: PropertyCategory[] = [
  "1BHK", "2BHK", "3BHK", "Commercial", "Plot", "Rent",
];

export const STATUS_LABELS: Record<LeadStatus, string> = {
  NEW:         "New",
  CONTACTED:   "Contacted",
  SITE_VISIT:  "Site Visit",
  NEGOTIATION: "Negotiation",
  CLOSED:      "Closed",
  COLD:        "Cold",
};

export const STATUS_COLORS: Record<LeadStatus, string> = {
  NEW:         "bg-blue-100 text-blue-800",
  CONTACTED:   "bg-yellow-100 text-yellow-800",
  SITE_VISIT:  "bg-purple-100 text-purple-800",
  NEGOTIATION: "bg-orange-100 text-orange-800",
  CLOSED:      "bg-green-100 text-green-800",
  COLD:        "bg-gray-100 text-gray-600",
};

export const URGENCY_COLORS: Record<UrgencyLevel, string> = {
  HIGH:    "text-red-600",
  MEDIUM:  "text-yellow-600",
  LOW:     "text-green-600",
  UNKNOWN: "text-gray-400",
};

export const CATEGORY_EMOJI: Record<PropertyCategory, string> = {
  "1BHK":       "🏠",
  "2BHK":       "🏡",
  "3BHK":       "🏘️",
  "Commercial": "🏢",
  "Plot":       "🌱",
  "Rent":       "🔑",
};

export function formatBudget(min?: number, max?: number): string {
  const fmt = (n: number) => {
    if (n >= 1_00_00_000) return `₹${(n / 1_00_00_000).toFixed(1)}Cr`;
    if (n >= 1_00_000)    return `₹${(n / 1_00_000).toFixed(1)}L`;
    return `₹${n.toLocaleString("en-IN")}`;
  };
  if (min && max) return `${fmt(min)} – ${fmt(max)}`;
  if (max) return `Up to ${fmt(max)}`;
  if (min) return `From ${fmt(min)}`;
  return "Not specified";
}

function normalizeApiBase(raw?: string): string {
  const value = (raw ?? "http://localhost:8000").trim();
  const mdMatch = value.match(/\((https?:\/\/[^)]+)\)/);
  const cleanUrl = mdMatch ? mdMatch[1] : value;
  return cleanUrl.replace(/\/+$/, "");
}

export const API_BASE = normalizeApiBase(process.env.NEXT_PUBLIC_API_URL);