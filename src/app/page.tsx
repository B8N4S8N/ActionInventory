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
const beats = [
  [
    "MWVCAA   /   Inventory",
    "Action",
    "OS",
    "Track what comes in, what goes out, and what the next shift needs.",
  ],
  [
    "01   /   Receive",
    "Stock the",
    "shelf.",
    "Two cases arrive. Add a photo and confirm 24 rolls per case. The supply room now holds 48 rolls.",
  ],
  [
    "02   /   Pull",
    "Log the",
    "handoff.",
    "Take 18 rolls upstairs. Record the pull so the next shift knows there are 30 left.",
  ],
  [
    "03   /   Restock",
    "Catch the",
    "shortfall.",
    "Another 12 go out. With 18 left, you’re below the minimum of 24. Review a refill before the shelf runs empty.",
  ],
  [
    "Tanner Project   /   Invite only",
    "Your shift",
    "starts here.",
    "Open Action OS on your phone or desktop. Add it to your home screen for quick access.",
  ],
];
function jump(i: number) {
  const el = document.querySelector(".story")!;
  window.scrollTo({
    top:
      el.getBoundingClientRect().top +
      scrollY +
      ((el.clientHeight - el.firstElementChild!.clientHeight) * i) / 4,
    behavior: matchMedia("(prefers-reduced-motion: reduce)").matches
      ? "instant"
      : "smooth",
  });
}
export default function Page() {
  const [theme, T] = useState("dark"),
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
          <div className="story">
            <div className="stage">
              <Art />
              <header>
                <a className="brand" href="/">
                  <img src="/icon-192.png" alt="" />
                  Action OS
                </a>
                <nav>
                  {themeBtn}
                  <button className="outline" onClick={() => open("Sign in")}>
                    Sign in <ArrowUpRight size={17} />
                  </button>
                </nav>
              </header>

              {beats.map(([tag, title, word, body], i) => (
                <section key={tag} className="beat">
                  <small>{tag}</small>
                  <h1>
                    {title}
                    {i === 0 ? " " : <br />}
                    <em>{word}</em>
                  </h1>
                  <p>{body}</p>
                  {i === 0 || i === 4 ? (
                    <button onClick={() => open("Request access")}>
                      Request access <ArrowUpRight size={18} />
                    </button>
                  ) : (
                    <button className="outline" onClick={() => jump(i + 1)}>
                      {i === 3 ? "Open access options" : "Next step"}{" "}
                      <ArrowDown size={16} />
                    </button>
                  )}
                  {i === 4 && (
                    <div className="credit">
                      Made by Ryan with ❤️ for MWVCAA
                    </div>
                  )}
                </section>
              ))}
              <div className="glass">
                <small>Supply room　 /　 Demo</small>
                <h3>Toilet paper</h3>
                <div className="meter" />
                <div className="stats">
                  {[
                    "48 rolls　 +24 × 2",
                    "30 rolls　 −18",
                    "18 rolls　 Low stock",
                  ].map((x) => (
                    <b key={x}>{x}</b>
                  ))}
                </div>
              </div>
              <div className="rail">
                <button onClick={() => jump(1)}>
                  Explore <ArrowDown size={15} />
                </button>
                <nav>
                  {beats.map(([tag], i) => (
                    <button
                      key={tag}
                      aria-label={tag}
                      onClick={() => jump(i)}
                    />
                  ))}
                </nav>
                <button onClick={() => jump(4)}>
                  Access <ArrowUpRight size={15} />
                </button>
              </div>
            </div>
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
