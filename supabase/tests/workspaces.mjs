// Run with node supabase/tests/test.mjs after installing @electric-sql/pglite locally.
import { PGlite } from "@electric-sql/pglite";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
const db = new PGlite();
await db.exec(`create role authenticated; create role anon; create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid(), email text,email_confirmed_at timestamptz);
insert into auth.users(email,email_confirmed_at) values ('admin@example.org',now()),('employee@example.org',now());
create function auth.uid() returns uuid language sql as $$
 select id from auth.users where email=current_setting('test.account') $$;`);
await db.exec(`create schema storage;
create table storage.objects(bucket_id text,name text,owner_id text);
alter table storage.objects enable row level security;
grant usage on schema storage,auth to authenticated;
grant select,insert on storage.objects to authenticated;
alter function auth.uid() security definer;
create table storage.buckets(id text,name text,public boolean,file_size_limit int,allowed_mime_types text[]);`);
for (const file of [
  "001_inventory",
  "002_workspaces",
  "003_permissions",
  "004_facility_setup",
])
  await db.exec(
    readFileSync(
      new URL("../migrations/" + file + ".sql", import.meta.url),
      "utf8",
    ),
  );
const first = async (sql) => (await db.query(sql)).rows[0].v;
const login = (name) =>
  db.exec(
    "set role authenticated; set test.account='" + name + "@example.org'",
  );
await login("admin");
const org = await first("select start_free_workspace('MWVCAA') v");
assert.deepEqual(
  (await db.query("select organization,job,site_id from my_workspaces()")).rows,
  [{ organization: "MWVCAA", job: "owner", site_id: null }],
);
await first("select workspace_admin('" + org + "','site','Tanner') v");
await db.exec("reset role");
const site = await first(
  "insert into action_private.facilities(org,name) values('" +
    org +
    "','Lodge') returning id v",
);
await login("admin");
const invite =
  "select invite_staff('" +
  org +
  "','" +
  site +
  "','Employee@example.org','Sam','staff') v";
const token = await first(invite);
await db.exec("set role anon");
const preview = (email, code) =>
  db.query("select * from begin_workspace_login($1,$2)", [email, code]);
assert.deepEqual((await preview("Employee@example.org", token)).rows, [
  { agency: "MWVCAA", facility: "Lodge", job: "staff" },
]);
assert.equal((await preview("admin@example.org", token)).rows.length, 0);
assert.equal((await preview("employee@example.org", null)).rows.length, 0);
await assert.rejects(
  first("select accept_staff_invite('" + token + "') v"),
  /permission denied/,
);
await assert.rejects(
  first("select count(*) v from pending_workspaces()"),
  /permission denied/,
);
await login("admin");
assert.equal(
  (await db.query("select * from pending_workspaces()")).rows.length,
  0,
);
const accept = "select accept_staff_invite('" + token + "') v";
await assert.rejects(first(accept), /unavailable/);
await login("employee");
await assert.rejects(first(invite), /Owner required/);
await assert.rejects(
  first("select token v from action_private.invites"),
  /permission denied/,
);
await first("select start_free_workspace('Personal') v");
const view = async () =>
  (
    await db.query(
      "select organization,job,site,employee from my_workspaces() order by organization",
    )
  ).rows;
assert.equal((await view()).length, 1);
assert.equal(await first("select code v from pending_workspaces()"), token);
assert.equal(await first(accept), org);
assert.equal((await preview("employee@example.org", token)).rows.length, 0);
await assert.rejects(first(accept), /unavailable/);
assert.deepEqual(await view(), [
  { organization: "MWVCAA", job: "staff", site: "Lodge", employee: "Sam" },
  {
    organization: "Personal",
    job: "owner",
    site: null,
    employee: "employee@example.org",
  },
]);
await login("admin");
assert.equal((await view()).length, 2);
const other = await first(
  "select site_id v from my_workspaces() where site='Tanner'",
);
const inv = (id, op = "read", p = {}) =>
  first(
    "select inventory('" + id + "','" + op + "','" + JSON.stringify(p) + "') v",
  );
