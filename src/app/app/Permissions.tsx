"use client";
import { useState } from "react";
export type Settings = { title: string; sites: Record<string, string[]> };
type Template = {
  label: string;
  settings: Settings;
  id: string;
  revision: number;
};
export type AccessData = {
  keys: string[];
  templates: Template[];
  history: {
    operation: string;
    happened: string;
    actor: string;
    subject: string | null;
  }[];
  staff: { person: string; profile_name: string; settings: Settings }[];
};
type Props = {
  data: AccessData;
  facilities: { site_id: string | null; site: string | null }[];
  save: (args: Record<string, unknown>) => Promise<void>;
};
const names: Record<string, string> = {
  "inventory.view": "View inventory",
  "inventory.receive": "Receive supplies",
  "inventory.pull": "Withdraw supplies",
  "inventory.count": "Correct counts",
  "inventory.opening": "Record opening balances",
  "inventory.rooms": "Create rooms",
  "inventory.products": "Add products",
  "inventory.activity": "View team activity",
  "inventory.review": "Approve or deny restock",
};
const empty: Settings = { title: "", sites: {} };
export default function Permissions({ data, facilities, save }: Props) {
  const [mode, setMode] = useState("template"),
    [label, setLabel] = useState(""),
    [address, setAddress] = useState(""),
    [config, set] = useState(empty),
    [template, T] = useState<Template>(),
    [person, U] = useState(""),
    [note, N] = useState(""),
    [busy, B] = useState(false);
  function start(next: string, t?: Template) {
    setMode(next);
    T(t);
    U("");
    setLabel(t?.label || "");
    setAddress("");
    set(t?.settings || empty);
    N("");
  }
  async function submit(operation: string) {
    B(true);
    N("");
    try {
      await save({
        operation,
        subject: person || template?.id || null,
        version: template?.revision ?? null,
        label,
        config,
        address: address || null,
      });
      start(mode === "assign" ? "template" : mode);
      N(
        operation === "invite"
          ? "Invitation saved. Copy the private link from the directory."
          : operation === "assign"
            ? "Employee permissions updated."
            : operation === "delete"
              ? "Template deleted."
              : "Template saved. Existing assignments are unchanged.",
      );
    } catch (err) {
      N((err as Error).message);
    } finally {
      B(false);
    }
  }
  const editing = mode === "template";
  return (
    <div className="permissions">
      <h3>Roles &amp; permissions</h3>
      <div className="wbar">
        {[
          ["template", "Templates"],
          ["invite", "New employee"],
          ["assign", "Edit employee"],
        ].map(([key, text]) => (
          <button
            type="button"
            key={key}
            disabled={busy}
            aria-pressed={key === mode}
            className={key === mode ? "" : "outline"}
            onClick={() => start(key)}
          >
            {text}
          </button>
        ))}
      </div>
      {editing && (
        <>
          <p>
            Templates copy a job title and facility permissions. Editing or
            deleting a template leaves assigned profiles unchanged.
          </p>
          {data.templates.map((t) => (
            <div key={t.id} className="wbar">
              <strong>{t.label}</strong>
              <span>
                {t.settings.title} · {Object.keys(t.settings.sites).length}{" "}
                facilities
              </span>
              <button
                disabled={busy}
                className="outline"
                onClick={() => start("template", t)}
              >
                Edit
              </button>
              <button
                disabled={busy}
                className="outline"
                onClick={() => {
                  start("template");
                  set(t.settings);
                  setLabel(t.label + " copy");
                }}
              >
                Duplicate
              </button>
            </div>
          ))}
        </>
      )}
      {mode === "assign" && (
        <label>
          Employee
          <select
            value={person}
            onChange={(e) => {
              const p = data.staff.find((s) => s.person === e.target.value);
              U(p?.person || "");
              setLabel(p?.profile_name || "");
              set(p?.settings || empty);
              N("");
            }}
          >
            <option value="">Select an employee</option>
            {data.staff.map((s) => (
              <option key={s.person} value={s.person}>
                {s.profile_name}
              </option>
            ))}
          </select>
        </label>
      )}
      {(mode !== "assign" || person) && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void submit(editing ? (template ? "edit" : "create") : mode);
          }}
        >
          <h3>
            {editing
              ? template
                ? "Edit template"
                : "Create template"
              : mode === "assign"
                ? "Employee access"
                : "Invite an employee"}
          </h3>
          {!editing && (
            <label>
              Copy permissions from
              <select
                value=""
                onChange={(e) => {
                  const t = data.templates.find((t) => t.id === e.target.value);
                  if (t) set(t.settings);
                }}
              >
                <option value="">Choose a saved template</option>
                {data.templates.map((t) => (
                  <option value={t.id} key={t.id}>
                    {t.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <div className="wgrid">
            <label>
              {editing ? "Template name" : "Employee name"}
              <input
                required
                maxLength={80}
                value={label}
                onChange={(e) => setLabel(e.target.value)}
              />
            </label>
            <label>
              Job title
              <input
                required
                maxLength={80}
                value={config.title}
                onChange={(e) => set({ ...config, title: e.target.value })}
              />
            </label>
            {mode === "invite" && (
              <label>
                Work email
                <input
                  required
                  type="email"
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                />
              </label>
            )}
          </div>
          <p>
            Enable View inventory to grant access at each site. Leave it
            unchecked to deny access. No selection grants employee management or
            ownership.
          </p>
          {facilities.map((f) => {
            const id = f.site_id;
            if (!id) return null;
            const selected = config.sites[id] || [];
            return (
              <fieldset key={id}>
                <legend>
                  {f.site} ·{" "}
                  {selected.length
                    ? selected.length + " permissions"
                    : "No access"}
                </legend>
                <div className="checks">
                  {data.keys.map((k) => (
                    <label key={k}>
                      <input
                        type="checkbox"
                        checked={selected.includes(k)}
                        disabled={
                          k !== "inventory.view" &&
                          !selected.includes("inventory.view")
                        }
                        onChange={(e) => {
                          const sites = { ...config.sites };
                          if (k === "inventory.view" && !e.target.checked)
                            delete sites[id];
                          else
                            sites[id] = e.target.checked
                              ? [...selected, k]
                              : selected.filter((x) => x !== k);
                          set({ ...config, sites });
                        }}
                      />
                      {names[k] || k}
                    </label>
                  ))}
                </div>
              </fieldset>
            );
          })}
          <div className="wbar">
            <button disabled={busy}>
              {editing
                ? template
                  ? "Save changes"
                  : "Save template"
                : mode === "invite"
                  ? "Save in-app invitation"
                  : "Save employee access"}
            </button>
            {template && (
              <>
                <button
                  type="button"
                  disabled={busy}
                  className="outline"
                  onClick={() => start("template")}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  disabled={busy}
                  className="outline"
                  onClick={() => {
                    if (
                      confirm(
                        "Delete this template? Assigned profiles stay unchanged.",
                      )
                    )
                      void submit("delete");
                  }}
                >
                  Delete template
                </button>
              </>
            )}
          </div>
        </form>
      )}
      {note && <p role="status">{note}</p>}
      <details>
        <summary>Recent permission changes</summary>
        {data.history.map((h, i) => (
          <p key={i}>
            {new Date(h.happened).toLocaleString()} · {h.operation} ·{" "}
            {data.staff.find((p) => p.person === h.subject)?.profile_name ||
              h.subject ||
              "Invitation"}
          </p>
        ))}
      </details>
    </div>
  );
}
