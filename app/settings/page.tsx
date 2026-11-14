"use client";
import { useState } from "react";
import { useApp } from "@/components/AppProvider";
import { Notice } from "@/components/ui";
import type { EventSettings, EventStatus } from "@/lib/types";

export default function Settings() {
  const { settings, setSettings, toast } = useApp();
  const [f, setF] = useState<EventSettings>(settings);
  const set = <K extends keyof EventSettings>(k: K, v: EventSettings[K]) => setF((p) => ({ ...p, [k]: v }));
  const dirty = JSON.stringify(f) !== JSON.stringify(settings);
  const save = (e: React.FormEvent) => {
    e.preventDefault();
    if (!f.name.trim()) return toast("Event name is required.", "error");
    if (f.end < f.start) return toast("The end date cannot be before the start date.", "error");
    setSettings(f); toast("Event settings saved (this session only).");
  };
  return (
    <>
      <Notice>Changes apply to this browser session only. Nothing is saved to a server.</Notice>
      <form onSubmit={save} className="card max-w-2xl p-5">
        <div className="grid gap-4 sm:grid-cols-2">
          <div className="sm:col-span-2"><label className="label" htmlFor="s-name">Event name</label><input id="s-name" className="input" value={f.name} onChange={(e) => set("name", e.target.value)} /></div>
          <div><label className="label" htmlFor="s-start">Event start date</label><input id="s-start" type="date" className="input" value={f.start} onChange={(e) => set("start", e.target.value)} /></div>
          <div><label className="label" htmlFor="s-end">Event end date</label><input id="s-end" type="date" className="input" value={f.end} onChange={(e) => set("end", e.target.value)} /></div>
          <div><label className="label" htmlFor="s-tz">Timezone</label>
            <select id="s-tz" className="input" value={f.timezone} onChange={(e) => set("timezone", e.target.value)}>{["Asia/Kolkata", "Asia/Dubai", "Asia/Singapore", "Europe/London", "UTC"].map((z) => <option key={z}>{z}</option>)}</select></div>
          <div><label className="label" htmlFor="s-bc">Barcode format</label>
            <select id="s-bc" className="input" disabled title="Code 128 is the required format for this event" value={f.barcode} onChange={(e) => set("barcode", e.target.value)}><option>CODE_128</option></select></div>
          <div><label className="label" htmlFor="s-st">Event status</label>
            <select id="s-st" className="input" value={f.status} onChange={(e) => set("status", e.target.value as EventStatus)}>{["Upcoming", "Active", "Completed"].map((s) => <option key={s}>{s}</option>)}</select></div>
        </div>
        <div className="mt-5 flex gap-2 border-t border-slate-100 pt-4">
          <button type="submit" className="btn btn-primary" disabled={!dirty} title={!dirty ? "No changes to save" : undefined}>Save changes</button>
          <button type="button" className="btn" disabled={!dirty} onClick={() => setF(settings)}>Discard</button>
        </div>
      </form>
    </>
  );
}
