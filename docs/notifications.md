# Notifications and Background Jobs

Phase 10 adds Redis-backed background processing for reminders and notifications.

## Runtime Services

- MongoDB stores templates, preferences, deliveries, attempts and reminder schedules.
- Redis is used by BullMQ for reliable queued delivery work.
- The API creates delivery records and can enqueue jobs.
- `src/workers/notifications.worker.ts` processes queued deliveries separately from the API.

Development providers use a logging provider only. It records an accepted provider response with
`mode: logged_only`; it does not claim that email, SMS or WhatsApp messages were actually sent.

## Channels

- `IN_APP`
- `EMAIL`
- `WHATSAPP`
- `SMS`

## Duplicate Prevention

Every notification delivery has a required `idempotencyKey` with a unique index. Worker retries update
the same delivery record and append attempt rows; they do not create a second reminder. Reminder scans
include the operator, event, source record and local date in the idempotency key.

## Templates and Preferences

Templates are operator-scoped by event, channel and locale. Template variables use `{{variable}}`
syntax. Rendering escapes unsafe characters and replaces missing variables with an empty string.

Tenant notification preferences are operator and tenant-company scoped by event and channel. Disabled
preferences create a `SKIPPED` delivery audit trail instead of silently dropping the event.

## Delivery States

- `PENDING`
- `QUEUED`
- `DELIVERED`
- `FAILED`
- `DEAD_LETTER`
- `SKIPPED`

Failures store sanitized reasons only. Email addresses and phone-like values are masked before being
stored.
