# Installation

## Requirements

- Node.js >= 20
- pnpm >= 9
- MySQL 8.4+
- Redis 7+

## Quick Start

```bash
# Clone the repository
git clone https://github.com/wjpyinuo/DotCMS.git
cd DotCMS

# One-click setup (generates keys, .env, TLS certs)
sh setup.sh

# Or manual setup
cp .env.example .env
# Edit .env and fill in your keys...

# Install dependencies
pnpm install

# Initialize database
pnpm db:push

# Start development
pnpm dev
```

## Docker Deployment

```bash
sh setup.sh
docker compose up -d
```

After startup:

| Service | URL |
|---------|-----|
| API Backend | `http://localhost:3000` |
| Nuxt Frontend | `http://localhost:3001` |
| Vue Admin | `http://localhost:5173` |
