import type { Lead, LeadsListResponse, Property, MessageRecord, PropertyCategory } from "./types";
import { API_BASE } from "./types";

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
        ...options,
        headers: {
          ...headers,
          ...(options?.headers as Record<string, string> | undefined),
        },
        signal: controller.signal,
      });
      clearTimeout(timeoutId);

      if (!res.ok) {
        const text = await res.text();
        throw new Error(`API error ${res.status}: ${text}`);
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
    const res = await apiFetch<{ status: string }>("/health", undefined, 1);
    return res.status === "healthy";
  } catch {
    return false;
  }
}

export async function fetchLeads(params: {
  category?: string;
  status?: string;
  page?: number;
  page_size?: number;
}): Promise<LeadsListResponse> {
  const q = new URLSearchParams();
  if (params.category) q.set("category", params.category);
  if (params.status) q.set("status", params.status);
  if (params.page) q.set("page", String(params.page));
  if (params.page_size) q.set("page_size", String(params.page_size));
  const qs = q.toString();
  return apiFetch<LeadsListResponse>(qs ? `/api/leads?${qs}` : "/api/leads");
}

export async function fetchLead(id: string): Promise<Lead> {
  return apiFetch<Lead>(`/api/leads/${id}`);
}

export async function updateLead(id: string, data: Partial<Lead>): Promise<Lead> {
  return apiFetch<Lead>(`/api/leads/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  }, 0);
}

export async function fetchLeadMessages(id: string): Promise<MessageRecord[]> {
  return apiFetch<MessageRecord[]>(`/api/leads/${id}/messages`);
}

export async function fetchProperties(params?: {
  category?: string;
  locality?: string;
}): Promise<Property[]> {
  const q = new URLSearchParams();
  if (params?.category) q.set("category", params.category);
  if (params?.locality) q.set("locality", params.locality);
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
}

export async function createProperty(data: CreatePropertyPayload): Promise<Property> {
  return apiFetch<Property>("/api/properties", {
    method: "POST",
    body: JSON.stringify(data),
  }, 0);
}