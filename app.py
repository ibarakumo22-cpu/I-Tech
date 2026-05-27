from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import os
import json
import uuid
from datetime import datetime
import logging

# Setup logging
logging.basicConfig(
    level=logging.DEBUG,
    format='%(asctime)s [%(levelname)s] %(message)s',
    handlers=[
        logging.FileHandler('app.log'),
        logging.StreamHandler()
    ]
)
logger = logging.getLogger(__name__)

print("\n" + "="*60)
print(">> I-TECH INVENTORY SERVER STARTING")
print("="*60)

DATA_FILE = 'data.json'
ADMIN_EMAIL = os.environ.get('I_TECH_ADMIN_EMAIL', 'ibarakumo22@gmail.com')
ADMIN_PASSWORD = os.environ.get('I_TECH_ADMIN_PASSWORD', 'ibrakie22')

logger.info(f'Admin Email: {ADMIN_EMAIL}')
logger.info(f'Data File: {DATA_FILE}')

app = Flask(__name__, static_folder='')
CORS(app, resources={r"/api/*": {"origins": "*"}})

# Session persistence to reduce logout on reload/crash. Stored on disk for now.
SESSIONS_FILE = 'sessions.json'
sessions = {}
active_users = set()

def load_sessions():
    global sessions
    try:
        if os.path.exists(SESSIONS_FILE):
            with open(SESSIONS_FILE, 'r') as sf:
                sessions = json.load(sf)
                logger.info(f'Loaded {len(sessions)} persisted sessions')
        else:
            sessions = {}
    except Exception as e:
        logger.error(f'Error loading sessions file: {e}')
        sessions = {}

def save_sessions():
    try:
        with open(SESSIONS_FILE, 'w') as sf:
            json.dump(sessions, sf)
    except Exception as e:
        logger.error(f'Error saving sessions file: {e}')

# Initialize sessions from disk
load_sessions()

# Load or initialize data
if not os.path.exists(DATA_FILE):
    logger.info('Creating new data.json...')
    data = {
        'users': [],
        'logins': [],
        'user_data': {}
    }
    with open(DATA_FILE, 'w') as f:
        json.dump(data, f, indent=2)
else:
    try:
        with open(DATA_FILE, 'r') as f:
            data = json.load(f)
        logger.info('data.json loaded successfully')
    except json.JSONDecodeError as e:
        logger.error(f'JSON parsing error: {e}')
        data = {'users': [], 'logins': [], 'user_data': {}}

# Ensure all required keys exist
if 'users' not in data:
    data['users'] = []
if 'logins' not in data:
    data['logins'] = []
if 'user_data' not in data:
    data['user_data'] = {}

logger.info(f'Server ready: {len(data.get("users", []))} users')
print("="*60)
print(f"✓ Users: {len(data.get('users', []))}")
print(f"✓ Active Sessions: {len(sessions)}")
print("="*60 + "\n")

def save_data():
    try:
        with open(DATA_FILE, 'w') as f:
            json.dump(data, f, indent=2)
        logger.debug(f'Data saved to {DATA_FILE}')
    except Exception as e:
        logger.error(f'Error saving data: {e}')

def get_user_data(email):
    """Get or create user-specific data"""
    if email not in data['user_data']:
        data['user_data'][email] = {
            'items': [],
            'history': [],
            'faulty': []
        }
        save_data()
    return data['user_data'][email]

def create_token(user):
    t = str(uuid.uuid4())
    sessions[t] = user
    try:
        save_sessions()
    except Exception:
        logger.debug('Could not persist sessions immediately')
    active_users.add(user['email'])
    logger.debug(f'Token created for {user.get("email")}')
    logger.info(f'Active users now: {len(active_users)}')
    return t

