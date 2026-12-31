"use client";
import { useState, useEffect, FormEvent } from "react";
import { createClient } from "@supabase/supabase-js";
import Desk from "../Desk";
import "./workspace.css";

const url = process.env.NEXT_PUBLIC_SUPABASE_URL,
  key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
const db = url && key ? createClient(url, key) : null;
type Membership = {
  org_id: string;
  organization: string;
  employee: string;
  job: string;
  site_id: string | null;
  site: string | null;
};
type Invite = { code: string; agency: string; facility: string; job: string };
type Team = {
  pending: {
    token: string;
    profile_name: string;
    email: string;
    access_level: string;
    facility: string;
    expires: string;
  }[];
  staff: {
    person: string;
    profile_name: string;
    access_level: string;
    facility: string;
  }[];
};
async function rpc(name: string, args: Record<string, unknown> = {}) {
  if (!db) throw Error("Supabase is not configured.");
  const { data, error } = await db.rpc(name, args);
  if (error) throw Error(error.message);
  return data;
}
export default function Workspace() {
  const [preview, showPreview] = useState<Invite>();
  const [address, setAddress] = useState("");
  const [email, E] = useState<string | null>(null),
    [signup, S] = useState(false),
    [busy, B] = useState(false),
    [msg, M] = useState("");
  const [sites, W] = useState<Membership[]>([]),
    [pending, P] = useState<Invite[]>([]),
    [dialog, D] = useState(false);
  const [scope, F] = useState(""),
    [team, A] = useState<Team>(),
    [inventory, I] = useState<Record<string, any>>();
  const current = sites.find((s) => (s.site_id ?? s.org_id) === scope);
  async function run(task: () => Promise<void>) {
    B(true);
    M("");
    try {
      await task();
    } catch (e) {
      M(e instanceof Error ? e.message : "Please try again.");
    } finally {
      B(false);
    }
  }
  async function load(preferred = "", prompt = false) {
    const [list, inbox]: [Membership[], Invite[]] = await Promise.all([
      rpc("my_workspaces"),
      rpc("pending_workspaces"),
    ]);
    W(list);
    P(inbox);
    D(prompt && inbox.length > 0);
    const chosen =
      list.find((s) => s.org_id === preferred) ??
      list.find((s) => (s.site_id ?? s.org_id) === scope) ??
      list[0];
    F(chosen?.site_id ?? chosen?.org_id ?? "");
    return inbox;
  }
  useEffect(() => {
    if (location.hash.startsWith("#invite=")) {
      const code = location.hash.slice(8);
      if (/^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(code))
        sessionStorage.setItem("inviteLink", code);
      history.replaceState(null, "", location.pathname + location.search);
    }
    S(new URLSearchParams(location.search).has("signup"));
    if (!db) {
      M("Missing Supabase configuration.");
      E("");
      return;
    }
    const client = db;
    let active = true,
      identity = "";
    const { data } = client.auth.onAuthStateChange((event, session) => {
      if (!active) return;
      if (!session) {
        identity = "";
        E("");
        W([]);
        P([]);
        A(undefined);
        I(undefined);
        F("");
        D(false);
        return;
      }
      if (identity === session.user.id) return;
      if (identity) {
        location.reload();
        return;
      }
      identity = session.user.id;
      setTimeout(() => {
        if (active && identity === session.user.id)
          void run(async () => {
            const result = await client.auth.getUser();
            const user = result.data.user;
            if (!user?.email_confirmed_at || !user.email) {
              E("");
              throw Error("Verify your email before signing in.");
            }
            E(user.email);
            showPreview(undefined);
            setAddress("");
            const intent = localStorage.getItem("workspaceConsent");
            if (intent) {
              const [code, until] = intent.split(":");
              localStorage.removeItem("workspaceConsent");
              if (Number(until) > Date.now()) {
                const inbox: Invite[] = await rpc("pending_workspaces");
                if (inbox.some((i) => i.code === code)) {
                  try {
                    const org = await rpc("accept_staff_invite", { code });
                    await load(org);
                    M("Invitation accepted.");
                    return;
                  } catch {
                    M(
                      "Invitation could not be completed. Check your invitations.",
                    );
                  }
                }
              }
            }
            await load("", true);
          });
      }, 0);
    });
    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, []);
  async function read() {
    const data = await rpc("inventory", { op: "read", scope });
    I({ ...data, scope });
  }
  useEffect(() => {
    I(undefined);
    A(undefined);
    if (!current?.site_id) return;
    let live = true;
    const refresh = async () => {
      try {
        const [data, people] = await Promise.all([
          rpc("inventory", { op: "read", scope }),
          current.job === "owner"
            ? rpc("workspace_admin", {
                target: current.org_id,
                operation: "list",
                value: "",
              })
            : null,
        ]);
        if (live) {
          I({ ...data, scope });
          A(people);
        }
      } catch (e) {
        if (live) {
          I(undefined);
          A(undefined);
          M((e as Error).message);
        }
      }
    };
    void refresh();
    window.addEventListener("focus", refresh);
    return () => {
      live = false;
      window.removeEventListener("focus", refresh);
    };
  }, [current, scope]);
  function submit(fn: (v: Record<string, string>) => Promise<void>) {
    return (event: FormEvent<HTMLFormElement>) => {
      event.preventDefault();
      const form = event.currentTarget;
      const values = Object.fromEntries(new FormData(form)) as Record<
        string,
        string
      >;
      void run(async () => {
        await fn(values);
        form.reset();
      });
    };
  }
  async function admin(operation: string, value: string) {
    await rpc("workspace_admin", { target: current!.org_id, operation, value });
    await load();
  }
  const notice = msg && <p role="status">{msg}</p>;
  return (
    <main data-theme="light">
      <div className="workspace">
        <div className="wbar">
          <a href="/">▲ Action OS</a>
          {email && (
            <>
              <span>{email}</span>
              <button onClick={() => db?.auth.signOut({ scope: "local" })}>
                Sign out
              </button>
            </>
          )}
        </div>
        {!dialog && notice}
        {email === null ? (
          <p>Checking account…</p>
        ) : !email ? (
          !address ? (
            <form
              key="email"
              className="wcard login"
              onSubmit={submit(async ({ email }) => {
                const normalized = email.trim().toLowerCase();
                const link_id = sessionStorage.getItem("inviteLink");
                const [match] = await rpc("begin_workspace_login", {
                  address: normalized,
                  link_id,
                });
                if (link_id && match) showPreview({ ...match, code: link_id });
                if (link_id && !match)
                  M(
                    "This link does not match or is no longer active. You can still sign in.",
                  );
                setAddress(normalized);
              })}
            >
              <small>Action OS / Workspace</small>
              <h1>{signup ? "Create your account" : "Welcome back"}</h1>
              <p>
                Enter your work email to check for invitations. We’ll show them
                after verification.
              </p>
              <label>
                Work email
                <input
                  autoFocus
                  name="email"
                  type="email"
                  maxLength={320}
                  autoComplete="email"
                  required
                />
              </label>
              <button disabled={busy}>{busy ? "Checking…" : "Continue"}</button>
              <button
                type="button"
                className="outline"
                disabled={busy}
                onClick={() => S(!signup)}
              >
                {signup ? "Already registered? Sign in" : "Create an account"}
              </button>
            </form>
          ) : preview ? (
            <div className="veil">
              <div
                className="wcard login"
                role="dialog"
                aria-modal="true"
                aria-label="Invitation"
              >
                <small>Action OS / Invitation</small>
                <h2>Join {preview.agency}?</h2>
                <p>
                  {preview.facility} · {preview.job}
                </p>
                <p>
                  Access starts after you verify {address}. Already registered?
                  Use your existing password.
                </p>
                <button
                  autoFocus
                  onClick={() => {
                    localStorage.setItem(
                      "workspaceConsent",
                      preview.code + ":" + (Date.now() + 1800000),
                    );
                    sessionStorage.removeItem("inviteLink");
                    showPreview(undefined);
                  }}
                >
                  Accept and continue
                </button>
                <button
                  className="outline"
                  onClick={() => {
                    localStorage.removeItem("workspaceConsent");
                    sessionStorage.removeItem("inviteLink");
                    showPreview(undefined);
                  }}
                >
                  Later
                </button>
              </div>
            </div>
          ) : (
            <form
              key={signup ? "register" : "password"}
              className="wcard login"
              onSubmit={submit(async ({ password, confirmPassword }) => {
                const email = address;
                if (signup && password !== confirmPassword)
                  throw Error("Passwords must match.");
                if (!db) throw Error("Missing Supabase connection.");
                const result = signup
                  ? await db.auth.signUp({
                      email,
                      password,
                      options: { emailRedirectTo: location.origin + "/app" },
                    })
                  : await db.auth.signInWithPassword({ email, password });
                if (result.error) throw Error(result.error.message);
                if (!result.data.session) {
                  S(false);
                  M(
                    "Check your inbox for a verification link. If you already have an account, sign in.",
                  );
                }
              })}
            >
              <small>Action OS / Workspace</small>
              <h1>{signup ? "Create your account" : "Welcome back"}</h1>
              <input
                type="hidden"
                autoComplete="username"
                name="email"
                value={address}
              />
              <button
                className="outline"
                type="button"
                disabled={busy}
                onClick={() => {
                  setAddress("");
                  localStorage.removeItem("workspaceConsent");
                  M("");
                }}
              >
                {address} · Change
              </button>
              <label>
                Password
                <input
                  autoFocus
                  name="password"
                  type="password"
                  autoComplete={signup ? "new-password" : "current-password"}
                  minLength={signup ? 10 : 1}
                  required
                />
              </label>
              {signup && (
                <label>
                  Confirm password
                  <input
                    name="confirmPassword"
                    type="password"
                    autoComplete="new-password"
                    required
                  />
                </label>
              )}
              <button disabled={busy}>
                {signup ? "Create account" : "Sign in"}
              </button>
              <button
                className="outline"
                type="button"
                onClick={() => {
                  S(!signup);
                  M("");
                }}
              >
                {signup ? "Already registered? Sign in" : "Create an account"}
              </button>
              <button
                className="outline"
                type="button"
                onClick={(e) => {
                  void run(async () => {
                    if (!address || !db)
                      throw Error("Enter your work email first.");
                    const { error } = await db.auth.signInWithOtp({
                      email: address,
                      options: {
                        shouldCreateUser: false,
                        emailRedirectTo: location.origin + "/app",
                      },
                    });
                    if (error) throw Error(error.message);
                    M("Check your inbox for a sign-in link.");
                  });
                }}
              >
                Email a sign-in link
              </button>
            </form>
          )
        ) : (
          <>
            <div className="wbar">
              {current && (
                <label>
                  Workspace and facility
                  <select
                    disabled={busy}
                    value={scope}
                    onChange={(e) => {
                      I(undefined);
                      A(undefined);
                      F(e.target.value);
                      M("");
                    }}
                  >
                    {sites.map((s) => (
                      <option
                        key={s.site_id ?? s.org_id}
                        value={s.site_id ?? s.org_id}
                      >
                        {s.organization}
                        {s.site && " / " + s.site}
                      </option>
                    ))}
                  </select>
                </label>
              )}
              <button
                className="outline"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    if (!(await load("", true)).length)
                      M("No pending invitations.");
                  })
                }
              >
                Check invitations ({pending.length})
              </button>
            </div>
            {dialog && (
              <div className="veil">
                <div
                  className="wcard login"
                  role="dialog"
                  aria-modal="true"
                  aria-label="Invitations"
                >
                  <h2>You’ve been invited</h2>
                  {notice}
                  {pending.map((i) => (
                    <div key={i.code}>
                      <strong>{i.agency}</strong>
                      <p>
                        {i.facility} · {i.job}
                      </p>
                      <button
                        disabled={busy}
                        onClick={() =>
                          run(async () => {
                            const org = await rpc("accept_staff_invite", {
                              code: i.code,
                            });
                            await load(org);
                            M("Invitation accepted.");
                          })
                        }
                      >
                        Accept invitation
                      </button>
                    </div>
                  ))}
                  <button
                    disabled={busy}
                    className="outline"
                    onClick={() => D(false)}
                  >
                    Later
                  </button>
                </div>
              </div>
            )}
            {!sites.some((s) => s.job === "owner") && (
              <details open={!current} className="wcard">
                <summary>Start your own free organization</summary>
                <form
                  onSubmit={submit(async ({ title }) => {
                    const org = await rpc("start_free_workspace", { title });
                    await load(org);
                  })}
                >
                  <label>
                    Organization name
                    <input name="title" required maxLength={90} />
                  </label>
                  <p>
                    You’ll own this empty workspace. Add facilities and storage
                    rooms when you’re ready.
                  </p>
                  <button disabled={busy}>Create free workspace</button>
                </form>
              </details>
            )}
            {current && (
              <>
                <h2>
                  {current.organization}
                  {current.site && " / " + current.site}
                </h2>
                <p>
                  {current.employee} · {current.job}
                </p>
                {current.job === "owner" && !current.site_id && (
                  <form
                    className="wcard"
                    onSubmit={submit(async ({ name }) => {
                      await rpc("workspace_admin", {
                        target: current.org_id,
                        operation: "site",
                        value: name,
                      });
                      await load(current.org_id);
                      M(
                        "Facility created. Choose New room to add your first storage room.",
                      );
                    })}
                  >
                    <h2>Add your first facility</h2>
                    <label>
                      Facility name
                      <input required name="name" maxLength={90} />
                    </label>
                    <button disabled={busy}>Add facility</button>
                  </form>
                )}
                {current.job === "owner" && current.site_id && team && (
                  <details className="wcard" key={scope}>
                    <summary>Manage facilities and employees</summary>
                    <div className="wgrid">
                      <form
                        onSubmit={submit(async ({ name }) => {
                          await admin("site", name);
                          M("Facility added. Select it above to invite staff.");
                        })}
                      >
                        <label>
                          New facility
                          <input name="name" maxLength={90} required />
                        </label>
                        <button disabled={busy}>Add facility</button>
                      </form>
                      <form
                        onSubmit={submit(async (v) => {
                          await rpc("invite_staff", {
                            target: current.org_id,
                            site: scope,
                            ...v,
                          });
                          await load();
                          M(
                            "Profile saved. Ask the employee to sign in with that email within 72 hours. No email was sent.",
                          );
                        })}
                      >
                        <strong>Invite to {current.site}</strong>
                        <label>
                          Employee name
                          <input name="employee" required maxLength={100} />
                        </label>
                        <label>
                          Work email
                          <input type="email" name="address" required />
                        </label>
                        <label>
                          Inventory role
                          <select name="job">
                            <option value="staff">
                              Staff · receive and pull
                            </option>
                            <option value="manager">
                              Manager · review and restock
                            </option>
                          </select>
                        </label>
                        <button disabled={busy}>Save in-app invitation</button>
                      </form>
                    </div>
                    <h3>Organization directory</h3>
                    {[...team.pending, ...team.staff].map((p) => {
                      const waiting = "token" in p,
                        id = waiting ? p.token : p.person;
                      return (
                        <div className="wbar" key={id}>
                          <span>
                            {p.profile_name} · {p.access_level} ·{" "}
                            {sites.find((s) => s.site_id === p.facility)?.site}{" "}
                            {waiting
                              ? "· Pending · " +
                                p.email +
                                " · expires " +
                                new Date(p.expires).toLocaleString()
                              : "· Active"}
                          </span>
                          {"token" in p && (
                            <button
                              className="outline"
                              onClick={() =>
                                run(async () => {
                                  await navigator.clipboard.writeText(
                                    location.origin +
                                      "/app?signup=1#invite=" +
                                      p.token,
                                  );
                                  M(
                                    "Private invitation link copied. Share it directly with " +
                                      p.profile_name +
                                      ".",
                                  );
                                })
                              }
                            >
                              Copy invite link
                            </button>
                          )}
                          <button
                            disabled={busy}
                            className="outline"
                            onClick={() => {
                              if (
                                confirm(
                                  "Remove access for " + p.profile_name + "?",
                                )
                              )
                                void run(() =>
                                  admin(waiting ? "revoke" : "remove", id),
                                );
                            }}
                          >
                            {waiting ? "Revoke" : "Remove access"}
                          </button>
                        </div>
                      );
                    })}
                  </details>
                )}
              </>
            )}
          </>
        )}
      </div>
      {current?.site_id && inventory?.scope === scope && db && (
        <Desk
          key={scope}
          data={inventory!}
          db={db}
          read={read}
          themeBtn={null}
        />
      )}
    </main>
  );
}
