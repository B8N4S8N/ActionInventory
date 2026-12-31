"use client";
import { useState, useEffect, ReactNode } from "react";
type Props = {
  org: string;
  site: string | null;
  name: string | null;
  rooms: { name: string }[];
  rpc: (name: string, args: Record<string, unknown>) => Promise<any>;
  saved: (id: string) => Promise<void>;
  children: ReactNode;
};
const fields = [
  ["name", "Facility name", "Required"],
  ["program", "Program", "Program or department"],
  ["service", "Services", "Shelter, respite, day center…"],
  ["address", "Delivery address", "Street, city, state and ZIP"],
  ["contact", "Site contact", "Name or team"],
  ["email", "Shared inbox", "Site email"],
  ["phone", "Front desk", "Work phone"],
  ["hours", "Operating hours", "Days and hours"],
  ["shifts", "Shift coverage", "Day, swing, overnight…"],
  [
    "receiving",
    "Donations and deliveries",
    "Receiving hours and drop-off instructions",
  ],
  ["purchasing", "Purchasing contact", "Who reviews supply requests?"],
];
export default function Setup({
  org,
  site,
  name,
  rooms,
  rpc,
  saved,
  children,
}: Props) {
  const key = "setup:" + org + ":" + (site || "new");
  const [step, go] = useState(0),
    [adding, add] = useState(!site),
    [profile, P] = useState<Record<string, string> | null>(null),
    [message, M] = useState(""),
    [busy, B] = useState(false);
  useEffect(() => {
    let active = true;
    go(Number(localStorage.getItem(key) ?? (site ? 4 : 1)));
    if (site)
      rpc("facility_details", { target: org, facility_id: site })
        .then((d) => {
          if (active && d) P(d);
        })
        .catch((e) => {
          if (active) M(e.message);
        });
    return () => {
      active = false;
    };
  }, [key, site, org, rpc]);
  function move(n: number) {
    localStorage.setItem(key, String(n));
    go(n);
    M("");
  }
  async function commit(form: HTMLFormElement) {
    const values = Object.fromEntries(new FormData(form)) as Record<
      string,
      string
    >;
    const { areas, ...details } = values;
    B(true);
    M("");
    try {
      const id = await rpc("facility_setup", {
        target: org,
        facility_id: adding ? null : site,
        details,
        areas: (areas || "").split(/\r?\n/),
      });
      const next = step === 1 ? 2 : 3;
      localStorage.setItem("setup:" + org + ":" + id, String(next));
      if (id === site) {
        P(details);
        move(next);
      }
      await saved(id);
    } catch (e) {
      M((e as Error).message);
    } finally {
      B(false);
    }
  }
  const ready = adding || profile;
  return (
    <section className="setup wcard">
      <div className="wbar">
        <strong>
          {step === 4 ? "Facility management" : "Set up your organization"}
        </strong>
        {site && (
          <button
            className="outline"
            onClick={() => {
              add(!adding);
              move(1);
            }}
            disabled={busy}
          >
            {adding ? "Cancel new facility" : "Add facility"}
          </button>
        )}
      </div>
      <div className="steps">
        {[
          "Organization",
          "Facility",
          "Storage",
          "Roles & employees",
          "Overview",
        ].map((x, i) => (
          <button
            className={step === i ? "" : "outline"}
            key={i}
            disabled={busy || i === 0 || (i > 1 && adding)}
            onClick={() => move(i)}
          >
            {i === 0 ? "✓" : i + 1} {x}
          </button>
        ))}
      </div>
      {message && <p role="alert">{message}</p>}
      {step === 1 && ready && (
        <form
          key={adding ? "new" : site}
          onSubmit={(e) => {
            e.preventDefault();
            void commit(e.currentTarget);
          }}
        >
          <h3>{adding ? "Create a facility" : "Edit facility profile"}</h3>
          <p>
            Only the name is required. Keep resident details and access codes
            out of this profile.
          </p>
          <div className="fields">
            {fields.map(([k, label, example]) => (
              <label key={k}>
                {label}
                <input
                  name={k}
                  placeholder={example}
                  type={k === "email" ? "email" : "text"}
                  required={k === "name"}
                  maxLength={k === "name" ? 90 : 500}
                  defaultValue={
                    adding ? "" : k === "name" ? name || "" : profile?.[k] || ""
                  }
                />
              </label>
            ))}
          </div>
          <button disabled={busy}>Save facility and continue</button>
        </form>
      )}
      {step === 2 && site && profile && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            void commit(e.currentTarget);
          }}
        >
          <h3>Storage rooms and areas</h3>
          <p>
            {rooms.map((r) => r.name).join(" · ") || "No storage areas yet."}
          </p>
          {Object.entries({ ...profile, name: name || "" }).map(([k, v]) => (
            <input key={k} type="hidden" name={k} value={v} />
          ))}
          <label>
            Add locations, one per line
            <textarea
              name="areas"
              rows={4}
              placeholder={"Supply closet\nLaundry room\nDonation shelf"}
            />
          </label>
          <button disabled={busy}>Save areas and continue</button>
        </form>
      )}
      {step === 3 && (
        <>
          <p>
            Create a reusable template or set permissions directly on a new
            employee. Invitations stay pending until accepted.
          </p>
          {children}
        </>
      )}
      {step === 4 && (
        <>
          <h3>{name}</h3>
          <p>
            {[profile?.program, profile?.service, profile?.shifts]
              .filter(Boolean)
              .join(" · ")}
          </p>
          <p>
            {rooms.length} storage areas ·{" "}
            {rooms.map((r) => r.name).join(" · ") || "Add a room when ready"}
          </p>
          <button onClick={() => move(3)}>Manage employee access</button>
        </>
      )}
      {site && !adding && step < 4 && (
        <div className="wbar">
          <button disabled={busy} className="outline" onClick={() => move(4)}>
            {step === 3 ? "Finish setup" : "Finish later"}
          </button>
          {step < 3 && (
            <button
              disabled={busy}
              className="outline"
              onClick={() => move(step + 1)}
            >
              Skip this step
            </button>
          )}
        </div>
      )}
    </section>
  );
}
