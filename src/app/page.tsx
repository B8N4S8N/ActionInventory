"use client";
import { useState, useEffect, useRef } from "react";
import { createClient } from "@supabase/supabase-js";
import {
  ArrowUpRight,
  ArrowDown,
  Sun,
  Moon,
  Monitor,
  Camera,
  Box,
  PackageOpen,
  ChevronRight,
  X,
  Check,
  Layers,
} from "lucide-react";
import Art from "./Art";
import Desk from "./Desk";
const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const db = url && key ? createClient(url, key) : null;
const supplies = [
  { name: "Bath towels", unit: "towels", start: 32, min: 12, target: 40 },
  { name: "Nitrile gloves", unit: "boxes", start: 4, min: 6, target: 16 },
  { name: "Toilet paper", unit: "rolls", start: 60, min: 24, target: 96 },
  { name: "Laundry detergent", unit: "bottles", start: 9, min: 4, target: 12 },
];
function Preview() {
  const [tab, setTab] = useState(0),
    [events, log] = useState<{ i: number; n: number; balance: number }[]>([]);
  const stock = supplies.map((v, i) => ({
    ...v,
    i,
    qty: events.find((e) => e.i === i)?.balance ?? v.start,
  }));
  const low = stock.filter((v) => v.qty <= v.min);
  return (
    <section className="preview" id="preview">
      <div className="tools">
        <span>
          <Box /> Supply room
        </span>
        <small>Interactive demo</small>
        <button
          onClick={() => {
            log([]);
            setTab(0);
          }}
        >
          Reset
        </button>
      </div>
      <nav>
        {["Inventory", "Activity", "Restock"].map((v, i) => (
          <button key={v} aria-pressed={tab === i} onClick={() => setTab(i)}>
            {v}
            {i === 2 && <b>{low.length}</b>}
          </button>
        ))}
      </nav>
      <div className="sheet">
        <p aria-live="polite">
          {tab === 0
            ? events.length
              ? supplies[events[0].i].name +
                " · " +
                (events[0].n > 0 ? "Received" : "Used") +
                " 1 · " +
                events[0].balance +
                " remaining"
              : "Try adding or using supplies. Changes stay in this demo."
            : tab === 1
              ? "Every change includes the new balance."
              : "Refill quantities bring each item back to its target."}
        </p>
        {tab === 1 ? (
          events.length ? (
            events.map((e, j) => (
              <div className="record" key={j}>
                <strong>{supplies[e.i].name}</strong>
                <span>{e.n > 0 ? "Received +1" : "Used −1"}</span>
                <span>{e.balance} left</span>
              </div>
            ))
          ) : (
            <div className="empty">
              Add or use an item in Inventory to see its history.
            </div>
          )
        ) : (
          (tab === 2 ? low : stock).map(
            ({ name, unit, min, target, qty, i }) => (
              <div key={name} className="record">
                <strong>
                  <i>{["▤", "✧", "◉", "◒"][i]}</i>
                  {name}
                </strong>
                <span className="amount">
                  {qty} {unit}
                  <div>
                    <div
                      style={{
                        width: Math.min(100, (qty / target) * 100) + "%",
                        background: qty <= min ? "#ffa928" : undefined,
                      }}
                    />
                  </div>
                </span>
                <span className={qty <= min ? "warn" : ""}>
                  {tab === 2
                    ? "Target " + target
                    : qty <= min
                      ? "Low stock"
                      : "In stock"}
                </span>
                {tab === 2 ? (
                  <b>Refill {target - qty}</b>
                ) : (
                  <div className="adjust">
                    {[-1, 1].map((n) => (
                      <button
                        key={n}
                        aria-label={(n > 0 ? "Add one " : "Use one ") + name}
                        disabled={qty === 0 && n < 0}
                        onClick={() =>
                          log([{ i, n, balance: qty + n }, ...events])
                        }
                      >
                        {n > 0 ? "+" : "−"}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            ),
          )
        )}
        {tab === 2 && !low.length && (
          <div className="empty">All supplies are above their minimums.</div>
        )}
      </div>
    </section>
  );
}
const features = [
  [
    Camera,
    "Start with a photo",
    "Capture a delivery or pull, choose Add or Use, then match the photo to one or more products.",
  ],
  [
    Layers,
    "Count across brands",
    "Keep different brands under one product profile. Search by name, category or alias.",
  ],
  [
    Box,
    "Check each room",
    "See what’s on hand by room. Record an opening balance and explain corrections after a physical count.",
  ],
  [
    PackageOpen,
    "Plan the next order",
    "Set a minimum and a target. Managers can review the suggested refill and approve or deny each item.",
  ],
  [
    Check,
    "Trace a change",
    "Check who moved supplies, when, and how much remained. Filter recent activity and compare usage by product.",
  ],
  [
    Monitor,
    "Give each role the right view",
    "Staff log stock and see their recent entries. Managers review team activity. Admins manage access and setup.",
  ],
] as const;
export default function Page() {
  const [theme, T] = useState("dark"),
    [mode, M] = useState(""),
    [data, D] = useState<any>(),
    [msg, S] = useState(""),
    [busy, B] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  function open(x: string) {
    if (x === "Sign in" && db && location.pathname !== "/app") {
      db.auth.getSession().then(({ data }) => {
        if (data.session) location.assign("/app");
      });
    }
    M(x);
    S("");
    modal.current?.showModal();
  }
  async function read() {
    if (!db) throw Error("Inventory connection pending.");
    const { data, error } = await db.rpc("inventory", { op: "read" });
    if (error) throw error;
    if (location.pathname !== "/app") history.replaceState(null, "", "/app");
    D(data);
  }
  useEffect(() => {
    T(localStorage.theme || "dark");
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    if (
      location.pathname === "/app" ||
      location.hash.includes("access_token")
    ) {
      if (!db) {
        open("Sign in");
        S("Inventory connection pending.");
        return;
      }
      db.auth.getUser().then(async ({ data }) => {
        if (!data.user) return open("Sign in");
        try {
          await read();
        } catch {
          open("Sign in");
          S("Your membership could not be verified.");
        }
      });
    }
  }, []);
  async function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!db) return S("Inventory connection pending. Please try again later.");
    B(true);
    S("");
    const f = new FormData(e.currentTarget),
      email = String(f.get("email")).trim().toLowerCase();
    try {
      if (mode === "Request access") {
        let { error } = await db.rpc("inventory_request", {
          address: email,
          person: f.get("name"),
        });
        if (error) throw error;
        S("Request received. Once approved, return here and choose Sign in.");
      } else {
        const { error } = await db.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: "https://actioninventory.vercel.app/app",
            shouldCreateUser: true,
          },
        });
        if (error)
          throw Error(
            "Unable to send the link. Check your invitation or contact the administrator.",
          );
        S("Check your email for a sign-in link. Open it on this device.");
      }
    } catch (err: any) {
      S(err.message);
    } finally {
      B(false);
    }
  }
  const themeBtn = (
    <button
      className="round"
      title={"Theme: " + theme}
      aria-label={"Change theme. Current " + theme}
      onClick={() => {
        const v =
          theme === "system" ? "dark" : theme === "dark" ? "light" : "system";
        T(v);
        localStorage.theme = v;
      }}
    >
      {theme === "system" ? <Monitor /> : theme === "dark" ? <Moon /> : <Sun />}
    </button>
  );
  return (
    <main data-theme={theme}>
      {data && db ? (
        <Desk {...{ data, db, read, themeBtn }} />
      ) : (
        <>
          <div className="market">
            <header>
              <a className="brand" href="/">
                <img src="/icon-192.png" alt="" />
                Action OS
              </a>
              <nav>
                <a href="#preview">Demo</a>
                <a href="#features">Features</a>
                {themeBtn}
                <button className="outline" onClick={() => open("Sign in")}>
                  Sign in <ArrowUpRight size={16} />
                </button>
              </nav>
            </header>
            <section className="lead">
              <div>
                <small>MWVCAA　 /　 Inventory</small>
                <h1>
                  See what’s left.
                  <br />
                  <span>Know what to order.</span>
                </h1>
                <p>
                  Track supplies across rooms and shifts. Give staff a quick way
                  to record what they use and managers a clear list of what
                  needs restocking.
                </p>
                <nav>
                  <a className="primary" href="#preview">
                    Try the demo <ArrowDown size={17} />
                  </a>
                  <button
                    className="outline"
                    onClick={() => open("Request access")}
                  >
                    Request access
                  </button>
                </nav>
              </div>
              <Art />
            </section>
            <Preview />
            <section id="features">
              <small>Inside Action OS</small>
              <h2>One inventory for every shift.</h2>
              <div className="featureGrid">
                {features.map(([Icon, title, copy]) => (
                  <article key={title}>
                    <Icon />
                    <h3>{title}</h3>
                    <p>{copy}</p>
                  </article>
                ))}
              </div>
            </section>
            <section className="closing">
              <h2>At the shelf or at your desk.</h2>
              <p>
                Open Action OS in your browser or add it to your phone’s home
                screen. Access is by invitation.
              </p>
              <button onClick={() => open("Request access")}>
                Request access <ArrowUpRight size={17} />
              </button>
            </section>
            <footer>Made by Ryan with ❤️ for MWVCAA</footer>
          </div>
          <dialog ref={modal}>
            <form onSubmit={submit}>
              <div className="line">
                <h3>{mode}</h3>
                <button
                  type="button"
                  className="round"
                  aria-label="Close"
                  onClick={() => modal.current?.close()}
                >
                  <X />
                </button>
              </div>
              <p>Access is by invitation for Tanner Project staff.</p>
              {mode === "Request access" && (
                <label>
                  Full name
                  <input name="name" required maxLength={120} />
                </label>
              )}
              <label>
                Work email
                <input
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                />
              </label>
              <button disabled={busy}>
                {busy
                  ? "Please wait…"
                  : mode === "Sign in"
                    ? "Email sign-in link"
                    : "Send request"}
              </button>
              <output>{msg}</output>
              <button
                type="button"
                className="outline"
                onClick={() =>
                  open(mode === "Sign in" ? "Request access" : "Sign in")
                }
              >
                {mode === "Sign in" ? "Request access" : "Sign in"}
              </button>
            </form>
          </dialog>
        </>
      )}
    </main>
  );
}
