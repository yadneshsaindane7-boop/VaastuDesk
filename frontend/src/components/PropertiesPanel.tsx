"use client";

import { useState, useEffect, useCallback } from "react";
import { fetchProperties, createProperty } from "@/lib/api";
import type { Property, PropertyCategory } from "@/lib/types";
import { ALL_CATEGORIES, formatBudget } from "@/lib/types";

interface PropertiesPanelProps {
  activeTab: "ALL" | PropertyCategory;
  brokerId: string;
}

export function PropertiesPanel({ activeTab, brokerId }: PropertiesPanelProps) {
  const [properties, setProperties] = useState<Property[]>([]);
  const [localityFilter, setLocalityFilter] = useState("");
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [saving, setSaving] = useState(false);

  const [title, setTitle] = useState("");
  const [category, setCategory] = useState<PropertyCategory>("2BHK");
  const [locality, setLocality] = useState("Baner");
  const [priceLakhs, setPriceLakhs] = useState("");
  const [rentMonthly, setRentMonthly] = useState("");
  const [areaSqft, setAreaSqft] = useState("");
  const [parking, setParking] = useState(true);
  const [furnished, setFurnished] = useState(false);
  const [description, setDescription] = useState("");

  const loadProperties = useCallback(async () => {
    setLoading(true);
    try {
      const list = await fetchProperties({
        category: activeTab === "ALL" ? undefined : activeTab,
        locality: localityFilter.trim() || undefined,
        broker_id: brokerId,
      });
      setProperties(list);
    } catch (err) {
      console.error("Failed to fetch properties:", err);
    } finally {
      setLoading(false);
    }
  }, [activeTab, localityFilter, brokerId]);

  useEffect(() => {
    void loadProperties();
  }, [loadProperties]);

  const handleAddSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !locality.trim()) return;
    setSaving(true);
    try {
      const created = await createProperty({
        title: title.trim(),
        category,
        locality: locality.trim(),
        price_inr: priceLakhs ? Math.round(parseFloat(priceLakhs) * 100000) : undefined,
        rent_inr_month: rentMonthly ? parseInt(rentMonthly, 10) : undefined,
        area_sqft: areaSqft ? parseFloat(areaSqft) : undefined,
        parking,
        furnished,
        description: description.trim() || undefined,
        broker_id: brokerId,
      });
      setProperties((prev) => [created, ...prev]);
      setShowAddModal(false);
      setTitle("");
      setPriceLakhs("");
      setRentMonthly("");
      setAreaSqft("");
      setDescription("");
    } catch (err) {
      console.error("Failed to create property:", err);
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="max-w-7xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 rounded-2xl border border-slate-200 bg-white p-4 shadow-xs sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-lg font-bold text-slate-900">
            {activeTab === "ALL" ? "Pune Property Inventory" : `${activeTab} Listings`}
          </h1>
          <p className="text-xs text-slate-500">
            {properties.length} verified active listing{properties.length === 1 ? "" : "s"} available for lead matching
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <input
            type="text"
            value={localityFilter}
            onChange={(e) => setLocalityFilter(e.target.value)}
            placeholder="Filter Pune locality (Baner, Wakad...)"
            className="rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2 text-xs text-slate-800 placeholder-slate-400 focus:bg-white focus:outline-none focus:ring-2 focus:ring-emerald-500"
          />
          <button
            onClick={() => setShowAddModal(true)}
            className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 shadow-xs"
          >
            + Add Property
          </button>
        </div>
      </div>

      {loading && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {[...Array(3)].map((_, i) => (
            <div key={i} className="h-44 rounded-2xl bg-white animate-pulse border border-slate-200" />
          ))}
        </div>
      )}

      {!loading && properties.length === 0 && (
        <div className="flex flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center px-4">
          <p className="text-sm font-semibold text-slate-800">No properties in inventory yet</p>
          <p className="text-xs text-slate-500 mt-1 max-w-md">
            Add your Pune flats, commercial offices, or plots here so VaastuDesk can match them inside buyer lead drawers.
          </p>
          <button
            onClick={() => setShowAddModal(true)}
            className="mt-4 rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white hover:bg-slate-800"
          >
            + Add First Pune Listing
          </button>
        </div>
      )}

      {!loading && properties.length > 0 && (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {properties.map((prop) => (
            <div
              key={prop.id}
              className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs hover:border-emerald-400/70 transition-all"
            >
              <div>
                <div className="flex items-center justify-between gap-2">
                  <span className="rounded-md bg-slate-900 px-2.5 py-0.5 text-[11px] font-bold text-emerald-400">
                    {prop.category}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">{prop.locality}</span>
                </div>
                <h3 className="mt-3 text-base font-bold text-slate-900">{prop.title}</h3>
                {prop.description && (
                  <p className="mt-1.5 text-xs text-slate-500 line-clamp-2">{prop.description}</p>
                )}
              </div>

              <div className="mt-4 pt-3 border-t border-slate-100 flex items-center justify-between">
                <div>
                  <p className="text-[10px] uppercase tracking-wider text-slate-400 font-semibold">Asking Price</p>
                  <p className="text-sm font-bold text-slate-900">
                    {prop.price_inr
                      ? formatBudget(undefined, prop.price_inr)
                      : prop.rent_inr_month
                      ? `₹${prop.rent_inr_month.toLocaleString("en-IN")}/mo`
                      : "Price on Request"}
                  </p>
                </div>
                <div className="flex items-center gap-1.5 text-[11px] font-medium text-slate-600">
                  {prop.area_sqft && <span className="rounded bg-slate-100 px-2 py-1">{prop.area_sqft} sq.ft</span>}
                  {prop.parking && <span className="rounded bg-slate-100 px-2 py-1">Parking</span>}
                </div>
              </div>
            </div>
          ))}
        </div>
      )}

      {showAddModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 p-4 backdrop-blur-xs">
          <form
            onSubmit={handleAddSubmit}
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-2xl border border-slate-200 space-y-4"
          >
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-bold text-slate-900">Add Pune Property Listing</h2>
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="text-slate-400 hover:text-slate-700 text-sm font-bold"
              >
                Close
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Property Title</label>
                <input
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., 2BHK Luxury Flat in Panchshil Towers"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Segment</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as PropertyCategory)}
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm bg-white"
                >
                  {ALL_CATEGORIES.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Pune Locality</label>
                <input
                  required
                  value={locality}
                  onChange={(e) => setLocality(e.target.value)}
                  placeholder="Baner, Wakad, Kharadi..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Sale Price (in Lakhs)</label>
                <input
                  type="number"
                  step="0.5"
                  value={priceLakhs}
                  onChange={(e) => setPriceLakhs(e.target.value)}
                  placeholder="e.g., 85"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Carpet Area (sq.ft)</label>
                <input
                  type="number"
                  value={areaSqft}
                  onChange={(e) => setAreaSqft(e.target.value)}
                  placeholder="e.g., 980"
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                />
              </div>
              {category === "Rent" && (
                <div className="sm:col-span-2">
                  <label className="block text-xs font-semibold text-slate-700 mb-1">Monthly Rent (INR)</label>
                  <input
                    type="number"
                    value={rentMonthly}
                    onChange={(e) => setRentMonthly(e.target.value)}
                    placeholder="e.g., 28000"
                    className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm"
                  />
                </div>
              )}
              <div className="sm:col-span-2 flex items-center gap-5 pt-1">
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input type="checkbox" checked={parking} onChange={(e) => setParking(e.target.checked)} />
                  Covered Parking
                </label>
                <label className="flex items-center gap-2 text-xs font-medium text-slate-700">
                  <input type="checkbox" checked={furnished} onChange={(e) => setFurnished(e.target.checked)} />
                  Furnished
                </label>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-xs font-semibold text-slate-700 mb-1">Highlights</label>
                <textarea
                  rows={2}
                  value={description}
                  onChange={(e) => setDescription(e.target.value)}
                  placeholder="East-facing, balcony view, near IT park..."
                  className="w-full rounded-xl border border-slate-200 px-3 py-2 text-sm resize-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2.5 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setShowAddModal(false)}
                className="rounded-xl border border-slate-200 px-4 py-2 text-xs font-semibold text-slate-600"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={saving}
                className="rounded-xl bg-emerald-600 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-50"
              >
                {saving ? "Saving..." : "Save Listing"}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}