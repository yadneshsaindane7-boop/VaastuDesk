// API client for VaastuDesk backend
import type { Lead, LeadsListResponse, Property, MessageRecord, LeadStatus } from "./types";
import { API_BASE } from "./types";

async function apiFetch<T>(path: string, options?: RequestInit): Promise<T> {
  const url = `${API_BASE}${path}`;
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  if (!res.ok) {
    const text = await res.text();
    throw new Error(`API error ${res.status}: ${text}`);
  }
  return res.json() as Promise<T>;
}

export async function fetchLeads(params: {
  category?: string;
  status?: string;
  page?: number;
  page_size?: number;
}): Promise<LeadsListResponse> {
  const q = new URLSearchParams();
  if (params.category)  q.set("category", params.category);
  if (params.status)    q.set("status", params.status);
  if (params.page)      q.set("page", String(params.page));
  if (params.page_size) q.set("page_size", String(params.page_size));
  return apiFetch<LeadsListResponse>(`/api/leads?${q.toString()}`);
}

export async function fetchLead(id: string): Promise<Lead> {
  return apiFetch<Lead>(`/api/leads/${id}`);
}

export async function updateLead(id: string, data: Partial<Lead>): Promise<Lead> {
  return apiFetch<Lead>(`/api/leads/${id}`, {
    method: "PATCH",
    body: JSON.stringify(data),
  });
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
  return apiFetch<Property[]>(`/api/properties?${q.toString()}`);
}
