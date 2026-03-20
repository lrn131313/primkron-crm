# WhatsApp + Gmail/Outlook Integration — Brainstorm Notes

> Research completed via Perplexity Deep Research. Needs user input on key decisions before spec.

## WhatsApp Cloud API — Key Findings

### Architecture for Multi-Tenant SaaS
- **Single WABA** (WhatsApp Business Account) owned by Primkron
- **One phone number per dealership** under the same WABA (up to 20 numbers per account)
- Route API calls by `phone_id` — each dealership gets its own phone number
- Meta verifies the business (Primkron), then additional numbers can be added

### Pricing
- **Conversation-based** (24-hour windows):
  - **Service conversations** (user-initiated): cheaper (~0.5-5¢)
  - **Business conversations** (business-initiated, requires template): more expensive (~0.5-15¢)
- Templates are free to create, but trigger business conversations when used
- Track usage per `phone_id` → bill per dealership

### Message Templates
- Must be pre-approved by Meta (hours to days review)
- Can have variables: `{{1}}`, `{{2}}` etc.
- Categories: utility, marketing, authentication
- Common CRM templates: appointment reminder, test drive confirmation, delivery notification, offer

### Webhooks
- Configure in Meta Developers portal
- Subscribe to `messages` field
- Parse payloads by `phone_id` to route to correct dealership
- Handle retries with 202 responses

### Rate Limits
- 80 messages/second per phone number (default)
- Tiered daily limits: start at 1k/day, scales with quality rating
- Need application-level queue per tenant

### Integration Pattern (same as email)
- New tab on `/messages`: [Chat] [Email] [WhatsApp]
- Edge Function `whatsapp-gateway` (send + webhook)
- DB tables: `whatsapp_conversations`, `whatsapp_messages`
- Contact matching by phone number → CRM customer

### Questions for User
1. **Phone number**: Does Primkron buy numbers, or each dealership brings their own?
2. **Meta Business verification**: Is Primkron already verified on Meta Business Manager?
3. **Templates**: Do we pre-create standard templates, or let each dealership create custom?
4. **Pricing pass-through**: Does Primkron absorb WhatsApp costs or pass to dealerships?

---

## Gmail/Outlook Integration — Key Findings

### Gmail OAuth
- **Scopes needed**: `gmail.readonly`, `gmail.send` (minimal)
- **OAuth consent screen verification**: days to weeks at Google
- Workspace domains streamline admin approvals
- Real-time sync via Gmail Push Notifications (Pub/Sub)

### Outlook (Microsoft Graph API)
- **Scopes needed**: `Mail.ReadWrite`, `Mail.Send` (delegated)
- Azure AD app registration required
- Real-time sync via Graph Subscriptions (webhooks)
- Better than IMAP: RESTful, full features (read receipts, folders, tracking)

### IMAP vs API
| | IMAP | Graph/Gmail API |
|---|---|---|
| Real-time | Poll (slow) | Push notifications |
| Features | Basic read/send | Full (tracking, folders, labels) |
| Auth | App passwords (deprecated) | OAuth2 |
| Verdict | Legacy | **Preferred** |

### How Other CRMs Do It (HubSpot, Freshdesk)
- Detect provider via email domain → redirect to correct OAuth flow
- Two-way sync: inbox + sent
- Track opens/clicks
- Show in customer timeline
- Centralized UI in CRM

### Architecture for Our CRM
- **Provider column** on `email_accounts` already supports `'resend' | 'gmail' | 'outlook'`
- Same inbox UI, different backend per provider
- Edge Function per provider: `gmail-sync`, `outlook-sync`
- Or unified Edge Function with provider routing
- Sync interval: push notifications (preferred) + periodic full sync (fallback)

### Questions for User
1. **Priority**: Gmail first or Outlook first? (Gmail = more users globally)
2. **Google Cloud app**: Does Primkron have a Google Cloud project set up?
3. **Azure AD app**: Does Primkron have an Azure/Microsoft account?
4. **Two-way sync**: Full sync (send+receive from CRM) or read-only (just show inbox)?

---

## Implementation Priority Recommendation

1. **WhatsApp** (higher value for dealerships — direct customer communication)
2. **Gmail** (most widely used email provider)
3. **Outlook** (enterprise customers)

Each is a separate spec → plan → implementation cycle (~1 session each).
