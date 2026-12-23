"use client";

import { useRef, useState } from "react";
import { CustomSelect } from "@/components/CustomSelect";
import { AppIcon } from "@/components/AppIcon";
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
  const moreFilters = useRef<HTMLDetailsElement>(null);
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
    <form id="hostel-search" className="cn-search cn-home-search-panel" style={{ width: "min(100%, max(24rem, 50%))" }} onSubmit={(event) => {
      event.preventDefault();
      if (draft.minPrice && draft.maxPrice && Number(draft.minPrice) > Number(draft.maxPrice)) {
        setError("Maximum budget must be at least the minimum budget.");
        if (moreFilters.current) moreFilters.current.open = true;
        return;
      }
      setError(""); onApply(draft);
    }}>
      <div className="cn-search-heading">
        <div className="cn-search-heading-copy">
          <span className="cn-search-heading-icon" aria-hidden="true"><AppIcon name="search" /></span>
          <div>
            <h2>Search rooms</h2>
            <p>Find a place that fits your campus day.</p>
          </div>
        </div>
        <button type="button" className="cn-search-clear" onClick={() => {
          setDraft(EMPTY_DISCOVERY_FILTERS); setError(""); onApply(EMPTY_DISCOVERY_FILTERS);
        }}>Clear filters</button>
      </div>
      <div className="cn-search-primary">
        <div className="cn-search-field">
          <label htmlFor="discovery-area">Preferred area</label>
          <CustomSelect
            id="discovery-area"
            ariaLabel="Preferred area"
            value={draft.area}
            onChange={(value) => update("area", value)}
            options={[{ value: "", label: "All areas" }, ...DISCOVERY_AREAS]}
            leadingIcon="location_on"
            buttonClassName="cn-discovery-trigger"
            menuClassName="cn-discovery-menu"
          />
        </div>
        <div className="cn-search-field">
          <label htmlFor="discovery-distance">Distance to UPSA</label>
          <CustomSelect
            id="discovery-distance"
            ariaLabel="Distance to UPSA"
            value={draft.walkMinutes}
            onChange={(value) => update("walkMinutes", value)}
            options={[{ value: "", label: "Any distance" }, ...WALK_LIMITS.map((minutes) => ({
              value: String(minutes), label: `Up to ${minutes} min walk`,
            }))]}
            leadingIcon="schedule"
            buttonClassName="cn-discovery-trigger"
            menuClassName="cn-discovery-menu"
          />
        </div>
      </div>
      <details ref={moreFilters} className="cn-search-more">
        <summary>More filters{draft.roomTypes.length + draft.amenities.length ? ` (${draft.roomTypes.length + draft.amenities.length} selected)` : ""}</summary>
        <div className="cn-search-extra">
        <fieldset className="min-w-0">
          <legend className="mb-1.5 text-sm font-semibold text-slate-800">Budget in GHS</legend>
          <div className="grid grid-cols-2 gap-2">
            <input aria-label="Minimum budget in GHS" type="number" min="0" placeholder="Minimum" className={control} value={draft.minPrice} onChange={(e) => update("minPrice", e.target.value)} />
            <input aria-label="Maximum budget in GHS" type="number" min="0" placeholder="Maximum" className={control} value={draft.maxPrice} onChange={(e) => update("maxPrice", e.target.value)} />
          </div>
        </fieldset>
        {choices}
        </div>
      </details>
      <button type="submit" className="cn-search-submit"><AppIcon name="search" /> Find rooms</button>
      <p className="cn-search-note">Walking time is estimated from straight-line distance to UPSA Main Gate. Actual routes may differ. Prices use the listing’s stated period.</p>
      {error && <p role="alert" className="mt-2 text-sm text-red-700">{error}</p>}
    </form>
  );
}
