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
const returning =
  typeof window !== "undefined" &&
  /access_token=|error=/.test(window.location.hash);
const db = url && key ? createClient(url, key) : null;
const supplies = [
  { name: "Bath towels", unit: "towels", start: 32, min: 12, target: 40 },
  { name: "Nitrile gloves", unit: "boxes", start: 4, min: 6, target: 16 },
  { name: "Toilet paper", unit: "rolls", start: 60, min: 24, target: 96 },
  { name: "Laundry detergent", unit: "bottles", start: 9, min: 4, target: 12 },
];
type Entry = { i: number; n: number; balance: number };
function Preview({
  stock,
  events,
  log,
}: {
  stock: ((typeof supplies)[number] & { i: number; qty: number })[];
  events: Entry[];
  log: (e: Entry[]) => void;
}) {
  const [tab, setTab] = useState(0);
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
  const [pin, pick] = useState(0);
  const [events, log] = useState<{ i: number; n: number; balance: number }[]>(
    [],
  );
  const stock = supplies.map((v, i) => ({
    ...v,
    i,
    qty: events.find((e) => e.i === i)?.balance ?? v.start,
  }));

  const [theme, T] = useState("light"),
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
  const [passwordMode, setPasswordMode] = useState(true);
  const [sentUntil, setSentUntil] = useState(0);
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!sentUntil) return;
    const tick = () =>
      setSeconds(Math.max(0, Math.ceil((sentUntil - Date.now()) / 1000)));
    tick();
    const id = setInterval(tick, 1000);
    return () => clearInterval(id);
  }, [sentUntil]);
  useEffect(() => {
    T(localStorage.theme || "light");
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    const callback = returning;
    if (!db) {
      if (location.pathname === "/app") open("Sign in");
      return;
    }
    const client = db;
    let active = true;
    async function resume() {
      const { data, error } = await client.auth.getSession();
      if (!active) return;
      if (!data.session || error) {
        if (callback || location.pathname === "/app") {
          M("Sign in");
          modal.current?.showModal();
          if (callback)
            S(
              "This sign-in link could not be used. Request a fresh link or use your password.",
            );
        }
        return;
      }
      if (callback || location.pathname === "/app") {
        try {
          await read();
        } catch {
          M("Sign in");
          modal.current?.showModal();
          S("Unable to load inventory. Please sign in again.");
        }
      }
    }
    resume();
    return () => {
      active = false;
    };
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
      } else if (passwordMode) {
        const { error } = await db.auth.signInWithPassword({
          email,
          password: String(f.get("password")),
        });
        if (error)
          throw Error(
            error.status === 429
              ? "Too many attempts. Wait before trying again."
              : "Sign-in failed. Check your app password or choose an email link.",
          );
        await read();
      } else {
        const { error } = await db.auth.signInWithOtp({
          email,
          options: {
            emailRedirectTo: "https://actioninventory.vercel.app",
            shouldCreateUser: true,
          },
        });
        if (
          error?.status === 429 ||
          error?.code === "over_email_send_rate_limit"
        )
          throw Error(
            "Supabase has paused sign-in emails due to its sending limit. Use your app password or try again in an hour.",
          );
        if (error)
          throw Error(
            "Could not send the email. Check the address and your network, then try again.",
          );
        setSentUntil(Date.now() + 60000);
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
              <div className="pitch">
                <small>MWVCAA　 /　 Inventory</small>
                <h1>
                  Supply room,
                  <br />
                  <em>sorted.</em>
                </h1>
                <p>
                  Log a delivery from your phone. See what each shift used and
                  how much to reorder, room by room.
                </p>
                <nav>
                  <a className="primary" href="#preview">
                    Try the demo <ArrowDown size={18} />
                  </a>
                  <button
                    className="outline"
                    onClick={() => open("Request access")}
                  >
                    Request access
                  </button>
                </nav>
              </div>
              <div className="stillLife">
                <img
                  src="/stock.webp"
                  fetchPriority="high"
                  alt="A cobalt supply crate packed with towels, paper rolls, gloves and detergent"
                />
                {[
                  [27, 29, 0],
                  [60, 35, 2],
                  [63, 16, 3],
                ].map(([x, y, i]) => (
                  <button
                    key={i}
                    style={{ left: x + "%", top: y + "%" }}
                    aria-label={"Inspect " + stock[i].name}
                    aria-pressed={pin === i}
                    onClick={() => pick(pin === i ? -1 : i)}
                  >
                    +
                    {pin === i && (
                      <span>
                        {stock[i].name}
                        <b>
                          {stock[i].qty} {stock[i].unit} · Demo
                        </b>
                      </span>
                    )}
                  </button>
                ))}
              </div>
            </section>
            <div className="demoTitle">
              <small>Hands-on demo</small>
              <h2>Try a shift change.</h2>
              <p>
                Three boxes of gloves just arrived. Tap + three times and watch
                the restock alert clear.
              </p>
            </div>
            <Preview stock={stock} events={events} log={log} />
            <section id="features">
              <div>
                <small>Inside Action OS</small>
                <h2>
                  From the shelf
                  <br />
                  to the order desk.
                </h2>
                <Art />
              </div>
              <div className="indexList">
                {features.map(([Icon, title, copy], i) => (
                  <details key={title} open={i === 0}>
                    <summary>
                      <Icon />
                      {title}
                    </summary>
                    <p>{copy}</p>
                  </details>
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
              {mode === "Sign in" && passwordMode && (
                <label>
                  Action OS password
                  <input
                    name="password"
                    required
                    type="password"
                    autoComplete="current-password"
                  />
                </label>
              )}
              <button
                disabled={
                  busy || (mode === "Sign in" && !passwordMode && seconds > 0)
                }
              >
                {busy
                  ? "Please wait…"
                  : mode === "Sign in"
                    ? passwordMode
                      ? "Sign in"
                      : seconds
                        ? "Resend in " + seconds + "s"
                        : "Email sign-in link"
                    : "Send request"}
              </button>
              <output aria-live="polite">{msg}</output>
              {mode === "Sign in" && (
                <button
                  type="button"
                  className="outline"
                  disabled={busy}
                  onClick={() => {
                    setPasswordMode(!passwordMode);
                    S("");
                  }}
                >
                  {passwordMode
                    ? "Use an email link instead"
                    : "Use a password instead"}
                </button>
              )}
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