assert.deepEqual((await inv(other)).rooms, []);
await inv(other, "room", { name: "Laundry" });
assert.equal((await inv(other)).rooms[0].name, "Laundry");
await inv(other, "room", { name: "Private" });
await inv(site, "room", { name: "Pantry" });
const room = (await inv(site)).rooms[0].id;
const uid = await first("select auth.uid() v");
const photo = site + "/" + uid + "/soap";
await db.exec(
  "insert into storage.objects values ('supplies','" +
    photo +
    "','" +
    uid +
    "'),('supplies','" +
    other +
    "/" +
    uid +
    "/private','" +
    uid +
    "')",
);
await inv(site, "item", {
  name: "Soap",
  photo,
  room,
  unit: "bar",
  minimum: 1,
  target: 10,
});
const item = (await inv(site)).items[0].id;
await login("employee");
assert.equal((await inv(site)).rooms.length, 1);
assert.equal(await first("select count(*)::int v from storage.objects"), 1);
await assert.rejects(inv(other), /denied/);
await assert.rejects(inv(other, "room", { name: "Bad" }), /denied/);
await assert.rejects(inv(site, "room", { name: "Bad" }), /unavailable/);
await assert.rejects(inv(site, "post", { room: other }), /Invalid room/);
await inv(site, "post", {
  room,
  id: crypto.randomUUID(),
  kind: "Receive",
  lines: [{ item, qty: 4 }],
});
assert.equal((await inv(site)).stock[0].qty, 4);
const person = await first("select auth.uid() v");
await login("admin");
assert.equal((await inv(other)).stock.length, 0);
const config = {
  title: "Test role",
  sites: {
    [site]: ["inventory.view", "inventory.pull"],
    [other]: ["inventory.view"],
  },
};
const profile = async (
  op,
  subject = null,
  settings = config,
  version = null,
  address = null,
) =>
  (
    await db.query("select profile_settings($1,$2,$3,$4,$5,$6,$7) as result", [
      org,
      op,
      subject,
      "Example",
      JSON.stringify(settings),
      version,
      address,
    ])
  ).rows[0].result;
const template = await profile("create");
await profile("assign", person);
const updated = {
  ...config,
  sites: { [site]: ["inventory.view", "inventory.receive"] },
};
await profile("edit", template, updated, 1);
await assert.rejects(profile("edit", template, config, 1), /changed/);
await assert.rejects(profile("assign", uid), /Employee required/);
await assert.rejects(
  profile("assign", person, {
    ...config,
    sites: { [site]: ["inventory.view", "owner"] },
  }),
  /Invalid facility/,
);
await assert.rejects(
  profile("assign", person, {
    ...config,
    sites: { [crypto.randomUUID()]: ["inventory.view"] },
  }),
  /Invalid facility/,
);
const directory = await first(
  "select workspace_admin('" + org + "','list','') v",
);
assert.equal(directory.templates[0].revision, 2);
assert.equal(directory.staff[0].settings.title, "Test role");
const setup = async (id = null) =>
  (
    await db.query("select facility_setup($1,$2,$3,$4) f", [
      org,
      id,
      JSON.stringify({ name: "Third site", shifts: "Day, swing, overnight" }),
      ["Laundry", "Laundry", "Pantry"],
    ])
  ).rows[0].f;
const third = await setup();
await setup(third);
assert.equal((await inv(third)).rooms.length, 2);
await login("employee");
await assert.rejects(setup(third), /Owner required/);
await assert.rejects(profile("create"), /Owner required/);
assert.deepEqual((await inv(other)).permissions, ["inventory.view"]);
await assert.rejects(inv(third), /denied/);
const post = (kind) =>
  inv(site, "post", {
    kind,
    room,
    id: crypto.randomUUID(),
    lines: [{ item, qty: 1 }],
  });
await post("Pull");
await assert.rejects(post("Receive"), /Check transaction/);
await assert.rejects(
  inv(site, "review", { room, item, status: "Approved" }),
  /unavailable/,
);
assert.equal((await inv(site)).stock[0].qty, 3);
await login("admin");
await profile("delete", template, null, 2);
await profile("assign", person, { ...config, sites: {} });
await login("employee");
await assert.rejects(inv(site), /denied/);
await login("admin");
await first(
  "select workspace_admin('" + org + "','remove','" + person + "') v",
);
await login("employee");
await assert.rejects(inv(site), /denied/);
assert.equal(await first("select count(*)::int v from storage.objects"), 0);
await db.close();
console.log("Membership checks passed");
