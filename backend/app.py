"""
GAIA Monitor - Backend API
Flask application for monitoring GAIA's health, token usage, and tasks.
"""

import os
import json
import psutil
from datetime import datetime, timedelta
from flask import Flask, jsonify, request
from flask_cors import CORS
from google.cloud import firestore
from google.cloud import bigquery
from google.cloud import storage

app = Flask(__name__)

# GCS bucket for workspace backup
GCS_BUCKET = 'gaia-16-clawdbot-config'
GCS_WORKSPACE_PREFIX = 'workspace/'
CORS(app)

# Initialize clients (will use default credentials on Cloud Run)
db = None
bq = None

def get_firestore():
    global db
    if db is None:
        db = firestore.Client()
    return db

def get_bigquery():
    global bq
    if bq is None:
        bq = bigquery.Client()
    return bq

gcs = None
def get_storage():
    global gcs
    if gcs is None:
        gcs = storage.Client()
    return gcs


# =============================================================================
# Health & System Stats
# =============================================================================

@app.route('/api/health', methods=['GET'])
def health():
    """Basic health check."""
    return jsonify({
        'status': 'healthy',
        'timestamp': datetime.utcnow().isoformat()
    })


@app.route('/api/system', methods=['GET'])
def system_stats():
    """Get current system statistics."""
    try:
        cpu_percent = psutil.cpu_percent(interval=1)
        memory = psutil.virtual_memory()
        disk = psutil.disk_usage('/')
        
        # Get uptime
        boot_time = datetime.fromtimestamp(psutil.boot_time())
        uptime = datetime.now() - boot_time
        
        return jsonify({
            'cpu': {
                'percent': cpu_percent,
                'cores': psutil.cpu_count()
            },
            'memory': {
                'total_gb': round(memory.total / (1024**3), 2),
                'used_gb': round(memory.used / (1024**3), 2),
                'percent': memory.percent
            },
            'disk': {
                'total_gb': round(disk.total / (1024**3), 2),
                'used_gb': round(disk.used / (1024**3), 2),
                'percent': round(disk.percent, 1)
            },
            'uptime': {
                'days': uptime.days,
                'hours': uptime.seconds // 3600,
                'boot_time': boot_time.isoformat()
            },
            'timestamp': datetime.utcnow().isoformat()
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# =============================================================================
# Token Usage
# =============================================================================

@app.route('/api/tokens', methods=['GET'])
def token_usage():
    """Get token usage statistics."""
    days = request.args.get('days', 7, type=int)
    
    try:
        db = get_firestore()
        
        # Calculate date range
        end_date = datetime.utcnow()
        start_date = end_date - timedelta(days=days)
        
        # Query token records from Firestore
        tokens_ref = db.collection('token_usage').where(
            'timestamp', '>=', start_date
        ).order_by('timestamp')
        
        total_input = 0
        total_output = 0
        daily_usage = {}
        model_usage = {}
        
        for doc in tokens_ref.stream():
            data = doc.to_dict()
            input_tokens = data.get('input_tokens', 0)
            output_tokens = data.get('output_tokens', 0)
            model = data.get('model', 'unknown')
            timestamp = data.get('timestamp')
            
            total_input += input_tokens
            total_output += output_tokens
            
            # Aggregate by day
            if timestamp:
                day_key = timestamp.strftime('%Y-%m-%d') if hasattr(timestamp, 'strftime') else str(timestamp)[:10]
                if day_key not in daily_usage:
                    daily_usage[day_key] = {'input': 0, 'output': 0}
                daily_usage[day_key]['input'] += input_tokens
                daily_usage[day_key]['output'] += output_tokens
            
            # Aggregate by model
            if model not in model_usage:
                model_usage[model] = {'input': 0, 'output': 0}
            model_usage[model]['input'] += input_tokens
            model_usage[model]['output'] += output_tokens
        
        # Estimate cost (Claude Opus pricing: $15/M input, $75/M output)
        estimated_cost = (total_input * 15 / 1_000_000) + (total_output * 75 / 1_000_000)
        
        # Format daily data for frontend
        daily_list = [
            {'date': k, 'input': v['input'], 'output': v['output']}
            for k, v in sorted(daily_usage.items())
        ]
        
        return jsonify({
            'period_days': days,
            'total_tokens': total_input + total_output,
            'input_tokens': total_input,
            'output_tokens': total_output,
            'estimated_cost_usd': round(estimated_cost, 2),
            'daily': daily_list,
            'by_model': model_usage,
            'timestamp': datetime.utcnow().isoformat()
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/tokens/record', methods=['POST'])
def record_tokens():
    """Record token usage (called by GAIA)."""
    data = request.get_json()
    
    try:
        db = get_firestore()
        doc_ref = db.collection('token_usage').document()
        doc_ref.set({
            'input_tokens': data.get('input_tokens', 0),
            'output_tokens': data.get('output_tokens', 0),
            'model': data.get('model', 'unknown'),
            'session_id': data.get('session_id'),
            'timestamp': firestore.SERVER_TIMESTAMP
        })
        return jsonify({'status': 'recorded', 'id': doc_ref.id})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# =============================================================================
# Task Board
# =============================================================================

@app.route('/api/tasks', methods=['GET'])
def get_tasks():
    """Get all tasks."""
    try:
        db = get_firestore()
        tasks_ref = db.collection('tasks')
        tasks = []
        
        for doc in tasks_ref.stream():
            task = doc.to_dict()
            task['id'] = doc.id
            tasks.append(task)
        
        return jsonify({
            'tasks': tasks,
            'count': len(tasks)
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/tasks', methods=['POST'])
def create_task():
    """Create a new task."""
    data = request.get_json()
    
    try:
        db = get_firestore()
        doc_ref = db.collection('tasks').document()
        doc_ref.set({
            'title': data.get('title'),
            'description': data.get('description', ''),
            'status': data.get('status', 'backlog'),  # backlog, in_progress, done
            'priority': data.get('priority', 'medium'),  # low, medium, high
            'created_at': firestore.SERVER_TIMESTAMP,
            'updated_at': firestore.SERVER_TIMESTAMP,
            'created_by': data.get('created_by', 'gaia')
        })
        return jsonify({'status': 'created', 'id': doc_ref.id}), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/tasks/<task_id>', methods=['PUT'])
def update_task(task_id):
    """Update a task."""
    data = request.get_json()
    
    try:
        db = get_firestore()
        doc_ref = db.collection('tasks').document(task_id)
        
        update_data = {k: v for k, v in data.items() if k in 
                      ['title', 'description', 'status', 'priority']}
        update_data['updated_at'] = firestore.SERVER_TIMESTAMP
        
        doc_ref.update(update_data)
        return jsonify({'status': 'updated', 'id': task_id})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/tasks/<task_id>', methods=['DELETE'])
def delete_task(task_id):
    """Delete a task."""
    try:
        db = get_firestore()
        db.collection('tasks').document(task_id).delete()
        return jsonify({'status': 'deleted', 'id': task_id})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# =============================================================================
# X/Twitter API Usage
# =============================================================================

X_API_MONTHLY_LIMIT = 15000  # Basic tier: 15K posts retrieval per month
X_API_BILLING_DAY = 17  # Billing cycle resets on the 17th of each month

@app.route('/api/x-usage', methods=['GET'])
def get_x_usage():
    """Get X API usage for the current billing cycle."""
    try:
        db = get_firestore()
        
        # Get billing cycle start (17th of current or previous month)
        now = datetime.utcnow()
        if now.day >= X_API_BILLING_DAY:
            # We're past the 17th, so cycle started this month
            cycle_start = now.replace(day=X_API_BILLING_DAY, hour=0, minute=0, second=0, microsecond=0)
        else:
            # We're before the 17th, so cycle started last month
            if now.month == 1:
                cycle_start = now.replace(year=now.year - 1, month=12, day=X_API_BILLING_DAY, hour=0, minute=0, second=0, microsecond=0)
            else:
                cycle_start = now.replace(month=now.month - 1, day=X_API_BILLING_DAY, hour=0, minute=0, second=0, microsecond=0)
        
        month_start = cycle_start
        
        # Query X API usage from Firestore
        usage_ref = db.collection('x_api_usage').where(
            'timestamp', '>=', month_start
        ).order_by('timestamp')
        
        total_reads = 0
        daily_usage = {}
        
        for doc in usage_ref.stream():
            data = doc.to_dict()
            reads = data.get('reads', 0)
            timestamp = data.get('timestamp')
            
            total_reads += reads
            
            # Aggregate by day
            if timestamp:
                day_key = timestamp.strftime('%Y-%m-%d') if hasattr(timestamp, 'strftime') else str(timestamp)[:10]
                if day_key not in daily_usage:
                    daily_usage[day_key] = 0
                daily_usage[day_key] += reads
        
        # Calculate percentage used
        percent_used = round((total_reads / X_API_MONTHLY_LIMIT) * 100, 1) if X_API_MONTHLY_LIMIT > 0 else 0
        remaining = max(0, X_API_MONTHLY_LIMIT - total_reads)
        
        # Format daily data for frontend
        daily_list = [
            {'date': k, 'reads': v}
            for k, v in sorted(daily_usage.items())
        ]
        
        return jsonify({
            'month': now.strftime('%Y-%m'),
            'total_reads': total_reads,
            'monthly_limit': X_API_MONTHLY_LIMIT,
            'remaining': remaining,
            'percent_used': percent_used,
            'daily': daily_list,
            'resets_at': (cycle_start.replace(month=cycle_start.month + 1) if cycle_start.month < 12 
                        else cycle_start.replace(year=cycle_start.year + 1, month=1)).isoformat(),
            'timestamp': datetime.utcnow().isoformat()
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/x-usage/record', methods=['POST'])
def record_x_usage():
    """Record X API usage (called when making X API calls)."""
    data = request.get_json()
    
    try:
        db = get_firestore()
        doc_ref = db.collection('x_api_usage').document()
        doc_ref.set({
            'reads': data.get('reads', 1),
            'endpoint': data.get('endpoint', 'unknown'),
            'query': data.get('query', ''),
            'timestamp': firestore.SERVER_TIMESTAMP
        })
        return jsonify({'status': 'recorded', 'id': doc_ref.id})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# =============================================================================
# Activity Feed
# =============================================================================

@app.route('/api/activity', methods=['GET'])
def get_activity():
    """Get recent activity."""
    limit = request.args.get('limit', 20, type=int)
    
    try:
        db = get_firestore()
        activity_ref = db.collection('activity').order_by(
            'timestamp', direction=firestore.Query.DESCENDING
        ).limit(limit)
        
        activities = []
        for doc in activity_ref.stream():
            activity = doc.to_dict()
            activity['id'] = doc.id
            activities.append(activity)
        
        return jsonify({
            'activities': activities,
            'count': len(activities)
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/activity', methods=['POST'])
def log_activity():
    """Log an activity (called by GAIA)."""
    data = request.get_json()
    
    try:
        db = get_firestore()
        doc_ref = db.collection('activity').document()
        doc_ref.set({
            'type': data.get('type', 'general'),  # task, message, pr, research, etc.
            'title': data.get('title'),
            'description': data.get('description', ''),
            'metadata': data.get('metadata', {}),
            'timestamp': firestore.SERVER_TIMESTAMP
        })
        return jsonify({'status': 'logged', 'id': doc_ref.id}), 201
    except Exception as e:
        return jsonify({'error': str(e)}), 500

# =============================================================================
# Cron Schedules
# =============================================================================

@app.route('/api/crons', methods=['GET'])
def get_crons():
    """Get cron job schedules from Firestore (synced from VM)."""
    try:
        db = get_firestore()
        doc = db.collection('gaia_state').document('crons').get()
        
        if doc.exists:
            data = doc.to_dict()
            return jsonify({
                'jobs': data.get('jobs', []),
                'synced_at': data.get('synced_at'),
                'timestamp': datetime.utcnow().isoformat()
            })
        else:
            return jsonify({
                'jobs': [],
                'synced_at': None,
                'timestamp': datetime.utcnow().isoformat()
            })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/crons/<job_id>/run', methods=['POST'])
def trigger_cron(job_id):
    """Queue a cron job to be triggered (VM will pick it up)."""
    try:
        db = get_firestore()
        doc_ref = db.collection('cron_triggers').document()
        doc_ref.set({
            'job_id': job_id,
            'requested_at': firestore.SERVER_TIMESTAMP,
            'status': 'pending'
        })
        return jsonify({'status': 'queued', 'id': doc_ref.id})
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# =============================================================================
# Memory Files
# =============================================================================

MEMORY_FILES = [
    'MEMORY.md',
    'TOOLS.md',
    'SOUL.md',
    'AGENTS.md',
    'USER.md',
    'HEARTBEAT.md'
]

@app.route('/api/memory/files', methods=['GET'])
def list_memory_files():
    """List available memory files from GCS backup."""
    try:
        client = get_storage()
        bucket = client.bucket(GCS_BUCKET)
        
        files = []
        
        # Add root MD files
        for filename in MEMORY_FILES:
            blob = bucket.blob(f'{GCS_WORKSPACE_PREFIX}{filename}')
            if blob.exists():
                files.append(filename)
        
        # Add memory/*.md files
        blobs = bucket.list_blobs(prefix=f'{GCS_WORKSPACE_PREFIX}memory/')
        for blob in blobs:
            if blob.name.endswith('.md'):
                # Extract just the filename relative to workspace
                relative_path = blob.name.replace(GCS_WORKSPACE_PREFIX, '')
                files.append(relative_path)
        
        return jsonify({
            'files': sorted(files),
            'timestamp': datetime.utcnow().isoformat()
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/memory/files/<path:filename>', methods=['GET'])
def get_memory_file(filename):
    """Get content of a memory file from GCS backup."""
    try:
        client = get_storage()
        bucket = client.bucket(GCS_BUCKET)
        blob = bucket.blob(f'{GCS_WORKSPACE_PREFIX}{filename}')
        
        if not blob.exists():
            return jsonify({'error': 'File not found'}), 404
        
        content = blob.download_as_text()
        return jsonify({
            'filename': filename,
            'content': content,
            'updated': blob.updated.isoformat() if blob.updated else None,
            'timestamp': datetime.utcnow().isoformat()
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


@app.route('/api/memory/files/<path:filename>', methods=['PUT'])
def update_memory_file(filename):
    """Update a memory file in GCS backup."""
    data = request.get_json()
    content = data.get('content')
    
    if content is None:
        return jsonify({'error': 'Content is required'}), 400
    
    try:
        client = get_storage()
        bucket = client.bucket(GCS_BUCKET)
        blob = bucket.blob(f'{GCS_WORKSPACE_PREFIX}{filename}')
        
        blob.upload_from_string(content, content_type='text/markdown')
        
        return jsonify({
            'status': 'updated',
            'filename': filename,
            'timestamp': datetime.utcnow().isoformat()
        })
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# =============================================================================
# Main
# =============================================================================

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8080))
    app.run(host='0.0.0.0', port=port, debug=True)
