"use client";

import { useState, useEffect } from "react";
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
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [intentType, setIntentType] = useState<"BUY" | "RENT" | "INVEST">("BUY");
  const [category, setCategory] = useState<PropertyCategory>("3BHK");
  const [locality, setLocality] = useState("Baner");
  const [budgetValue, setBudgetValue] = useState("125");
  const [urgency, setUrgency] = useState<"HIGH" | "MEDIUM" | "LOW">("HIGH");
  const [message, setMessage] = useState("");

  const [submitting, setSubmitting] = useState(false);
  const [submissionResult, setSubmissionResult] = useState<PublicInquiryResponse | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [featuredProps, setFeaturedProps] = useState<Property[]>([]);
  const [selectedPropertyBrokerId, setSelectedPropertyBrokerId] = useState<string | null>(null);
  const [brokerContact, setBrokerContact] = useState<PublicBrokerContact>({
    name: "Principal Broker",
    phone: "",
    agency_name: "VaastuDesk Pune Realty",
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
      .then((list) => setFeaturedProps(list.slice(0, 6)))
      .catch(() => {});
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setSubmitting(true);
    try {
      const numericBudget = Number(budgetValue);
      // For RENT, user enters monthly rent in thousands (e.g. 35 -> 0.35 lakhs); for BUY/INVEST, in lakhs
      const budgetLakhs =
        Number.isFinite(numericBudget) && numericBudget > 0
          ? intentType === "RENT"
            ? numericBudget / 100
            : numericBudget
          : undefined;

      const defaultMsg =
        intentType === "RENT"
          ? `Looking to rent/lease a ${category} in ${locality} around ₹${budgetValue}k/month.`
          : intentType === "INVEST"
          ? `Looking to invest in a ${category} in ${locality} with capital around ₹${budgetValue} Lakhs.`
          : `Looking to buy a ${category} in ${locality} around ₹${budgetValue} Lakhs.`;

      const res = await submitPublicInquiry({
        name,
        phone,
        intent_type: intentType,
        category,
        preferred_locality: locality,
        budget_lakhs: budgetLakhs,
        urgency,
        message: message.trim() || defaultMsg,
        broker_id: selectedPropertyBrokerId || brokerContact.id || undefined,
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
    setName("");
    setPhone("");
    setMessage("");
  }

  const brokerWaDigits = brokerContact.phone.replace(/\D/g, "");
  const clientWaHref = brokerWaDigits
    ? `https://wa.me/${brokerWaDigits}?text=${encodeURIComponent(
        `Hi ${brokerContact.name}, I just submitted my ${category} (${intentType}) inquiry for ${locality} on ${brokerContact.agency_name}. My name is ${name}.`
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
                  {featuredProps.map((prop) => (
                    <div
                      key={prop.id}
                      onClick={() => {
                        setSubmissionResult(null);
                        setCategory(prop.category);
                        setLocality(prop.locality);
                        if (prop.broker_id) setSelectedPropertyBrokerId(prop.broker_id);
                        setMessage(`Interested in "${prop.title}" in ${prop.locality}. Please share floor plan and site visit timings.`);
                      }}
                      className="cursor-pointer rounded-2xl border border-slate-200 bg-white p-3.5 hover:border-emerald-400 hover:shadow-xs transition-all"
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
                          {prop.price_inr ? formatPrice(prop.price_inr) : prop.rent_inr_month ? `${formatPrice(prop.rent_inr_month)}/mo` : "On Request"}
                        </span>
                      </div>
                      <p className="text-[11px] text-emerald-600 font-medium mt-1.5">
                        Click to inquire about this property →
                      </p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {/* Right Column */}
          <div className="lg:col-span-7">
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

                  {/* Direct Automated Response Card */}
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
                <form onSubmit={handleSubmit} className="space-y-4">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">Submit Your Property Requirement</h2>
                    <p className="text-xs text-slate-500 mt-0.5">
                      Receive an instant response and matched listings directly from our broker desk.
                    </p>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 mb-1.5">I am looking to</label>
                    <div className="grid grid-cols-3 gap-2">
                      {(["BUY", "RENT", "INVEST"] as const).map((item) => (
                        <button
                          key={item}
                          type="button"
                          onClick={() => {
                            setIntentType(item);
                            setBudgetValue(item === "RENT" ? "35" : "125");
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
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="e.g. Rohan Deshmukh"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 mb-1">WhatsApp / Mobile Number *</label>
                      <input
                        type="tel"
                        required
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        placeholder="+91 98230 54321"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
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
                        list="pune-localities"
                        value={locality}
                        onChange={(e) => setLocality(e.target.value)}
                        placeholder="e.g. Baner"
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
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
                        value={budgetValue}
                        onChange={(e) => setBudgetValue(e.target.value)}
                        placeholder={intentType === "RENT" ? "e.g. 35" : "e.g. 125"}
                        className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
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
                      value={message}
                      onChange={(e) => setMessage(e.target.value)}
                      placeholder={
                        intentType === "INVEST"
                          ? "e.g. Looking for high rental yield commercial shop or NA plot near Hinjewadi / Ring Road..."
                          : intentType === "RENT"
                          ? "e.g. Need semi-furnished 2BHK with covered parking near Balewadi High Street..."
                          : "e.g. Need east-facing 3BHK near Balewadi High Street with covered parking, ready to move..."
                      }
                      className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm focus:border-emerald-600 focus:outline-none"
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
    </div>
  );
}