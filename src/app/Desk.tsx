"use client";
import { useState, useEffect, useRef } from "react";
import { PackagePlus, PackageMinus } from "lucide-react";
import type { SupabaseClient } from "@supabase/supabase-js";
type Row = Record<string, any>;
function Photo({
  db,
  path,
  tile,
}: {
  tile?: boolean;
  db: SupabaseClient;
  path: string;
}) {
  const [url, set] = useState("");
  useEffect(() => {
    let active = true;
    set("");
    if (path)
      db.storage
        .from("supplies")
        .createSignedUrl(path, 300)
        .then(({ data }) => {
          if (active) set(data?.signedUrl || "");
        });
    return () => {
      active = false;
    };
  }, [path, db]);
  return url ? (
    tile ? (
      <img src={url} alt="" />
    ) : (
      <a href={url} target="_blank" rel="noreferrer">
        <img src={url} alt="View supply photo" />
      </a>
    )
  ) : null;
}
export default function Desk({
  data: d,
  db,
  read,
  themeBtn,
}: {
  data: Row;
  db: SupabaseClient;
  read: () => Promise<void>;
  themeBtn: React.ReactNode;
}) {
  const [page, P] = useState("Home"),
    [room, R] = useState(d.rooms[0]?.id || ""),
    [msg, S] = useState(""),
    [busy, B] = useState(false),
    [search, Q] = useState(""),
    [batch, L] = useState<Row[]>([]),
    [days, F] = useState("7");
  const last = useRef<Row>({});
  const admin = d.role === "admin",
    manager = d.role !== "staff",
    items: Row[] = d.items,
    rooms: Row[] = d.rooms;
  const item = (id: string) => items.find((v) => v.id === id)!,
    match = (x: Row) =>
      [x.name, x.category, x.aliases]
        .join(" ")
        .toLowerCase()
        .includes(search.toLowerCase());
  const stocks = d.stock.filter((v: Row) => v.room === room),
    stock = (id: string) => stocks.find((v: Row) => v.item === id);
  const low = stocks.filter((v: Row) => v.qty <= v.minimum);
  const events = d.events.filter(
    (v: Row) =>
      v.room === room &&
      new Date(v.posted).getTime() > Date.now() - Number(days) * 86400000 &&
      (match(item(v.item)) || v.actor.includes(search)),
  );
  const [capture, setCapture] = useState<File>();
  const [preview, setPreview] = useState("");
  useEffect(() => {
    if (!capture) {
      setPreview("");
      return;
    }
    const href = URL.createObjectURL(capture);
    setPreview(href);
    return () => URL.revokeObjectURL(href);
  }, [capture]);
  function go(x: string) {
    if (x !== "Receive" && x !== "Pull") setCapture(undefined);
    P(x);
    S("");
    Q("");
    L([]);
  }
  async function run(op: string, p: Row = {}, file?: File) {
    if (busy) return;
    B(true);
    S("");
    try {
      if (op !== "read") {
        if (file?.size) {
          if (file.size > 6000000) throw Error("Choose an image under 6 MB.");
          const {
            data: { user },
          } = await db.auth.getUser();
          if (!user) throw Error("Please sign in again.");
          const path = user.id + "/" + crypto.randomUUID();
          const { error } = await db.storage
            .from("supplies")
            .upload(path, file);
          if (error) throw error;
          p.photo = path;
        }
        if (op === "post") {
          const signature = JSON.stringify({
            ...p,
            photo: file?.name,
            bytes: file?.size,
            modified: file?.lastModified,
          });
          if (last.current.signature !== signature)
            last.current = {
              signature,
              body: { ...p, id: crypto.randomUUID() },
            };
          p = last.current.body;
        }
        const { error } = await db.rpc("inventory", { op, p });
        if (error) throw error;
        last.current = {};
        L([]);
        if (!["member", "review"].includes(op)) go("Home");
      }
      try {
        await read();
        S(
          op === "read"
            ? "Updated"
            : op === "post"
              ? p.kind +
                " recorded · " +
                p.lines
                  .map(
                    (v: Row) =>
                      v.qty + " " + item(v.item).unit + " " + item(v.item).name,
                  )
                  .join(", ")
              : "Saved",
        );
      } catch {
        S(
          op === "read"
            ? "Refresh failed. Please sign in again."
            : "Saved. Refresh to see the latest stock.",
        );
      }
    } catch (e: any) {
      S(e.message);
    } finally {
      B(false);
    }
  }
  useEffect(() => {
    if (!room && rooms.length) R(rooms[0].id);
  }, [d]);
  function submit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const p: Row = Object.fromEntries(new FormData(e.currentTarget));
    let file = capture ?? p.file;
    delete p.file;
    if (page === "Access") return run("member", p);
    if (page === "New room") return run("room", p);
    if (page === "New product") return run("item", { ...p, room }, file);
    if (!batch.length) return S("Select a product first.");
    run("post", { room, kind: page, lines: batch, note: p.note }, file);
  }
  const posting = ["Receive", "Pull", "Opening", "Count"].includes(page);
  const photo = (
    <label>
      Camera or gallery · JPEG, PNG, WebP
      <input
        type="file"
        name="file"
        accept="image/jpeg,image/webp,image/png"
        required={page === "New product"}
      />
    </label>
  );
  const find = (
    <input
      placeholder="Search products, categories or brands"
      aria-label="Search"
      value={search}
      onChange={(e) => Q(e.target.value)}
    />
  );
  return (
    <div className="desk">
      <header>
        <a className="brand" href="/">
          <img src="/icon-192.png" alt="" />
          action os
        </a>
        <nav>
          {themeBtn}
          <button
            className="outline"
            onClick={async () => {
              await db.auth.signOut({ scope: "local" });
              location.assign("/");
            }}
          >
            Sign out
          </button>
        </nav>
      </header>
      <details>
        <summary style={{ cursor: "pointer" }}>Set Action OS password</summary>
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            const form = e.currentTarget;
            const values = new FormData(form);
            if (values.get("new") !== values.get("repeat"))
              return S("Passwords must match.");
            B(true);
            try {
              const { error } = await db.auth.updateUser({
                password: String(values.get("new")),
              });
              if (error) S(error.message);
              else {
                form.reset();
                S(
                  "Password saved. Use your work email and this password next time.",
                );
              }
            } catch {
              S("Unable to save. Check your connection.");
            } finally {
              B(false);
            }
          }}
        >
          <label>
            New password · 12 characters minimum
            <input
              type="password"
              autoComplete="new-password"
              name="new"
              minLength={12}
              required
            />
          </label>
          <label>
            Confirm password
            <input
              type="password"
              autoComplete="new-password"
              name="repeat"
              minLength={12}
              required
            />
          </label>
          <button disabled={busy}>Save password</button>
        </form>
      </details>
      <small>TANNER PROJECT　 /　{d.role}</small>
      <div className="line">
        <h2>{page}</h2>
        <button className="outline" onClick={() => run("read")}>
          Refresh
        </button>
      </div>
      <label>
        Storage room
        <select
          value={room}
          disabled={busy}
          onChange={(e) => {
            R(e.target.value);
            go("Home");
          }}
        >
          {!rooms.length && <option>Set up a room</option>}
          {rooms.map((x) => (
            <option key={x.id} value={x.id}>
              {x.name}
            </option>
          ))}
        </select>
      </label>
      <nav>
        {[
          "Home",
          "Inventory",
          "Activity",
          ...(manager ? ["Restock"] : []),
          ...(admin
            ? ["New room", "New product", "Opening", "Count", "Access"]
            : []),
        ].map((x) => (
          <button
            disabled={
              busy || (!room && !["Access", "Home", "New room"].includes(x))
            }
            key={x}
            className={x === page ? "" : "outline"}
            onClick={() => go(x)}
          >
            {x}
          </button>
        ))}
      </nav>
      <output aria-live="polite">{busy ? "Working…" : msg}</output>
      {room &&
        items.length > 0 &&
        (page === "Home" || page === "Receive" || page === "Pull") && (
          <article>
            <label>
              {capture ? "Replace photo" : "Start with a photo"}
              <input
                type="file"
                disabled={busy}
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (!f) return;
                  e.target.value = "";
                  if (f.size > 6000000) return S("Choose an image under 6 MB.");
                  S("");
                  setCapture(f);
                }}
              />
            </label>
            {capture && (
              <>
                <img
                  style={{ width: "100%", height: 190, objectFit: "contain" }}
                  src={preview || undefined}
                  alt="Supplies to match"
                />
                <button
                  disabled={busy}
                  className="outline"
                  onClick={() => setCapture(undefined)}
                >
                  Remove photo
                </button>
                <p>
                  {page === "Home"
                    ? "Are you adding or using these supplies?"
                    : "Match the photo to product profiles below. Enter the total quantity for each product."}
                </p>
              </>
            )}
          </article>
        )}
      {page === "Home" && (
        <>
          <div className="split">
            {["Receive", "Pull"].map((x, i) => (
              <button
                key={x}
                disabled={!room || !items.length || busy}
                onClick={() => go(x)}
              >
                {i ? <PackageMinus /> : <PackagePlus />}
                {capture ? (i ? "Use supplies" : "Add supplies") : x + " stock"}
              </button>
            ))}
          </div>
          {!rooms.length || !items.length ? (
            <p>
              {admin
                ? "Add a room, then a product and its opening count."
                : "Waiting for inventory setup."}
            </p>
          ) : (
            manager && (
              <>
                <h3>{low.length} at or below minimum</h3>
                <button className="outline" onClick={() => go("Restock")}>
                  Review supplies
                </button>
              </>
            )
          )}
          <p>
            Install from your browser menu or use Share → Add to Home Screen on
            iPhone.
          </p>
        </>
      )}
      {(posting || page === "Inventory") && (
        <>
          {find}
          <div className="catalog">
            {items.filter(match).map((x) => (
              <button
                className="tile"
                key={x.id}
                disabled={busy}
                onClick={() => {
                  if (!posting) go("Pull");
                  if (!posting || !batch.some((v) => v.item === x.id))
                    L([
                      ...(posting ? batch : []),
                      { item: x.id, qty: 1, expected: stock(x.id)?.qty || 0 },
                    ]);
                }}
              >
                <Photo tile db={db} path={x.photo} />
                <span>
                  {x.name}
                  <small>
                    {stock(x.id)?.qty ?? 0} {x.unit} ·{" "}
                    {posting ? "Add" : "Pull"}
                  </small>
                </span>
              </button>
            ))}
          </div>
        </>
      )}
      {posting && (
        <form onSubmit={submit}>
          {batch.map((x, i) => (
            <div className="line" key={x.item}>
              <label>
                {item(x.item).name} ({item(x.item).unit})
                <input
                  type="number"
                  min={page === "Count" ? 0 : 1}
                  required
                  value={x.qty}
                  onChange={(e) =>
                    L(
                      batch.map((v) =>
                        v === x ? { ...v, qty: e.target.value } : v,
                      ),
                    )
                  }
                />
              </label>
              <button
                type="button"
                className="outline"
                onClick={() => L(batch.filter((v) => v !== x))}
              >
                Remove
              </button>
            </div>
          ))}
          <label>
            Notes {page === "Count" ? "· include reason" : ""}
            <input name="note" required={page === "Count"} />
          </label>
          {page !== "Receive" && page !== "Pull" && photo}
          <button disabled={busy || !batch.length}>
            Confirm {page.toLowerCase()}
          </button>
        </form>
      )}
      {(page === "New product" || page === "New room") && (
        <form key={page} onSubmit={submit}>
          <label>
            Name
            <input required name="name" />
          </label>
          {page === "New product" && (
            <>
              {["unit", "category", "aliases", "minimum", "target"].map(
                (n, i) => (
                  <label key={n}>
                    {
                      [
                        "Base unit (e.g. rolls)",
                        "Category",
                        "Equivalent brands",
                        "Minimum",
                        "Target",
                      ][i]
                    }
                    <input
                      name={n}
                      required={i !== 2}
                      type={i > 2 ? "number" : "text"}
                      min={0}
                    />
                  </label>
                ),
              )}
              {photo}
            </>
          )}
          <button disabled={busy}>Save</button>
        </form>
      )}
      {page === "Activity" && (
        <>
          {find}
          <select
            aria-label="Date range"
            value={days}
            onChange={(e) => F(e.target.value)}
          >
            {[1, 7, 30, 365].map((n) => (
              <option key={n} value={n}>
                Last {n} days
              </option>
            ))}
          </select>
          <p>
            From the latest {manager ? "500 records" : "10 of your entries"}{" "}
            across rooms.
          </p>
          {manager &&
            items.map((x) => {
              let n = events
                .filter((e: Row) => e.item === x.id && e.kind === "Pull")
                .reduce((s: number, e: Row) => s - e.delta, 0);
              return n ? (
                <div key={x.id}>
                  {x.name} · {n} {x.unit} pulled
                  <progress value={n} max={n + (stock(x.id)?.qty || 0)} />
                </div>
              ) : null;
            })}
          {events.length === 0 && <p>No matching activity.</p>}
          {events.map((v: Row) => (
            <div className="line" key={v.id}>
              <div>
                <b>
                  {v.kind} · {item(v.item).name} {v.delta > 0 ? "+" : ""}
                  {v.delta}
                </b>
                <p>
                  {new Date(v.posted).toLocaleString()} · {v.actor} · Balance{" "}
                  {v.balance} {item(v.item).unit}
                </p>
                {v.note}
              </div>
              <Photo path={v.photo} db={db} />
            </div>
          ))}
        </>
      )}
      {page === "Restock" && (
        <>
          <p>Grant codes pending setup. Decisions reset when stock moves.</p>
          {!low.length && "No current shortages."}
          {low.map((v: Row) => (
            <article key={v.item}>
              <b>
                {item(v.item).name} · {v.qty} on hand
              </b>
              <p>
                Minimum {v.minimum} · Target {v.target} · Restock{" "}
                {Math.max(0, v.target - v.qty)} {item(v.item).unit}
              </p>
              {d.reviews.find((z: Row) => z.room === room && z.item === v.item)
                ?.status || "Pending"}{" "}
              <button
                disabled={busy}
                onClick={() =>
                  run("review", { room, item: v.item, status: "Approved" })
                }
              >
                Approve
              </button>{" "}
              <button
                className="outline"
                disabled={busy}
                onClick={() =>
                  run("review", { room, item: v.item, status: "Denied" })
                }
              >
                Deny
              </button>
            </article>
          ))}
        </>
      )}
      {page === "Access" && (
        <>
          <p>Approve an email, then give the person the app link to sign in.</p>
          <form onSubmit={submit}>
            <input
              required
              name="email"
              type="email"
              aria-label="Invite email"
              placeholder="Work email"
            />
            <select name="level" aria-label="Role">
              <option>staff</option>
              <option>manager</option>
            </select>
            <button disabled={busy}>Allow access</button>
          </form>
          {d.members.map((v: Row) => (
            <article key={v.email}>
              {v.name} {v.email} · {v.level}
              <nav>
                {v.level !== "admin" &&
                  ["staff", "manager", "denied"].map((level) => (
                    <button
                      disabled={busy}
                      className="outline"
                      key={level}
                      onClick={() => run("member", { email: v.email, level })}
                    >
                      {level}
                    </button>
                  ))}
              </nav>
            </article>
          ))}
        </>
      )}
    </div>
  );
}