@app.route('/api/register', methods=['POST'])
def register():
    logger.debug('=== REGISTER REQUEST ===')
    
    try:
        body = request.get_json() or {}
        email = body.get('email')
        password = body.get('password')
        name = body.get('name')
        
        if not email or not password or not name:
            logger.warning('Registration failed: missing fields')
            return jsonify({'message': 'Email, name, and password are required'}), 400
        
        existing = next((u for u in data.get('users', []) if u['email'] == email), None)
        if existing:
            logger.warning(f'Registration failed: user already exists: {email}')
            return jsonify({'message': 'User already registered with this email'}), 409
        
        new_user = {
            'email': email,
            'password': password,
            'name': name,
            'registered_at': datetime.utcnow().isoformat()
        }
        data['users'].append(new_user)
        
        # Initialize user data
        get_user_data(email)
        save_data()
        logger.info(f'✓ User registered: {email}')
        
        # Auto-login
        user = {'email': email, 'name': name, 'role': 'employee'}
        token = create_token(user)
        data['logins'].append({'email': email, 'time': datetime.utcnow().isoformat(), 'action': 'login'})
        save_data()
        
        return jsonify({
            'user': user,
            'token': token,
            'message': 'Registration successful! Congratulations on joining I-TECH.'
        }), 201
    
    except Exception as e:
        logger.error(f'Register error: {e}', exc_info=True)
        return jsonify({'message': f'Server error: {str(e)}'}), 500

@app.route('/api/login', methods=['POST'])
def login():
    logger.debug('=== LOGIN REQUEST ===')
    
    try:
        body = request.get_json() or {}
        email = body.get('email')
        password = body.get('password')
        
        if not email or not password:
            logger.warning('Login failed: missing credentials')
            return jsonify({'message': 'Email and password required'}), 400

        # Admin check
        if email == ADMIN_EMAIL:
            if password != ADMIN_PASSWORD:
                logger.warning(f'Admin login failed: incorrect password')
                return jsonify({'message': 'Invalid admin credentials'}), 401
            logger.info(f'✓ Admin login successful')
            user = {'email': ADMIN_EMAIL, 'name': 'I-Tech Admin', 'role': 'admin'}
            token = create_token(user)
            data['logins'].append({'email': email, 'time': datetime.utcnow().isoformat(), 'action': 'login'})
            save_data()
            return jsonify({'user': user, 'token': token})

        # Employee check
        user_record = next((u for u in data.get('users', []) if u['email'] == email), None)
        if not user_record:
            logger.warning(f'Login failed: user not registered: {email}')
            return jsonify({'message': 'User not registered. Please register first.'}), 401
        
        if user_record['password'] != password:
            logger.warning(f'Login failed: incorrect password for {email}')
            return jsonify({'message': 'Invalid password'}), 401

        logger.info(f'✓ Employee login: {email}')
        user = {'email': email, 'name': user_record.get('name'), 'role': 'employee'}
        token = create_token(user)
        data['logins'].append({'email': email, 'time': datetime.utcnow().isoformat(), 'action': 'login'})
        save_data()
        return jsonify({'user': user, 'token': token})
    
    except Exception as e:
        logger.error(f'Login error: {e}', exc_info=True)
        return jsonify({'message': f'Server error'}), 500

@app.route('/api/logout', methods=['POST'])
def logout():
    logger.debug('=== LOGOUT REQUEST ===')
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        
        if token and token in sessions:
            user = sessions[token]
            active_users.discard(user['email'])
            del sessions[token]
            try:
                save_sessions()
            except Exception:
                logger.debug('Could not persist sessions on logout')
            data['logins'].append({'email': user['email'], 'time': datetime.utcnow().isoformat(), 'action': 'logout'})
            save_data()
            logger.info(f'✓ User logout: {user["email"]}. Active users: {len(active_users)}')
        
        return jsonify({'message': 'Logged out'})
    except Exception as e:
        logger.error(f'Logout error: {e}')
        return jsonify({'message': 'Error'}), 500

