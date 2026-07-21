# Backup And Restore

## MongoDB Backup

```bash
mongodump --uri="$MONGODB_URI" --archive=backup.archive --gzip
```

## MongoDB Restore

```bash
mongorestore --uri="$MONGODB_URI" --archive=backup.archive --gzip --drop
```

## Redis Backup

Redis is used for job queues. Keep AOF enabled in production and back up `appendonly.aof` with the
same retention policy as MongoDB operational backups.

## Private Files

KYC and agreement files use private storage. Back up object storage buckets or `.private-storage`
for development environments. Never expose raw object keys or filesystem paths in backup reports.

## Restore Drill

Run a quarterly restore drill into a non-production environment and verify:

- `/ready`
- login
- tenant dashboard
- document download token generation
- invoice and payment reports
- notification worker startup
