# SecondShift visitor-brief delivery

The existing enquiry form accepts a visitor’s work email and brief. When the connector is ready, the website saves the enquiry and queued delivery together in private Firebase Realtime Database before returning the usual lead reference. A background job copies the enquiry into a restricted Google Sheet under the same reference. The sheet starts each row at **New** and leaves the follow-up date and notes for the team.

## Staging setup

1. In the owner’s Google account, create a restricted staging spreadsheet with a blank tab named `Leads`. In its Apps Script editor, add [Code.gs](Code.gs) and enable the [Advanced Sheets service](https://developers.google.com/apps-script/advanced/sheets). In Script Properties, set `LEADS_SPREADSHEET_ID` from the sheet and set `LEADS_SHARED_SECRET` to a randomly generated, 64-character lowercase hexadecimal secret.
2. Deploy the script as a [web app](https://developers.google.com/apps-script/guides/web) that runs as the owner. The supplied receiver requires the **Anyone** transport setting and checks the shared secret before accepting writes. Keep the spreadsheet sharing **Restricted**.
3. Use the current authenticated Firebase Realtime Database or a dedicated private database. Add `"secondshiftLeadDelivery": { ".indexOn": ["nextAttemptAt"] }` under its rules without changing existing read or write permissions. In a dedicated database, keep unauthenticated reads and writes denied.
4. Set the following in the staging web service’s private environment. Create separate credentials and a separate sheet for production after staging succeeds.

| Variable | Value |
| --- | --- |
| `LEADS_APPS_SCRIPT_URL` | Apps Script deployment’s HTTPS `/exec` URL |
| `LEADS_SHARED_SECRET` | Same secret as the staging Apps Script property |
| `LEADS_FIREBASE_DB_URL` | Dedicated Firebase URL, or use the existing `FIREBASE_DB_URL` and leave this pair blank |
| `LEADS_FIREBASE_DB_SECRET` | Dedicated server-side database secret, or use the existing authenticated `FIREBASE_DB_SECRET` |

Store secrets in Apps Script properties and the host’s environment settings.

## Hosting without Firebase

Set `LEADS_DELIVERY_MODE=direct` alongside the two Sheets settings to make Google Sheets the durable record. The website issues a reference only after Sheets confirms the write. Visitor retries from the same open form reuse the reference when the brief is unchanged. If Sheets is unavailable, the form keeps the entered text and offers a retry. The website dashboard keeps a local copy of new enquiries when available. Use the private Sheet to follow up and retain enquiries across host restarts.

## Verify and operate

- Run `node --test integrations/lead-sheets/connector.test.mjs integrations/lead-sheets/delivery.test.cjs`. These use simulated services.
- Submit one fictional enquiry through the staging website. Check that the reference displayed on the site matches exactly one row with the original brief and work email. The supplied `smoke.mjs` can separately test the staging receiver’s duplicate acknowledgement.
- Open **Google Sheets delivery** in the authenticated website dashboard to see delivery counts and retry failures after fixing their cause. Pending deliveries resume on startup or on a later check while the web service is awake.
- The queue uses the durable Firebase record on restart. The site’s older local enquiry workflow remains available when Sheets is disabled. A partial configuration appears in the dashboard and the form asks visitors to retry instead of confirming an unverified save.
- The team can use **New**, **Contacted**, **Replied**, **Closed**, or **Do not contact** in the sheet’s follow-up status, with a date and notes beside it. Keep the reference and the submission columns intact. This connection handles new briefs. Previous enquiries stay in their current location.
