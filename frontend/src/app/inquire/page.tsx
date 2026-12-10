"use client";

import { useState, useEffect, useRef } from "react";
import {
  fetchProperties,
  fetchPublicBrokerContact,
  submitPublicInquiry,
  type PublicBrokerContact,
  type PublicInquiryResponse,
} from "@/lib/api";
import type { Property, PropertyCategory } from "@/lib/types";

const POPULAR_LOCALITIES = [
  "Baner",
  "Balewadi",
  "Wakad",
  "Hinjewadi",
  "Kharadi",
  "Viman Nagar",
  "Kothrud",
  "Hadapsar",
  "Pimple Saudagar",
];

function formatPrice(inr?: number | null): string {
  if (!inr) return "Price on Request";
  if (inr >= 10_000_000) return `₹${(inr / 10_000_000).toFixed(2)} Cr`;
  if (inr >= 100_000) return `₹${(inr / 100_000).toFixed(1)} L`;
  return `₹${inr.toLocaleString("en-IN")}`;
}

export default function PublicClientPortalPage() {
  const formRef = useRef<HTMLDivElement | null>(null);

  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [intentType, setIntentType] = useState<"BUY" | "RENT" | "INVEST">("BUY");
  const [category, setCategory] = useState<PropertyCategory>("3BHK");
  const [locality, setLocality] = useState("");
  const [budgetValue, setBudgetValue] = useState("");
  const [urgency, setUrgency] = useState<"HIGH" | "MEDIUM" | "LOW">("HIGH");
  const [message, setMessage] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<PublicInquiryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [featuredProps, setFeaturedProps] = useState<Property[]>([]);
  const [activeListingModal, setActiveListingModal] = useState<Property | null>(null);
  const [selectedListing, setSelectedListing] = useState<Property | null>(null);

  const [brokerContact, setBrokerContact] = useState<PublicBrokerContact>({
    name: "Principal Broker",
    phone: "",
    agency_name: "VaastuDesk Realty",
    city: "Pune",
  });

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const brokerParam = params.get("broker");
    void fetchPublicBrokerContact(brokerParam)
      .then((contact) => {
        setBrokerContact(contact);
        const resolvedId = brokerParam || contact.id || undefined;
        return fetchProperties(resolvedId ? { broker_id: resolvedId } : undefined);
      })
      .then((list) => setFeaturedProps(list))
      .catch(() => {});
  }, []);

  function handleSelectListingForInquiry(prop: Property) {
    setSubmissionResult(null);
    setSelectedListing(prop);
    setCategory(prop.category);
    setLocality(prop.locality || "");
    if (prop.rent_inr_month && !prop.price_inr) {
      setIntentType("RENT");
      setBudgetValue(String(Math.round(prop.rent_inr_month / 1000)));
    } else if (prop.price_inr) {
      setIntentType("BUY");
      setBudgetValue(String(Number((prop.price_inr / 100_000).toFixed(1))));
    } else {
      setBudgetValue("");
    }
    // Keep Specific Requirements empty so only placeholder is shown
    setMessage("");
    setActiveListingModal(null);

    setTimeout(() => {
      formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
    }, 80);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const numericBudget = Number(budgetValue);
      const budgetLakhs =
        Number.isFinite(numericBudget) && numericBudget > 0
          ? intentType === "RENT"
            ? numericBudget / 100
            : numericBudget
          : undefined;

      const locLabel = locality.trim() || brokerContact.city || "preferred locality";
      const budgetText = budgetValue.trim()
        ? intentType === "RENT"
          ? ` around ₹${budgetValue}k/month`
          : ` around ₹${budgetValue} Lakhs`
        : "";

      const propertyPrefix = selectedListing
        ? `[Property: ${selectedListing.title} in ${selectedListing.locality}] `
        : "";

      const fallbackSummary =
        intentType === "RENT"
          ? `${propertyPrefix}Looking to rent/lease a ${category} in ${locLabel}${budgetText}.`
          : intentType === "INVEST"
          ? `${propertyPrefix}Looking to invest in a ${category} in ${locLabel}${budgetText}.`
          : `${propertyPrefix}Looking to buy a ${category} in ${locLabel}${budgetText}.`;

      const finalMessage = message.trim()
        ? `${propertyPrefix}${message.trim()}`
        : fallbackSummary;

      const res = await submitPublicInquiry({
        name,
        phone,
        intent_type: intentType,
        category,
        preferred_locality: locality.trim() || undefined,
        budget_lakhs: budgetLakhs,
        urgency,
        message: finalMessage,
        broker_id: selectedListing?.broker_id || brokerContact.id || undefined,
      });
      setSubmissionResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not submit your inquiry. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  function handleReset() {
    setSubmissionResult(null);
    setSelectedListing(null);
    setName("");
    setPhone("");
    setLocality("");
    setBudgetValue("");
    setMessage("");
  }

  const brokerWaDigits = brokerContact.phone.replace(/\D/g, "");
  const clientWaHref = brokerWaDigits
    ? `https://wa.me/${brokerWaDigits}?text=${encodeURIComponent(
        `Hi ${brokerContact.name}, I just submitted my ${category} (${intentType}) inquiry${
          locality.trim() ? ` for ${locality.trim()}` : ""
        } on ${brokerContact.agency_name}. My name is ${name}.`
      )}`
    : null;

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <header className="bg-slate-950 text-white border-b border-slate-800">
        <div className="max-w-5xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-emerald-500/15 border border-emerald-500/30 text-emerald-400">
              <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                <path strokeLinecap="round" strokeLinejoin="round" d="M3 21h18M5 21V7l7-4 7 4v14M9 21v-6h6v6" />
              </svg>
            </div>
            <div>
              <span className="font-bold text-base tracking-tight">{brokerContact.agency_name}</span>
              <span className="hidden sm:inline-block ml-2.5 rounded-full bg-emerald-500/15 px-2.5 py-0.5 text-[11px] font-medium text-emerald-300">
                {brokerContact.city} Advisory
              </span>
            </div>
          </div>

          <a
            href="/"
            className="text-xs font-medium text-slate-400 hover:text-white transition-colors"
          >
            Broker Login →
          </a>
        </div>
      </header>

      <main className="max-w-5xl mx-auto px-4 sm:px-6 py-8 sm:py-12">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Left Column */}
          <div className="lg:col-span-5 space-y-6">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-100 px-3 py-1 text-xs font-semibold text-emerald-800">
                Direct Desk • {brokerContact.name}
              </span>
              <h1 className="mt-3 text-2xl sm:text-3xl font-extrabold text-slate-900 tracking-tight leading-tight">
                Find Your Next Home, Commercial Space, or Investment in {brokerContact.city}
              </h1>
              <p className="mt-2.5 text-sm text-slate-600 leading-relaxed">
                Submit your requirement below for an instant response from our Principal Broker desk and verified RERA property matches on WhatsApp.
              </p>
            </div>

            {featuredProps.length > 0 && (
              <div className="space-y-3">
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                  Available Listings ({featuredProps.length})
                </h2>
                <div className="space-y-2.5">
                  {featuredProps.map((prop) => {
                    const isSelected = selectedListing?.id === prop.id;
                    return (
                      <button
                        key={prop.id}
                        type="button"
                        onClick={() => setActiveListingModal(prop)}
                        className={`w-full text-left cursor-pointer rounded-2xl border p-3.5 transition-all active:scale-[0.99] ${
                          isSelected
                            ? "border-emerald-600 bg-emerald-50/50 ring-2 ring-emerald-500/20"
                            : "border-slate-200 bg-white hover:border-emerald-400 hover:shadow-xs"
                        }`}
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <span className="inline-block rounded-md bg-slate-100 px-2 py-0.5 text-[10px] font-bold text-slate-700 mr-1.5">
                              {prop.category}
                            </span>
                            <span className="text-xs font-medium text-slate-500">{prop.locality}</span>
                            <p className="text-sm font-bold text-slate-900 mt-1">{prop.title}</p>
                          </div>
                          <span className="text-xs font-extrabold text-emerald-700 whitespace-nowrap">
                            {prop.price_inr
                              ? formatPrice(prop.price_inr)
                              : prop.rent_inr_month
                              ? `${formatPrice(prop.rent_inr_month)}/mo`
                              : "On Request"}
                          </span>
                        </div>
                        <div className="mt-2 flex items-center justify-between">
                          <span className="text-[11px] text-emerald-600 font-semibold">
                            Tap to view details &amp; inquire →
                          </span>
                          {isSelected && (
                            <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-bold text-white">
                              Selected
                            </span>
                          )}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Right Column */}
          <div ref={formRef} className="lg:col-span-7 scroll-mt-6">
            <div className="rounded-3xl border border-slate-200 bg-white p-6 sm:p-8 shadow-sm">
              {submissionResult ? (
                <div className="py-4 space-y-5">
                  <div className="flex items-center gap-3">
                    <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-emerald-100 text-emerald-600">
                      <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2.5}>
                        <path strokeLinecap="round" strokeLinejoin="round" d="M5 13l4 4L19 7" />
                      </svg>
                    </div>
                    <div>
                      <h2 className="text-lg font-bold text-slate-900">
                        Inquiry Sent to {brokerContact.name}
                      </h2>
                      <p className="text-xs text-emerald-700 font-medium">
                        {submissionResult.whatsapp_sent
                          ? "✓ Automated WhatsApp confirmation sent to your mobile"
                          : "✓ Instant response generated & logged to your WhatsApp thread"}
                      </p>
                    </div>
                  </div>

                  <div className="rounded-2xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-800">
                        Direct Response from {brokerContact.agency_name}
                      </span>
                      <span className="rounded-full bg-emerald-600 px-2 py-0.5 text-[10px] font-semibold text-white">
                        Just Now
                      </span>
                    </div>
                    <p className="text-sm text-slate-800 whitespace-pre-line leading-relaxed">
                      {submissionResult.auto_reply}
                    </p>
                  </div>

                  <div className="flex flex-col sm:flex-row gap-3 pt-1">
                    {clientWaHref && (
                      <a
                        href={clientWaHref}
                        target="_blank"
                        rel="noreferrer"
                        className="flex-1 inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-600 px-5 py-3 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
                      >
                        Continue Chat on WhatsApp ↗
                      </a>
                    )}
                    <button
                      type="button"
                      onClick={handleReset}
                      className="rounded-xl border border-slate-200 bg-slate-50 px-5 py-3 text-xs font-semibold text-slate-700 hover:bg-slate-100 transition-colors"
                    >
                      Submit Another Requirement
                    </button>
                  </div>
                </div>
              ) : (
                <form onSubmit={handleSubmit} autoComplete="off" className="space-y-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Submit Your Property Requirement</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Receive an instant response and matched listings directly from our broker desk.
                    </p>
                  </div>

                  {selectedListing && (
                    <div className="flex items-center justify-between gap-3 rounded-2xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5">
                      <div className="min-w-0">
                        <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-700">
                          Selected Listing
                        </p>
                        <p className="text-xs font-bold text-slate-900 truncate">
                          {selectedListing.title} • {selectedListing.locality}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => setSelectedListing(null)}
                        className="shrink-0 rounded-lg border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-semibold text-slate-600 hover:text-slate-900"
                      >
                        Clear
                      </button>
                    </div>
                  )}

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">I am looking to</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["BUY", "RENT", "INVEST"] as const).map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => {
                            setIntentType(item);
                            setBudgetValue("");
                          }}
                          className={`rounded-xl py-2 text-xs font-bold border transition-colors ${
                            intentType === item
                              ? "border-emerald-600 bg-emerald-600 text-white"
                              : "border-slate-200 bg-slate-50 text-slate-700 hover:bg-slate-100"
                          }`}
                        >
                          {item === "BUY" ? "Buy Property" : item === "RENT" ? "Rent / Lease" : "Invest"}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Your Full Name *</label>
                      <input
                        type="text"
                        required
                        autoComplete="off"
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Rohan Deshmukh"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm placeholder-slate-400 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp / Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        autoComplete="off"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="e.g. +91 98230 54321"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm placeholder-slate-400 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Property Type</label>
                      <select
                        value={category}
                        onChange={(e) => setCategory(e.target.value as PropertyCategory)}
                        className="w-full rounded-xl border border-slate-300 bg-white px-3 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                      >
                        <option value="1BHK">1 BHK Flat</option>
                        <option value="2BHK">2 BHK Flat</option>
                        <option value="3BHK">3 BHK Flat</option>
                        <option value="COMMERCIAL">Commercial / Office</option>
                        <option value="LAND">Land / Plot</option>
                      </select>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">Preferred Locality</label>
                      <input
                        type="text"
                        autoComplete="off"
                        list="pune-localities"
                        value={locality}
                        onChange={(e) => setLocality(e.target.value)}
                        placeholder="e.g. Baner"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm placeholder-slate-400 focus:border-emerald-600 focus:outline-none"
                      />
                      <datalist id="pune-localities">
                        {POPULAR_LOCALITIES.map((loc) => (
                          <option key={loc} value={loc} />
                        ))}
                      </datalist>
                    </div>

                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">
                        {intentType === "RENT"
                          ? "Monthly Rent (₹ Thousands)"
                          : intentType === "INVEST"
                          ? "Investment Capital (₹ Lakhs)"
                          : "Max Budget (₹ Lakhs)"}
                      </label>
                      <input
                        type="number"
                        min="1"
                        step="any"
                        autoComplete="off"
                        value={budgetValue}
                        onChange={(e) => setBudgetValue(e.target.value)}
                        placeholder={intentType === "RENT" ? "e.g. 35" : "e.g. 125"}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm placeholder-slate-400 focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">Timeline / Urgency</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(
                        [
                          { val: "HIGH", label: "Immediate (This Month)" },
                          { val: "MEDIUM", label: "Within 1–3 Months" },
                          { val: "LOW", label: "Just Exploring" },
                        ] as const
                      ).map((opt) => (
                        <button
                          key={opt.val}
                          type="button"
                          onClick={() => setUrgency(opt.val)}
                          className={`rounded-xl py-2 px-2 text-[11px] font-semibold border transition-colors ${
                            urgency === opt.val
                              ? "border-slate-900 bg-slate-900 text-white"
                              : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
                          }`}
                        >
                          {opt.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1">
                      Specific Requirements (Facing, ROI, Parking, Possession, etc.)
                    </label>
                    <textarea
                      rows={3}
                      autoComplete="off"
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={
                        intentType === "INVEST"
                          ? "e.g. Looking for high rental yield commercial shop or NA plot near Hinjewadi / Ring Road..."
                          : intentType === "RENT"
                          ? "e.g. Need semi-furnished 2BHK with covered parking near Balewadi High Street..."
                          : "e.g. Need east-facing 3BHK near Balewadi High Street with covered parking, ready to move..."
                      }
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm placeholder-slate-400 focus:border-emerald-600 focus:outline-none"
                    />
                  </div>

                  {error && (
                    <div className="rounded-xl border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-700">
                      {error}
                    </div>
                  )}

                  <button
                    type="submit"
                    disabled={submitting}
                    className="w-full rounded-xl bg-emerald-600 py-3 text-sm font-bold text-white hover:bg-emerald-700 disabled:opacity-60 transition-colors"
                  >
                    {submitting ? "Sending to Broker..." : "Send Requirement to Principal Broker"}
                  </button>
                </form>
              )}
            </div>
          </div>
        </div>
      </main>

      {/* Interactive Property Details Modal when a Listing Card is Clicked */}
      {activeListingModal && (
        <div
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-slate-950/60 backdrop-blur-xs p-0 sm:p-4"
          onClick={() => setActiveListingModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-t-3xl sm:rounded-3xl border border-slate-200 bg-white p-6 shadow-2xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="flex items-center gap-2">
                  <span className="rounded-md bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                    {activeListingModal.category}
                  </span>
                  <span className="text-xs font-semibold text-slate-500">
                    {activeListingModal.locality}
                  </span>
                </div>
                <h3 className="mt-1.5 text-lg font-extrabold text-slate-900">
                  {activeListingModal.title}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setActiveListingModal(null)}
                className="rounded-xl p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                aria-label="Close property details"
              >
                <svg className="h-5 w-5" fill="none" viewBox="0 0 24 24" stroke="currentColor" strokeWidth={2}>
                  <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                </svg>
              </button>
            </div>

            <div className="rounded-2xl bg-slate-50 border border-slate-200 p-3.5 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  Quoted Price
                </p>
                <p className="text-lg font-extrabold text-emerald-700">
                  {activeListingModal.price_inr
                    ? formatPrice(activeListingModal.price_inr)
                    : activeListingModal.rent_inr_month
                    ? `${formatPrice(activeListingModal.rent_inr_month)} / month`
                    : "Price on Request"}
                </p>
              </div>
              {activeListingModal.area_sqft && (
                <div className="text-right">
                  <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                    Carpet / Built-up Area
                  </p>
                  <p className="text-sm font-bold text-slate-900">
                    {activeListingModal.area_sqft} sq.ft
                  </p>
                </div>
              )}
            </div>

            <div className="flex flex-wrap gap-2 text-xs">
              {typeof activeListingModal.bedrooms === "number" && (
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                  {activeListingModal.bedrooms} Bedrooms
                </span>
              )}
              {typeof activeListingModal.bathrooms === "number" && (
                <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                  {activeListingModal.bathrooms} Bathrooms
                </span>
              )}
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                {activeListingModal.parking ? "Covered Parking" : "No Dedicated Parking"}
              </span>
              <span className="rounded-lg bg-slate-100 px-2.5 py-1 font-medium text-slate-700">
                {activeListingModal.furnished ? "Furnished" : "Unfurnished"}
              </span>
            </div>

            {activeListingModal.description && (
              <p className="text-xs text-slate-600 leading-relaxed bg-slate-50 rounded-xl p-3 border border-slate-100">
                {activeListingModal.description}
              </p>
            )}

            <div className="flex gap-2.5 pt-1">
              <button
                type="button"
                onClick={() => handleSelectListingForInquiry(activeListingModal)}
                className="flex-1 rounded-xl bg-emerald-600 py-3 text-xs font-bold text-white hover:bg-emerald-700 transition-colors"
              >
                Inquire About This Property →
              </button>
              <button
                type="button"
                onClick={() => setActiveListingModal(null)}
                className="rounded-xl border border-slate-200 px-4 py-3 text-xs font-semibold text-slate-600 hover:bg-slate-50"
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}