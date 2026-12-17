# BSC Textiles Mall — setup guide

This is a runnable MVP codebase, not a production-certified complete ERP. It includes authentication wiring, role-scoped database foundations, employee master, basic attendance, stock and sales entry screens. Daily checklist workflows, polished exports, employee Excel/XLSX import, full edit/delete flows, and production hardening still require implementation and testing.

## A. Open in VS Code
1. Extract this ZIP.
2. In VS Code choose File → Open Folder → select `BSC_Textiles_Mall_Full_Code`.
3. Open Terminal → New Terminal.
4. Run `npm install`.

## B. Create Supabase project
Create a Supabase project in South Asia (Mumbai) if available. In SQL Editor run the full contents of `supabase/schema.sql`.

## C. Configure app
1. In project root copy `.env.example` to a new file named `.env`.
2. In Supabase Project Settings → API, copy Project URL and publishable/anon key into `.env`:
   VITE_SUPABASE_URL=...
   VITE_SUPABASE_ANON_KEY=...
3. Never put a service_role/secret key in `.env` for this browser app.
4. Stop and restart the dev server after changing `.env`.

## D. Create first administrator
1. Supabase Dashboard → Authentication → Users → Add user. Create the admin email/password.
2. Copy that user's UUID.
3. In SQL Editor run (replace the values):
   insert into public.profiles(id,full_name,role) values ('AUTH_USER_UUID','BSC Master Admin','master_admin');
4. Create user login accounts and profiles for managers/supervisors only after floors/sections are assigned. Use Supabase Auth to create users, then insert profile rows with correct floor_id / section_id.

## E. Run
In VS Code terminal:
   npm run dev
Open the localhost URL Vite prints.

## F. Import employees
The Employees screen accepts CSV only at this stage. Export the employee sheet as CSV UTF-8 with headers including `Emp ID`, `Emp Name`, `Phone No`, `Designation`, `Department`. Import as master admin. Assign floor and section after import. STORE should remain separate; blank-floor employees stay unassigned; brand sections remain distinct. Do not upload employee personal data until you have approval and a backup.

## G. Before live staff use
- Have a qualified developer review and test all RLS policies and role boundaries with separate test accounts.
- Confirm all store and brand section mappings.
- Add audit triggers, backups, monitoring, error handling, rate limits, password reset, user lifecycle management, CSV validation, exports, and a production deployment.
- Do not use the Vite development server for public/live access.
