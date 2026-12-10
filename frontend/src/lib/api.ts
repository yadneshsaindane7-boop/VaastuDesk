import type { Lead, LeadsListResponse, Property, MessageRecord, PropertyCategory } from "./types";
import { API_BASE } from "./types";

export interface BrokerProfile {
  id: string;
  name: string;
  email: string;
  phone: string;
  agency_name: string;
  city: string;
  created_at?: string;
  updated_at?: string;
}

export interface AuthResponse {
  token: string;
  broker: BrokerProfile;
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function apiFetch<T>(path: string, options?: RequestInit, retries = 2): Promise<T> {
  const url = `${API_BASE}${path}`;
  let lastError: unknown;

  const headers: Record<string, string> = {};
  if (options?.body) {
    headers["Content-Type"] = "application/json";
  }

  for (let attempt = 0; attempt <= retries; attempt++) {
    try {
      const controller = new AbortController();
      const timeoutId = setTimeout(() => controller.abort(), 25000);
      const res = await fetch(url, {
        cache: "no-store",
        ...options,
        headers: {
          ...headers,
          ...(options?.headers as Record<string, string> | undefined),
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        let detail = `API error ${res.status}`;
        try {
          const jsonErr = await res.json();
          if (jsonErr?.detail) detail = String(jsonErr.detail);
        } catch {
          const text = await res.text();
          if (text) detail = text;
        }
        throw new Error(detail);
      }
      return (await res.json()) as T;
    } catch (err) {
      lastError = err;
      const method = (options?.method ?? "GET").toUpperCase();
      if (attempt < retries && method === "GET") {
        await sleep(2000 * (attempt + 1));
        continue;
      }
      throw lastError;
    }
  }
  throw lastError;
}

export async function checkApiHealth(): Promise<boolean> {
  try {
    const res = await apiFetch<{ status: string }>("/", undefined, 2);
    return res.status === "ok" || res.status === "healthy";
  } catch {
    return false;
  }
}

export async function registerBroker(payload: {
  name: string;
  email: string;
  phone: string;
  password: string;
  agency_name?: string;
  city?: string;
}): Promise<AuthResponse> {
  return apiFetch<AuthResponse>(
    "/api/auth/register",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    0
  );
}

export async function loginBroker(payload: {
  identifier: string;
  password: string;
}): Promise<AuthResponse> {
  return apiFetch<AuthResponse>(
    "/api/auth/login",
    {
      method: "POST",
      body: JSON.stringify(payload),
    },
    0
  );
}

export async function fetchCurrentBroker(token: string): Promise<BrokerProfile> {
  const res = await apiFetch<{ broker: BrokerProfile }>(
    "/api/auth/me",
    {
      headers: { Authorization: `Bearer ${token}` },
    },
    1
  );
  return res.broker;
}

export async function updateCurrentBroker(
  token: string,
  payload: Partial<Pick<BrokerProfile, "name" | "email" | "phone" | "agency_name" | "city">>
): Promise<AuthResponse> {
  return apiFetch<AuthResponse>(
    "/api/auth/me",
    {
      method: "PATCH",
      headers: { Authorization: `Bearer ${token}` },
      body: JSON.stringify(payload),
    },
    0
  );
}

export async function fetchLeads(params: {
  category?: string;
  status?: string;
  broker_id?: string;
  page?: number;
  page_size?: number;
}): Promise<LeadsListResponse> {
  const q = new URLSearchParams();
  if (params.category) q.set("category", params.category);
  if (params.status) q.set("status", params.status);
  if (params.broker_id) q.set("broker_id", params.broker_id);
  if (params.page) q.set("page", String(params.page));
  if (params.page_size) q.set("page_size", String(params.page_size));
  const qs = q.toString();
  return apiFetch<LeadsListResponse>(qs ? `/api/leads?${qs}` : "/api/leads");
}

export async function fetchLead(id: string): Promise<Lead> {
  return apiFetch<Lead>(`/api/leads/${id}`);
}

export async function updateLead(id: string, data: Partial<Lead>): Promise<Lead> {
  return apiFetch<Lead>(
    `/api/leads/${id}`,
    {
      method: "PATCH",
      body: JSON.stringify(data),
    },
    0
  );
}

export async function fetchLeadMessages(id: string): Promise<MessageRecord[]> {
  return apiFetch<MessageRecord[]>(`/api/leads/${id}/messages`);
}

export async function fetchProperties(params?: {
  category?: string;
  locality?: string;
  broker_id?: string;
}): Promise<Property[]> {
  const q = new URLSearchParams();
  if (params?.category) q.set("category", params.category);
  if (params?.locality) q.set("locality", params.locality);
  if (params?.broker_id) q.set("broker_id", params.broker_id);
  const qs = q.toString();
  return apiFetch<Property[]>(qs ? `/api/properties?${qs}` : "/api/properties");
}

export interface CreatePropertyPayload {
  title: string;
  category: PropertyCategory;
  locality: string;
  price_inr?: number;
  rent_inr_month?: number;
  area_sqft?: number;
  bedrooms?: number;
  bathrooms?: number;
  parking: boolean;
  furnished: boolean;
  description?: string;
  broker_remarks?: string;
  broker_id?: string;
}

export async function createProperty(data: CreatePropertyPayload): Promise<Property> {
  return apiFetch<Property>(
    "/api/properties",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    0
  );
}

export interface PublicBrokerContact {
  id?: string | null;
  name: string;
  phone: string;
  agency_name: string;
  city: string;
}

export async function fetchPublicBrokerContact(brokerId?: string | null): Promise<PublicBrokerContact> {
  const qs = brokerId ? `?broker=${encodeURIComponent(brokerId)}` : "";
  return apiFetch<PublicBrokerContact>(`/api/auth/public-broker${qs}`, undefined, 1);
}

export interface PublicInquiryPayload {
  name: string;
  phone: string;
  intent_type?: "BUY" | "RENT" | "INVEST";
  category?: PropertyCategory;
  preferred_locality?: string;
  budget_lakhs?: number;
  urgency?: "HIGH" | "MEDIUM" | "LOW";
  message: string;
  broker_id?: string;
}

export interface PublicInquiryResponse {
  lead: Lead;
  auto_reply: string;
  whatsapp_sent: boolean;
}

export async function submitPublicInquiry(data: PublicInquiryPayload): Promise<PublicInquiryResponse> {
  return apiFetch<PublicInquiryResponse>(
    "/api/leads/public",
    {
      method: "POST",
      body: JSON.stringify(data),
    },
    0
  );
}

export async function downloadLeadsExcel(params?: {
  category?: string;
  status?: string;
  broker_id?: string;
}): Promise<void> {
  const qs = new URLSearchParams();
  if (params?.category && params.category !== "ALL") qs.set("category", params.category);
  if (params?.status) qs.set("status", params.status);
  if (params?.broker_id) qs.set("broker_id", params.broker_id);
  const queryStr = qs.toString() ? `?${qs.toString()}` : "";

  const baseUrl = (process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000").replace(/\/+$/, ""); const res = await fetch(`${baseUrl}/api/leads/export/excel${queryStr}`);
  if (!res.ok) {
    throw new Error(`Excel export failed (${res.status})`);
  }
  const blob = await res.blob();
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement("a");
  const dateStamp = new Date().toISOString().slice(0, 10);
  link.href = url;
  link.download = `VaastuDesk_Client_Leads_${dateStamp}.xlsx`;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}