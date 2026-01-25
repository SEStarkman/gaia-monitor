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

app = Flask(__name__)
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
# Main
# =============================================================================

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 8080))
    app.run(host='0.0.0.0', port=port, debug=True)
