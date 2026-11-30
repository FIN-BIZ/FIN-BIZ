# FINBIZ private capital document storage

The capital portal uses Supabase Auth and a **private** Storage bucket. It accepts legal, financial, operational, and collateral documents. It does not use Google Drive or the existing lead-form Apps Script endpoint.

## Configure Google sign-in

The portal's browser flow uses Google OAuth. Google sign-in does not send an SMS or an email OTP; Google and Supabase account terms and limits still apply.

1. In Google Cloud Console, create/select a project and configure the OAuth consent screen. Create an OAuth client ID for a **Web application**.
2. In Supabase, open **Authentication → Sign In / Providers → Google**, enable Google, and copy the provider callback URL shown on that page.
3. Add that exact Supabase callback URL to the Google OAuth client's **Authorized redirect URIs**. Copy the Google client ID and client secret into the Supabase Google provider settings only. Never put the client secret in this repository or browser code.
4. In Supabase **Authentication → URL Configuration**, set the Site URL to `https://fin-biz.github.io/FIN-BIZ/` and add `https://fin-biz.github.io/FIN-BIZ/ket-noi-von.html` to the allowed redirect URLs.
5. Open **Authentication → Logs** and test Google sign-in with a non-sensitive account.
6. Open the SQL Editor and run [`capital-portal.sql`](./capital-portal.sql). The script is repeatable and adds the draft status, owner-only draft editing policy, and secure submit function required by the workspace.
7. In **Project Settings → API**, copy the Project URL and the public `anon`/publishable key into `url` and `anonKey` in [`../assets/finbiz-supabase-config.js`](../assets/finbiz-supabase-config.js).
8. Test with two different Google accounts and non-sensitive sample files. Confirm each account cannot access the other account's records or files.

Google OAuth setup requires access to the Google Cloud and Supabase dashboards. The app code cannot enable the provider or provision its client credentials. If users have already submitted files using phone OTP, Google OAuth creates a different Supabase identity unless accounts are explicitly linked; old records are not automatically transferred.

### Troubleshooting: “Unsupported provider: provider is not enabled”

This response means Google sign-in is disabled in the Supabase project currently used by the website. Open that project's **Authentication → Sign In / Providers → Google**, enable the provider, enter the Google OAuth client ID and secret, then save. Confirm the Google OAuth client's authorized redirect URI is the callback URL shown by Supabase. Also allow the FINBIZ page URL in Supabase **Authentication → URL Configuration**. Enabling the provider and adding credentials must be done in the dashboards; changing website code cannot change those project settings.

The browser configuration must contain only the project URL and public anon/publishable key. **Never put a Google OAuth client secret, `service_role` key, database password, or other secret in this repository.** The SQL creates a private bucket with a server-enforced 20 MB per-file limit, allowed document/image types, row-level security for application records, category-specific storage paths, and owner-folder policies for files. Owners may remove only their own uploaded objects that do not have a document record, allowing cleanup after a failed upload flow. Company files remain private and the portal does not create public or signed download links. The browser UI limits each request to 30 files and 200 MB total; that aggregate limit is client-side, not server-enforced.

Before accepting identity documents and bank statements, configure an appropriate privacy notice, staff access controls, and a document-retention/deletion process for the business. Until Supabase and Google OAuth are configured, the page disables submissions and directs businesses to contact FINBIZ. After sign-in, a business can view its own applications, status, saved draft, and submitted document names; it can resume drafts, save progress to Supabase, upload private categorized documents, and append documents to submitted applications. Draft fields are automatically saved to the owner's Supabase record; selected files are uploaded when the user presses **Lưu bản nháp**. Application statuses must be updated by an authorized operator in Supabase; review-round reports, document analysis, partner matching, deletion requests, and an internal staff dashboard are not included. Applications and categorized documents are separate records in Supabase; the Supabase project owner can review them in the project dashboard. No automatic loan decisioning is included.
