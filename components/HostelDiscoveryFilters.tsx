"use client";

import { useState } from "react";
import { DISCOVERY_AMENITIES, DISCOVERY_AREAS, DISCOVERY_ROOM_TYPES, DiscoveryFilters,
  EMPTY_DISCOVERY_FILTERS, WALK_LIMITS } from "@/lib/hostel-discovery";

export function HostelDiscoveryFilters({
  value,
  onApply,
}: {
  value?: DiscoveryFilters;
  onApply: (filters: DiscoveryFilters) => void;
}) {
  const [draft, setDraft] = useState<DiscoveryFilters>(value ?? EMPTY_DISCOVERY_FILTERS);
  const [error, setError] = useState("");
  const update = (key: "area" | "walkMinutes" | "minPrice" | "maxPrice", value: string) =>
    setDraft((previous) => ({ ...previous, [key]: value }));
  const toggle = (key: "roomTypes" | "amenities", value: string) =>
    setDraft((previous) => ({ ...previous, [key]: previous[key].includes(value)
      ? previous[key].filter((item) => item !== value) : [...previous[key], value] }));
  const control = "w-full min-h-11 rounded-lg border border-slate-300 bg-white px-3 text-sm text-slate-900 focus:outline-2 focus:outline-offset-2 focus:outline-emerald-700";
  const choices = (
    <div className="grid gap-5 sm:grid-cols-2">
      {([ ["roomTypes", "Room types", DISCOVERY_ROOM_TYPES], ["amenities", "Amenities", DISCOVERY_AMENITIES] ] as const).map(([key, title, options]) => (
        <fieldset key={key} className="min-w-0">
          <legend className="mb-2 text-sm font-semibold text-slate-800">{title}</legend>
          <div className="flex flex-wrap gap-2">
            {options.map((option) => (
              <label key={option.value} className={`flex min-h-10 cursor-pointer items-center gap-2 rounded-lg border px-3 text-sm ${draft[key].includes(option.value) ? "border-emerald-700 bg-emerald-50 text-emerald-900" : "border-slate-300 bg-white text-slate-700"}`}>
                <input type="checkbox" className="accent-emerald-700" checked={draft[key].includes(option.value)} onChange={() => toggle(key, option.value)} />
                {option.label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
  return (
    <form id="hostel-search" className="rounded-2xl border border-slate-200 bg-white p-4 shadow-xl sm:p-6" onSubmit={(event) => {
      event.preventDefault();
      if (draft.minPrice && draft.maxPrice && Number(draft.minPrice) > Number(draft.maxPrice)) {
        setError("Maximum budget must be at least the minimum budget."); return;
      }
      setError(""); onApply(draft);
    }}>
      <div className="mb-4 flex flex-wrap items-baseline justify-between gap-2">
        <h2 className="text-xl font-bold text-slate-900">Find rooms near UPSA</h2>
        <button type="button" className="text-sm font-semibold text-emerald-800 underline underline-offset-4" onClick={() => {
          setDraft(EMPTY_DISCOVERY_FILTERS); setError(""); onApply(EMPTY_DISCOVERY_FILTERS);
        }}>Clear filters</button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <label className="space-y-1.5 text-sm font-semibold text-slate-800">Preferred area
          <select className={control} value={draft.area} onChange={(e) => update("area", e.target.value)}>
            <option value="">All areas</option>
            {DISCOVERY_AREAS.map((area) => <option key={area.value} value={area.value}>{area.label}</option>)}
          </select>
        </label>
        <label className="space-y-1.5 text-sm font-semibold text-slate-800">Distance to UPSA
          <select className={control} value={draft.walkMinutes} onChange={(e) => update("walkMinutes", e.target.value)}>
            <option value="">Any distance</option>
            {WALK_LIMITS.map((minutes) => <option key={minutes} value={minutes}>Up to {minutes} min walk</option>)}
          </select>
        </label>
        <fieldset className="min-w-0 sm:col-span-2 lg:col-span-2">
          <legend className="mb-1.5 text-sm font-semibold text-slate-800">Budget in GHS</legend>
          <div className="grid grid-cols-2 gap-2">
            <input aria-label="Minimum budget in GHS" type="number" min="0" placeholder="Minimum" className={control} value={draft.minPrice} onChange={(e) => update("minPrice", e.target.value)} />
            <input aria-label="Maximum budget in GHS" type="number" min="0" placeholder="Maximum" className={control} value={draft.maxPrice} onChange={(e) => update("maxPrice", e.target.value)} />
          </div>
        </fieldset>
      </div>
      <div className="mt-4 hidden border-t border-slate-200 pt-4 sm:block">{choices}</div>
      <details className="mt-4 border-t border-slate-200 pt-3 sm:hidden">
        <summary className="cursor-pointer text-sm font-semibold text-emerald-800">More filters{draft.roomTypes.length + draft.amenities.length ? ` (${draft.roomTypes.length + draft.amenities.length} selected)` : ""}</summary>
        <div className="mt-3">{choices}</div>
      </details>
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <p className="max-w-xl text-xs text-slate-600">Walking time is estimated from straight-line distance to UPSA Main Gate. Actual routes may differ. Prices use the listing’s stated period.</p>
        <button type="submit" className="min-h-11 w-full rounded-lg bg-emerald-700 px-6 font-bold text-white hover:bg-emerald-800 sm:w-auto">Find rooms</button>
      </div>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </form>
  );
}
