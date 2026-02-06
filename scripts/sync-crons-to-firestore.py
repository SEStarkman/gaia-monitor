#!/usr/bin/env python3
"""
Sync OpenClaw cron state to Firestore for the dashboard.
Run this periodically (e.g., every 5 minutes) on the VM.
"""

import json
import requests
from datetime import datetime
from google.cloud import firestore

OPENCLAW_API = 'http://localhost:18789'
OPENCLAW_TOKEN = '16d99e0dd69a87f4512144c34ec9c4973c048588c2a07d7f'  # From openclaw.json

def get_cron_jobs():
    """Fetch cron jobs from OpenClaw gateway."""
    headers = {'Authorization': f'Bearer {OPENCLAW_TOKEN}'}
    try:
        resp = requests.get(f'{OPENCLAW_API}/api/cron/jobs', headers=headers, timeout=10)
        resp.raise_for_status()
        return resp.json().get('jobs', [])
    except Exception as e:
        print(f'Failed to fetch cron jobs: {e}')
        return None

def sync_to_firestore(jobs):
    """Write cron state to Firestore."""
    db = firestore.Client()
    
    # Simplify job data for storage
    simplified_jobs = []
    for job in jobs:
        simplified_jobs.append({
            'id': job.get('id'),
            'name': job.get('name'),
            'enabled': job.get('enabled', True),
            'schedule': job.get('schedule', {}),
            'nextRunMs': job.get('nextRunMs'),
            'lastRunMs': job.get('lastRunMs'),
            'lastStatus': job.get('lastStatus')
        })
    
    doc_ref = db.collection('gaia_state').document('crons')
    doc_ref.set({
        'jobs': simplified_jobs,
        'synced_at': datetime.utcnow().isoformat(),
        'job_count': len(simplified_jobs)
    })
    print(f'Synced {len(simplified_jobs)} cron jobs to Firestore')

def main():
    jobs = get_cron_jobs()
    if jobs is not None:
        sync_to_firestore(jobs)

if __name__ == '__main__':
    main()