@app.route('/api/inventory', methods=['GET', 'POST'])
def inventory():
    logger.debug(f'=== INVENTORY {request.method} ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user:
            return jsonify({'message': 'Unauthorized'}), 401
        
        user_data = get_user_data(user['email'])
        
        if request.method == 'GET':
            return jsonify({'items': user_data.get('items', [])})
        
        body = request.get_json() or {}
        name = body.get('name')
        if not name:
            return jsonify({'message': 'Name required'}), 400
        
        item = {'id': int(uuid.uuid4().int & (1<<31)-1), 'name': name, 'status': 'available'}
        user_data['items'].insert(0, item)
        save_data()
        logger.info(f'✓ Equipment added by {user["email"]}: {name}')
        return jsonify({'item': item})
    
    except Exception as e:
        logger.error(f'Inventory error: {e}', exc_info=True)
        return jsonify({'message': f'Server error'}), 500

@app.route('/api/inventory/<int:item_id>', methods=['PATCH', 'DELETE'])
def inventory_item(item_id):
    logger.debug(f'=== INVENTORY ITEM {request.method} {item_id} ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user:
            return jsonify({'message': 'Unauthorized'}), 401
        
        user_data = get_user_data(user['email'])
        body = request.get_json() or {}
        items = user_data.get('items', [])
        item = next((i for i in items if i['id'] == item_id), None)
        
        if not item:
            return jsonify({'message': 'Item not found'}), 404
        
        if request.method == 'DELETE':
            user_data['items'] = [i for i in items if i['id'] != item_id]
            save_data()
            logger.info(f'✓ Item deleted: {item_id}')
            return jsonify({'message': 'Deleted'})
        
        # PATCH
        if 'name' in body:
            item['name'] = body['name']
        if 'status' in body:
            item['status'] = body['status']
        save_data()
        logger.info(f'✓ Item updated: {item_id}')
        return jsonify({'item': item})
    
    except Exception as e:
        logger.error(f'Inventory item error: {e}', exc_info=True)
        return jsonify({'message': f'Server error'}), 500

@app.route('/api/sign', methods=['POST'])
def sign():
    logger.debug('=== SIGN REQUEST ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user:
            return jsonify({'message': 'Unauthorized'}), 401
        
        user_data = get_user_data(user['email'])
        body = request.get_json() or {}
        mode = body.get('mode')
        userName = body.get('userName')
        dept = body.get('dept')
        purpose = body.get('purpose')
        itemIds = body.get('itemIds', [])
        signature = body.get('signature')
        
        if not mode or not userName:
            return jsonify({'message': 'Missing fields'}), 400
        
        action = 'Sign Out' if mode == 'sign-out' else 'Sign In'
        entry = {
            'id': int(uuid.uuid4().int & (1<<31)-1),
            'action': action,
            'itemIds': itemIds,
            'itemNames': [next((it['name'] for it in user_data['items'] if it['id'] == i), 'Unknown') for i in itemIds],
            'userName': userName,
            'dept': dept or 'N/A',
            'purpose': purpose or '',
            'signature': signature,
            'date': datetime.utcnow().date().isoformat(),
            'time': datetime.utcnow().time().strftime('%H:%M'),
            'email': user['email']
        }
        user_data['history'].insert(0, entry)
        
        for iid in itemIds:
            it = next((x for x in user_data['items'] if x['id'] == iid), None)
            if it:
                it['status'] = 'signed-out' if mode == 'sign-out' else 'available'
        
        save_data()
        logger.info(f'✓ Sign action: {action} by {user["email"]}')
        return jsonify({'entry': entry})
    
    except Exception as e:
        logger.error(f'Sign error: {e}', exc_info=True)
        return jsonify({'message': f'Server error'}), 500

@app.route('/api/fault', methods=['POST'])
def fault():
    logger.debug('=== FAULT REQUEST ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user:
            return jsonify({'message': 'Unauthorized'}), 401
        
        user_data = get_user_data(user['email'])
        body = request.get_json() or {}
        itemIds = body.get('itemIds', [])
        description = body.get('description')
        solution = body.get('solution', '')
        
        if not itemIds or not description:
            return jsonify({'message': 'Missing fields'}), 400
        
        # Mark items as faulty and record fault report
        for iid in itemIds:
            it = next((x for x in user_data['items'] if x['id'] == iid), None)
            if it:
                it['status'] = 'faulty'
                fault_entry = {
                    'id': int(uuid.uuid4().int & (1<<31)-1),
                    'itemId': iid,
                    'itemName': it['name'],
                    'description': description,
                    'solution': solution,
                    'reportedBy': user['name'],
                    'email': user['email'],
                    'date': datetime.utcnow().date().isoformat(),
                    'time': datetime.utcnow().time().strftime('%H:%M')
                }
                user_data['faulty'].append(fault_entry)
        
        save_data()
        logger.info(f'✓ Fault reported by {user["email"]}')
        return jsonify({'message': 'Fault recorded', 'count': len(itemIds)})
    
    except Exception as e:
        logger.error(f'Fault error: {e}', exc_info=True)
        return jsonify({'message': f'Server error'}), 500

@app.route('/api/faulty', methods=['GET'])
def get_faulty():
    logger.debug('=== GET FAULTY ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user:
            return jsonify({'message': 'Unauthorized'}), 401
        
        user_data = get_user_data(user['email'])
        return jsonify({'faulty': user_data.get('faulty', [])})
    
    except Exception as e:
        logger.error(f'Get faulty error: {e}')
        return jsonify({'message': 'Error'}), 500

@app.route('/api/fix/<int:item_id>', methods=['POST'])
def fix_item(item_id):
    logger.debug(f'=== FIX REQUEST {item_id} ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user:
            return jsonify({'message': 'Unauthorized'}), 401
        
        user_data = get_user_data(user['email'])
        it = next((x for x in user_data['items'] if x['id'] == item_id), None)
        
        if not it:
            return jsonify({'message': 'Not found'}), 404
        
        it['status'] = 'available'
        user_data['faulty'] = [f for f in user_data.get('faulty', []) if f['itemId'] != item_id]
        save_data()
        logger.info(f'✓ Item marked fixed: {item_id}')
        return jsonify({'item': it})
    
    except Exception as e:
        logger.error(f'Fix error: {e}')
        return jsonify({'message': 'Error'}), 500

@app.route('/api/history', methods=['GET'])
def get_history():
    logger.debug('=== GET HISTORY ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user:
            return jsonify({'message': 'Unauthorized'}), 401
        
        user_data = get_user_data(user['email'])
        return jsonify({'history': user_data.get('history', [])})
    
    except Exception as e:
        logger.error(f'Get history error: {e}')
        return jsonify({'message': 'Error'}), 500

@app.route('/api/admin/monitor', methods=['GET'])
def admin_monitor():
    logger.debug('=== ADMIN MONITOR ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user or user.get('role') != 'admin':
            logger.warning('Admin monitor: unauthorized')
            return jsonify({'message': 'Admin required'}), 403
        
        # Prepare admin data
        users_list = []
        for usr in data.get('users', []):
            user_data = data['user_data'].get(usr['email'], {})
            users_list.append({
                'email': usr['email'],
                'name': usr['name'],
                'registered_at': usr['registered_at'],
                'items_count': len(user_data.get('items', [])),
                'history_count': len(user_data.get('history', [])),
                'faulty_count': len(user_data.get('faulty', []))
            })
        
        # Get login/logout logs
        logins = data.get('logins', [])
        active_count = len(active_users)
        
        logger.info(f'✓ Admin monitor accessed. Active users: {active_count}')
        return jsonify({
            'users': users_list,
            'logins': logins[-100:],
            'active_users_count': active_count,
            'total_users': len(data.get('users', []))
        })
    
    except Exception as e:
        logger.error(f'Admin monitor error: {e}', exc_info=True)
        return jsonify({'message': f'Error: {str(e)}'}), 500

@app.route('/api/admin/user/<email>/inventory', methods=['GET'])
def admin_user_inventory(email):
    """Admin can view specific user's inventory"""
    logger.debug(f'=== ADMIN USER INVENTORY {email} ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user or user.get('role') != 'admin':
            return jsonify({'message': 'Admin required'}), 403
        
        user_data = get_user_data(email)
        return jsonify({
            'items': user_data.get('items', []),
            'history': user_data.get('history', []),
            'faulty': user_data.get('faulty', [])
        })
    
    except Exception as e:
        logger.error(f'Admin inventory error: {e}', exc_info=True)
        return jsonify({'message': 'Error'}), 500

@app.route('/api/admin/user/<email>/action', methods=['POST'])
def admin_user_action(email):
    """Admin can perform actions on user's items"""
    logger.debug(f'=== ADMIN USER ACTION {email} ===')
    
    try:
        auth = request.headers.get('Authorization', '')
        token = auth.split(' ', 1)[1] if auth.startswith('Bearer ') else None
        user = sessions.get(token)
        
        if not user or user.get('role') != 'admin':
            return jsonify({'message': 'Admin required'}), 403
        
        user_data = get_user_data(email)
        body = request.get_json() or {}
        action = body.get('action')
        itemIds = body.get('itemIds', [])

        if not action:
            return jsonify({'message': 'Action required'}), 400

        if action == 'mark_faulty':
            description = body.get('description', 'Admin reported')
            solution = body.get('solution', '')
            for iid in itemIds:
                it = next((x for x in user_data['items'] if x['id'] == iid), None)
                if it:
                    it['status'] = 'faulty'
                    fault_entry = {
                        'id': int(uuid.uuid4().int & (1<<31)-1),
                        'itemId': iid,
                        'itemName': it['name'],
                        'description': description,
                        'solution': solution,
                        'reportedBy': 'Admin',
                        'email': email,
                        'date': datetime.utcnow().date().isoformat(),
                        'time': datetime.utcnow().time().strftime('%H:%M')
                    }
                    user_data['faulty'].append(fault_entry)

        elif action == 'fix_item':
            for iid in itemIds:
                it = next((x for x in user_data['items'] if x['id'] == iid), None)
                if it:
                    it['status'] = 'available'
                    user_data['faulty'] = [f for f in user_data.get('faulty', []) if f['itemId'] != iid]

        elif action == 'sign_out':
            for iid in itemIds:
                it = next((x for x in user_data['items'] if x['id'] == iid), None)
                if it:
                    it['status'] = 'signed-out'

        elif action == 'sign_in':
            for iid in itemIds:
                it = next((x for x in user_data['items'] if x['id'] == iid), None)
                if it:
                    it['status'] = 'available'

        else:
            return jsonify({'message': 'Invalid admin action'}), 400

        save_data()
        logger.info(f'✓ Admin action {action} completed for {email}')
        return jsonify({
            'success': True,
            'items': user_data.get('items', []),
            'faulty': user_data.get('faulty', [])
        })
    
    except Exception as e:
        logger.error(f'Admin action error: {e}', exc_info=True)
        return jsonify({'message': f'Error: {str(e)}'}), 500

@app.route('/', defaults={'path': ''})
@app.route('/<path:path>')
def catch_all(path):
    if path and (path.endswith('.css') or path.endswith('.js') or path.endswith('.png') or path.endswith('.jpg')):
        try:
            return send_from_directory('.', path)
        except:
            pass
    return send_from_directory('.', 'index.html')

if __name__ == '__main__':
    port = int(os.environ.get('PORT', 5000))
    logger.info(f'Starting Flask server on 0.0.0.0:{port}')
    print(f"\n✓ Server running: http://127.0.0.1:{port}\n")

    # Improve JSON ordering stability and limit uploads
    app.config['JSON_SORT_KEYS'] = False
    app.config['MAX_CONTENT_LENGTH'] = 16 * 1024 * 1024

    app.run(
        host='0.0.0.0',
        port=port,
        debug=False,
        threaded=True
    )
