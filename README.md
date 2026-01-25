# GAIA Monitor

Monitoring dashboard for [GAIA](https://github.com/SEStarkman/GAIA) - a personal AI assistant powered by [Clawdbot](https://github.com/clawdbot/clawdbot).

## Features

- **Token Usage Tracking** - Monitor API token consumption over time
- **System Health** - CPU, memory, disk usage of the host VM
- **Task Board** - Kanban-style board for tracking what GAIA is working on
- **Activity Feed** - Recent actions and events

## Architecture

```
┌─────────────────┐     ┌─────────────────┐     ┌─────────────────┐
│    Frontend     │────▶│     Backend     │────▶│    Database     │
│  React/Tailwind │     │  Flask/Cloud Run │     │ Firestore + BQ  │
└─────────────────┘     └─────────────────┘     └─────────────────┘
                               │
                               ▼
                        ┌─────────────────┐
                        │   GAIA (VM)     │
                        │  Stats + Logs   │
                        └─────────────────┘
```

## Stack

- **Frontend:** React + Tailwind CSS
- **Backend:** Flask (Python) on GCP Cloud Run
- **Database:** Firestore (real-time state) + BigQuery (analytics)
- **Infrastructure:** Terraform

## Quick Start

### Backend

```bash
cd backend
pip install -r requirements.txt
python app.py
```

### Frontend

```bash
cd frontend
npm install
npm run dev
```

## Deployment

```bash
cd terraform
terraform init
terraform apply
```

## License

MIT
