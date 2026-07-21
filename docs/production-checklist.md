# Production Environment Checklist

- Replace all example secrets.
- Set `NODE_ENV=production`.
- Restrict `CORS_ORIGIN` to trusted HTTPS origins.
- Use HTTPS and secure cookie termination.
- Place MongoDB and Redis on private networks.
- Configure database backups and restore drills.
- Configure production email, SMS and WhatsApp providers before enabling external messaging.
- Configure centralized logging, monitoring and error reporting.
- Review RBAC permissions for seeded roles.
- Run the complete verification bundle from `docs/testing-guide.md`.
- Confirm Docker health checks and graceful shutdown in the target runtime.
- Confirm upload storage permissions and malware scanner provider.
- Confirm rate limits and auth lockout settings.
- Confirm invoice numbering before issuing real invoices.
