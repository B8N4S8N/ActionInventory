// Run with node supabase/drafts/test.mjs after installing @electric-sql/pglite locally.
import { PGlite } from '@electric-sql/pglite'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const db = new PGlite()
await db.exec(`create role authenticated; create role anon; create schema auth;
create table auth.users(id uuid primary key default gen_random_uuid(), email text,email_confirmed_at timestamptz);
insert into auth.users(email,email_confirmed_at) values ('admin@example.org',now()),('employee@example.org',now());
create function auth.uid() returns uuid language sql as $$
 select id from auth.users where email=current_setting('test.account') $$;`)
await db.exec(readFileSync(new URL('./workspaces.sql',import.meta.url),'utf8'))
const first = async sql => (await db.query(sql)).rows[0].v
const login = name => db.exec("set role authenticated; set test.account='"+name+"@example.org'")
await login('admin')
const org = await first("select start_free_workspace('Agency') v")
await db.exec('reset role')
const site = await first("insert into action_private.facilities(org,name) values('"+org+"','Lodge') returning id v")
await login('admin')
const invite = "select invite_staff('"+org+"','"+site+"','Employee@example.org','Sam','staff') v"
const token = await first(invite)
const accept = "select accept_staff_invite('"+token+"') v"
await assert.rejects(first(accept),/unavailable/)
await login('employee')
await assert.rejects(first(invite),/Owner required/)
await assert.rejects(first('select token v from action_private.invites'),/permission denied/)
await first("select start_free_workspace('Personal') v")
const view = async () => (await db.query('select organization,job,site,employee from my_workspaces() order by organization')).rows
assert.equal((await view()).length,1)
assert.equal(await first(accept),org)
await assert.rejects(first(accept),/unavailable/)
assert.deepEqual(await view(),[
 {organization:'Agency',job:'staff',site:'Lodge',employee:'Sam'},
 {organization:'Personal',job:'owner',site:null,employee:'employee@example.org'}
])
await login('admin')
assert.equal((await view()).length,1)
await db.close()
console.log('Membership checks passed')
