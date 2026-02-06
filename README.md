# GAIA Command Center

Dashboard for monitoring and managing GAIA (General Artificial Intelligence Agent).

## Features

- **Authentication**: Firebase Auth (Google sign-in, restricted to allowed emails)
- **System Health**: Real-time status, CPU, memory, disk usage
- **Token Usage**: Track LLM token consumption and costs
- **Cron Schedules**: View all scheduled jobs and next run times
- **Memory Browser**: View and edit MEMORY.md, TOOLS.md, and daily memory files
- **Task Board**: Kanban-style task management
- **Activity Feed**: Recent actions and events

## Architecture

- **Frontend**: React + Vite + Tailwind CSS, deployed to Cloud Run
- **Backend**: Python Flask, deployed to Cloud Run
- **Data Storage**: 
  - Firestore for real-time state (tasks, activity, cron state)
  - GCS for memory files (synced from VM workspace)
- **Auth**: Firebase Authentication (Google provider)

## Setup

### Prerequisites

1. GCP project with Firestore, Cloud Run, and Cloud Storage enabled
2. Firebase project for authentication

### Frontend

```bash
cd frontend
npm install
cp .env.example .env
# Edit .env with your Firebase config
npm run dev
```

### Backend

```bash
cd backend
pip install -r requirements.txt
python app.py
```

### VM Setup

To sync cron state to Firestore:

```bash
# Run every 5 minutes via cron
*/5 * * * * cd /home/sestarkman/gaia-monitor && python3 scripts/sync-crons-to-firestore.py
```

The workspace is already backed up to GCS via the existing backup script.

## Deployment

Cloud Build is configured to auto-deploy on push to main:

- Frontend: `frontend/cloudbuild.yaml`
- Backend: `backend/cloudbuild.yaml`

## Environment Variables

### Frontend (.env)
- `VITE_FIREBASE_API_KEY`: Firebase API key
- `VITE_FIREBASE_MESSAGING_SENDER_ID`: Firebase messaging sender ID
- `VITE_FIREBASE_APP_ID`: Firebase app ID
- `VITE_API_URL`: Backend Cloud Run URL

### Backend
Uses default GCP credentials for Firestore and GCS access.
