# Action OS Inventory

Next.js installable inventory app for Tanner Project. Run npm ci and npm run dev with Node 24. npm run build generates icons and compiles production assets.

## Launch

1. Apply supabase/migrations/001_inventory.sql once in a fresh Supabase project. Add the initial approved administrator privately in inventory.members (email, level, name), using lowercase email and level 'admin'. Keep email signup enabled for approved first logins. The database trigger rejects unapproved accounts.
2. Set the production Site URL and allow the production root and /app redirects in Supabase Auth. Configure SMTP for staff delivery. Set both public variables listed in .env.example in Vercel and redeploy. Never expose service credentials.
3. Request a link and open it in the same browser. Test an unapproved address, staff and manager permissions, a receipt, pull, physical count and restock review before rollout. Tell approved staff to request their own link.
4. Install through the browser menu or Share → Add to Home Screen. Inventory requires connectivity. Photograph supplies only, excluding people and paperwork.

The public walkthrough is illustrative. The private workspace uses real records. Scope is one facility, manual photo review and in-app reporting. Purchasing, grant integration and automatic image recognition are pending.
