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
const chapters = [
  [
    "Capture",
    "Photograph a delivery. Choose a room and review each quantity before it reaches the shelf.",
  ],
  [
    "Consolidate",
    "Different brands, one supply. Count toilet paper by the roll, whatever the packaging.",
  ],
  [
    "Track",
    "See what came in, what went out and what the next shift will find.",
  ],
  [
    "Anticipate",
    "Set a minimum for each shelf. Review a shortage before the last roll leaves the room.",
  ],
];
function Tour() {
  return (
    <div id="tour">
      {chapters.map(([title, description], i) => (
        <section className={"scene s" + i} key={title}>
          <div>
            <small>HOW IT WORKS　 /　0{i + 1} OF 04</small>
            <h2>{title}.</h2>
            <p>{description}</p>
          </div>
          <article className="demo">
            <small>ILLUSTRATIVE WORKFLOW</small>
            {i === 0 ? (
              <>
                <div className="scan">
                  <PackageOpen size={104} strokeWidth={1} />
                  <Camera />
                </div>
                <b>Utility room · Receive stock</b>
              </>
            ) : i === 1 ? (
              <>
                <div className="split">
                  <span>2 × 12 rolls</span>
                  <span>1 × 24 rolls</span>
                </div>
                <Layers />
                <h3>48 rolls</h3>Toilet paper
              </>
            ) : i === 2 ? (
              <>
                {[
                  "Opening balance|24",
                  "Received|+48",
                  "Pulled|−6",
                  "On hand|66 rolls",
                ].map((v) => (
                  <div className="line" key={v}>
                    {v.split("|")[0]}
                    <b>{v.split("|")[1]}</b>
                  </div>
                ))}
              </>
            ) : (
              <>
                <Box />
                <h3>8 rolls left</h3>
                <progress value={8} max={24} />
                <p>Below minimum of 12</p>
                <b>Restock 16 to reach 24</b>
              </>
            )}
          </article>
        </section>
      ))}
    </div>
  );
}
export default function Page() {
  const [theme, T] = useState("system"),
    [mode, M] = useState(""),
    [data, D] = useState<any>(),
    [msg, S] = useState(""),
    [busy, B] = useState(false);
  const modal = useRef<HTMLDialogElement>(null);
  function open(x: string) {
    M(x);
    S("");
    modal.current?.showModal();
  }
  async function read() {
    if (!db) throw Error("Inventory connection pending.");
    const { data, error } = await db.rpc("inventory", { op: "read" });
    if (error) throw error;
    D(data);
  }
  useEffect(() => {
    T(localStorage.theme || "system");
    navigator.serviceWorker?.register("/sw.js").catch(() => {});
    if (
      location.pathname === "/app" ||
      location.hash.includes("access_token")
    ) {
      if (!db) {
        open("Sign in");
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
            emailRedirectTo: location.origin + "/app",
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
          <header>
            <a className="brand" href="/">
              <img src="/icon-192.png" alt="" />
              action os
            </a>
            <nav>
              {themeBtn}
              <button className="outline" onClick={() => open("Sign in")}>
                Sign in <ArrowUpRight size={17} />
              </button>
            </nav>
          </header>
          <section className="hero">
            <div className="copy">
              <small>MWVCAA　 /　 INVENTORY</small>
              <h1>
                Know what <br />
                you have.
                <br />
                <em>
                  Know what <br />
                  you need.
                </em>
              </h1>
              <p>
                Keep supplies moving across shifts, from the first delivery to
                the next order.
              </p>
              <button onClick={() => open("Request access")}>
                Request access <ArrowUpRight size={19} />
              </button>
            </div>
            <Art />
          </section>
          <a href="#tour" className="scroll">
            <ArrowDown size={16} /> Explore the workflow
          </a>
          <Tour />
          <section className="end">
            <small>ACTION OS　 /　 INVENTORY</small>
            <h2>
              Better systems.
              <br />
              <em>More room for people.</em>
            </h2>
            <p>Open the app on your phone or save it to your home screen.</p>
            <button onClick={() => open("Request access")}>
              Request access <ArrowUpRight />
            </button>
            <button className="outline" onClick={() => open("Sign in")}>
              Sign in
            </button>
            <footer>Made by Ryan with ❤️ for MWVCAA.</footer>
          </section>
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
