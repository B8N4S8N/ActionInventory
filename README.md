# Action OS Inventory · Workspace preview

Run Node 24, npm ci, npm run dev. Build with npm run build. Use the two public values in .env.example from a separate Supabase test project. No service key or Resend integration is needed by the app.

## Rollout

1. In a fresh Supabase test project run supabase/migrations/001_inventory.sql then 002_workspaces.sql exactly once. The files in supabase/drafts are superseded prototypes. Never apply those. Migration 002 replaces the legacy signup trigger, API and photo policies. Deploy the matching client and migration together. Do not point a preview at a shared production database.
2. Keep Supabase email confirmations enabled. Configure the site URL and allow the exact /app callback for the test origin. Use verified project team addresses for the built-in sender. Configure SMTP for other recipients. The private invitation link cannot verify mailbox ownership.
3. Start at /app?signup=1. Verify the account, create an empty organization, add the first facility and use New room for storage rooms. Select Manage facilities and employees. Each owner can create one free workspace. Add a facility, switch to it, create an employee profile and copy the private invitation link. Share privately. Invitations expire after 72 hours. Creating a replacement for the same address revokes the older pending invite in that organization.
4. Open the link in a separate browser profile. Enter the matching email. Accept and continue, then choose account creation or existing sign-in. Consent lasts 30 minutes on that browser and is rechecked against the verified inbox. If verification opens elsewhere, accept the invitation from that account’s inbox. Without a link, invitations appear only after authentication. Later leaves the invitation pending.
5. Confirm the employee can switch back to their own organization. Verify stock and photos remain separate. Staff can receive and pull. Managers also review. Owners manage setup and employees. Remove access and verify the next read fails. Already downloaded material cannot be withdrawn.
6. Before production, back up first and explicitly assign legacy members to verified organizations. No legacy access is inherited. Migration stops on existing inventory or photos until a separate mapping migration is prepared. Each non-owner currently has one facility per organization. A second assignment needs a membership schema extension.

## Checks

Install @electric-sql/pglite@0.6.4 locally with npm install --no-save --package-lock=false @electric-sql/pglite@0.6.4 and run node supabase/tests/workspaces.mjs. The test runs both migrations in memory with simulated Supabase identities and storage metadata. Verify real auth callbacks, file uploads, and deployment separately before rollout.
