# Deployment Guide

## Production Compose

```bash
cp .env.example .env
docker compose -f docker-compose.prod.yml build
docker compose -f docker-compose.prod.yml up -d
```

Services:

- `api`: Express API
- `worker`: notification worker
- `web`: Vite static build served by Nginx
- `mongo`: MongoDB
- `redis`: BullMQ Redis

Health checks:

```bash
curl http://localhost:4000/health
curl http://localhost:4000/ready
```

Do not launch production with `.env.example` secrets. Rotate `ACCESS_TOKEN_SECRET`, configure
trusted `CORS_ORIGIN`, and place MongoDB/Redis on private networks.
