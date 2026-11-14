"use client";
import { useState, type FormEvent } from "react";
import { Pencil, Plus, Trash2 } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Badge, Detail, Modal, Notice, Table, useDelay } from "@/components/ui";
import { entries, operators } from "@/lib/data";
import { fmtTime } from "@/lib/format";
import type { Counter, EventDay } from "@/lib/types";

type CounterForm = Omit<Counter, "lastActive">;
const emptyForm: CounterForm = {
  id: "", deviceId: "", loginId: "", password: "", operator: operators[0].name, status: "Active", days: [1, 2],
};

export default function Counters() {
  const { counters, setCounters, toast } = useApp();
  const [sel, setSel] = useState<Counter | null>(null);
  const [editing, setEditing] = useState<Counter | null>(null);
  const [formOpen, setFormOpen] = useState(false);
  const [form, setForm] = useState<CounterForm>(emptyForm);
  const loading = useDelay();
  const mine = sel ? entries.filter((e) => e.counterId === sel.id) : [];
  const openAdd = () => { setEditing(null); setForm(emptyForm); setFormOpen(true); };
  const openEdit = (counter: Counter) => {
    setEditing(counter);
    setFormOpen(true);
    setForm({ id: counter.id, deviceId: counter.deviceId, loginId: counter.loginId, password: counter.password, operator: counter.operator, status: counter.status, days: counter.days });
  };
  const submit = (event: FormEvent) => {
    event.preventDefault();
    const normalized = { ...form, id: form.id.trim(), deviceId: form.deviceId.trim(), loginId: form.loginId.trim(), password: form.password.trim() };
    if (!normalized.id || !normalized.deviceId || !normalized.loginId || !normalized.password || normalized.days.length === 0) {
      toast("Complete all fields and select at least one event day.", "error");
      return;
    }
    if (!editing && counters.some((counter) => counter.id.toLowerCase() === normalized.id.toLowerCase())) {
      toast("Counter ID must be unique.", "error");
      return;
    }
    const updated = editing
      ? counters.map((counter) => counter.id === editing.id ? { ...counter, ...normalized } : counter)
      : [...counters, { ...normalized, lastActive: new Date().toISOString() }];
    setCounters(updated);
    if (editing && sel?.id === editing.id) setSel(updated.find((counter) => counter.id === editing.id) ?? null);
    toast(editing ? "Counter updated." : "Counter added.");
    setEditing(null); setFormOpen(false);
  };
  const remove = (counter: Counter) => {
    if (!window.confirm(`Delete ${counter.id}? Its existing scan records will be retained.`)) return;
    setCounters(counters.filter((item) => item.id !== counter.id));
    if (sel?.id === counter.id) setSel(null);
    toast("Counter deleted.");
  };
  return (
    <>
      <Notice>Manage counter devices and the login credentials assigned by the administrator. Existing counters include mock credentials for demonstration.</Notice>
      <div className="mb-4 flex justify-end">
        <button className="btn btn-primary" onClick={openAdd}><Plus className="h-4 w-4" />Add counter</button>
      </div>
      <div className="card">
        <Table loading={loading} rows={counters} rowKey={(c) => c.id} cols={[
          { header: "Counter ID", cell: (c) => <span className="font-medium text-slate-900">{c.id}</span> }, { header: "Device ID", cell: (c) => c.deviceId },
          { header: "Login ID", cell: (c) => c.loginId }, { header: "Assigned operator", cell: (c) => c.operator }, { header: "Status", cell: (c) => <Badge value={c.status} /> },
          { header: "Last active", cell: (c) => fmtTime(c.lastActive) }, { header: "Event days", cell: (c) => c.days.map((d) => `Day ${d}`).join(", ") },
          { header: "", cell: (c) => <div className="flex gap-2"><button className="btn py-1!" onClick={() => setSel(c)}>Details</button><button className="btn py-1!" onClick={() => openEdit(c)} aria-label={`Edit ${c.id}`}><Pencil className="h-3.5 w-3.5" /></button><button className="btn py-1! text-red-600!" onClick={() => remove(c)} aria-label={`Delete ${c.id}`}><Trash2 className="h-3.5 w-3.5" /></button></div> }]} />
      </div>
      {formOpen && (
        <Modal title={editing ? `Edit ${editing.id}` : "Add counter"} onClose={() => { setEditing(null); setFormOpen(false); }}>
          <form onSubmit={submit} className="space-y-4">
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Counter ID" value={form.id} onChange={(value) => setForm({ ...form, id: value })} placeholder="Counter 21" disabled={!!editing} />
              <Field label="Device ID" value={form.deviceId} onChange={(value) => setForm({ ...form, deviceId: value })} placeholder="Device 21" />
              <Field label="Login ID" value={form.loginId} onChange={(value) => setForm({ ...form, loginId: value })} placeholder="counter21" />
              <Field label="Password" value={form.password} onChange={(value) => setForm({ ...form, password: value })} placeholder="Set a password" type="password" />
              <Field label="Assigned operator" value={form.operator} onChange={(value) => setForm({ ...form, operator: value })} placeholder="Operator name" />
              <label><span className="label">Status</span><select className="input" value={form.status} onChange={(e) => setForm({ ...form, status: e.target.value as Counter["status"] })}><option>Active</option><option>Inactive</option></select></label>
            </div>
            <fieldset><legend className="label">Assigned event days</legend><div className="flex gap-5">{([1, 2] as EventDay[]).map((day) => <label key={day} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.days.includes(day)} onChange={(e) => setForm({ ...form, days: e.target.checked ? [...form.days, day] : form.days.filter((item) => item !== day) })} />Day {day}</label>)}</div></fieldset>
            <div className="flex justify-end gap-2"><button type="button" className="btn" onClick={() => { setEditing(null); setFormOpen(false); }}>Cancel</button><button className="btn btn-primary" type="submit">{editing ? "Save changes" : "Add counter"}</button></div>
          </form>
        </Modal>
      )}
      {sel && (
        <Modal wide title={`${sel.id} · ${sel.deviceId}`} onClose={() => setSel(null)}>
          <Detail rows={[["Counter", sel.id], ["Android device", sel.deviceId], ["Login ID", sel.loginId], ["Password", sel.password], ["Operator", sel.operator], ["Status", <Badge key="s" value={sel.status} />], ["Last active", fmtTime(sel.lastActive)], ["Assigned days", sel.days.map((d) => `Day ${d}`).join(", ")], ["Scans recorded (sample)", mine.length]]} />
          <h3 className="mb-2 mt-5 text-sm font-semibold text-slate-900">Latest scans at this counter</h3>
          <div className="rounded border border-slate-200">
            <Table rows={mine.slice(0, 5)} rowKey={(e) => e.id} empty="No scans recorded for this counter." cols={[
              { header: "Entry", cell: (e) => e.id }, { header: "Attendee", cell: (e) => e.attendeeName ?? "Unknown" },
              { header: "Time", cell: (e) => fmtTime(e.timestamp) }, { header: "Status", cell: (e) => <Badge value={e.status} /> }]} />
          </div>
        </Modal>)}
    </>
  );
}

function Field({ label, value, onChange, placeholder, type = "text", disabled = false }: { label: string; value: string; onChange: (value: string) => void; placeholder: string; type?: string; disabled?: boolean }) {
  return <label><span className="label">{label}</span><input className="input" type={type} value={value} placeholder={placeholder} disabled={disabled} onChange={(e) => onChange(e.target.value)} /></label>;
}
