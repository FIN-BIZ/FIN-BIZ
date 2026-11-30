# FINBIZ private capital document storage

The capital portal uses Supabase Auth and a **private** Storage bucket. It accepts legal, financial, operational, and collateral documents. It does not use Google Drive or the existing lead-form Apps Script endpoint.

## Configure a Supabase project

1. Create a Supabase project and enable **Phone** in **Authentication → Sign In / Providers**.
2. Configure an SMS provider in **Authentication → Providers → Phone** (or the current Phone/SMS settings in your Supabase dashboard). Enter the provider credentials only in the Supabase dashboard. The built-in test SMS service is restricted; use a production provider that supports delivery to your customers' countries. SMS provider usage may incur charges.
3. Configure the SMS message template to include Supabase's OTP placeholder, usually `{{ .Code }}`, and review provider delivery logs and country/recipient restrictions.
4. Open **Authentication → Logs** and verify an OTP SMS can be sent to a real test phone before launch. If sending fails, inspect the Supabase auth log and SMS provider delivery log; a browser code change cannot enable server-side SMS delivery.
5. In **Authentication → URL Configuration**, set the site URL to `https://fin-biz.github.io/FIN-BIZ/`. Phone OTP does not use an email redirect URL.
6. Open the SQL Editor and run [`capital-portal.sql`](./capital-portal.sql).
7. In **Project Settings → API**, copy the Project URL and the public `anon`/publishable key into `url` and `anonKey` in [`../assets/finbiz-supabase-config.js`](../assets/finbiz-supabase-config.js).
8. Deploy the site and test with a non-sensitive sample document and two different phone numbers. Confirm each account cannot access the other account's records or files.

The browser configuration must contain only the project URL and public anon/publishable key. **Never put an SMS provider credential, `service_role` key, database password, or other secret in this repository.** The SQL creates a private bucket with a server-enforced 20 MB per-file limit, allowed document/image types, row-level security for application records, category-specific storage paths, and owner-folder policies for files. Company files remain private and the portal does not create public or signed download links. The browser UI limits each request to 30 files and 200 MB total; that aggregate limit is client-side, not server-enforced.

Before accepting identity documents and bank statements, configure an appropriate privacy notice, staff access controls, and a document-retention/deletion process for the business. Until Supabase is configured, the page intentionally disables submissions and directs businesses to contact FINBIZ. After sign-in, a business can view its own applications, status, and submitted document names, and append more categorized documents to an existing application. Application statuses must be updated by an authorized operator in Supabase; review-round reports, document analysis, partner matching, deletion requests, and an internal staff dashboard are not included. Applications and categorized documents are separate records in Supabase; the Supabase project owner can review them in the project dashboard. No automatic loan decisioning is included.
