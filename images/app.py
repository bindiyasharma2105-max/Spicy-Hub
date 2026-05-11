
from flask import Flask, request, jsonify, send_from_directory
from flask_cors import CORS
import json
import os
from datetime import datetime, timedelta

app = Flask(__name__, static_folder='.')
CORS(app)

DATA_FILE = 'steam_spices_data.json'

def load_data():
    """Load data from JSON file"""
    if os.path.exists(DATA_FILE):
        with open(DATA_FILE, 'r') as f:
            data = json.load(f)
            # Ensure deliveryStats exists for backward compatibility
            if 'deliveryStats' not in data:
                data['deliveryStats'] = {
                    "totalDelivery": 0,
                    "rider1Orders": 0,
                    "rider2Orders": 0,
                    "rider1Earnings": 0,
                    "rider2Earnings": 0
                }
            # Ensure all stats fields exist
            if 'stats' not in data:
                data['stats'] = {
                    "todayOrders": 0,
                    "todayRevenue": 0,
                    "totalOrders": 0,
                    "pendingOrders": 0,
                    "completedOrders": 0,
                    "cancelledOrders": 0,
                    "deliveryOrders": 0
                }
            else:
                # Add missing fields to stats
                default_stats = {
                    "todayOrders": 0,
                    "todayRevenue": 0,
                    "totalOrders": 0,
                    "pendingOrders": 0,
                    "completedOrders": 0,
                    "cancelledOrders": 0,
                    "deliveryOrders": 0
                }
                for key in default_stats:
                    if key not in data['stats']:
                        data['stats'][key] = default_stats[key]
            return data
    return {
        "items": [],
        "orders": [],
        "reviews": [],
        "stats": {
            "todayOrders": 0,
            "todayRevenue": 0,
            "totalOrders": 0,
            "pendingOrders": 0,
            "completedOrders": 0,
            "cancelledOrders": 0,
            "deliveryOrders": 0
        },
        "deliveryStats": {
            "totalDelivery": 0,
            "rider1Orders": 0,
            "rider2Orders": 0,
            "rider1Earnings": 0,
            "rider2Earnings": 0
        }
    }

def save_data(data):
    """Save data to JSON file"""
    with open(DATA_FILE, 'w') as f:
        json.dump(data, f, indent=2)
    return True

@app.route('/')
def serve_index():
    return send_from_directory('.', 'index.html')

@app.route('/<path:path>')
def serve_static(path):
    return send_from_directory('.', path)

@app.route('/api/data', methods=['GET'])
def get_data():
    """Get all data"""
    data = load_data()
    
    # Reset daily stats if new day
    today = datetime.now().strftime('%Y-%m-%d')
    last_reset = data.get('lastResetDate', '')
    
    if last_reset != today:
        data['stats']['todayOrders'] = 0
        data['stats']['todayRevenue'] = 0
        data['stats']['pendingOrders'] = 0
        data['stats']['completedOrders'] = 0
        data['stats']['cancelledOrders'] = 0
        data['stats']['deliveryOrders'] = 0
        data['lastResetDate'] = today
        save_data(data)
    
    return jsonify(data)

@app.route('/api/save', methods=['POST'])
def save_data_api():
    """Save data"""
    data = request.json
    if save_data(data):
        return jsonify({"success": True, "message": "Data saved successfully"})
    return jsonify({"success": False, "message": "Failed to save data"}), 500

@app.route('/api/admin/login', methods=['POST'])
def admin_login():
    """Admin login"""
    credentials = request.json
    login_type = credentials.get('type', 'owner')
    
    if login_type == 'owner':
        if (credentials.get('username') == 'Bindiya' and 
            credentials.get('password') == 'bindiya@21'):
            return jsonify({"success": True, "message": "Login successful", "type": "owner"})
    elif login_type == 'rider':
        rider = credentials.get('rider')
        if (rider in ['rider01', 'rider02'] and 
            credentials.get('password') == 'bindiya@21'):
            return jsonify({"success": True, "message": "Login successful", "type": "rider", "rider": rider})
    
    return jsonify({"success": False, "message": "Invalid credentials"}), 401

@app.route('/api/items/<int:item_id>/stock', methods=['PUT'])
def update_stock(item_id):
    """Update item stock status"""
    data = load_data()
    
    for item in data['items']:
        if item['id'] == item_id:
            item['inStock'] = not item.get('inStock', True)
            save_data(data)
            return jsonify({
                "success": True,
                "inStock": item['inStock'],
                "message": f"Item {'in stock' if item['inStock'] else 'out of stock'}"
            })
    
    return jsonify({"success": False, "message": "Item not found"}), 404

@app.route('/api/stats', methods=['GET'])
def get_stats():
    """Get comprehensive stats"""
    data = load_data()
    
    # Calculate overall stats
    total_revenue = sum(order.get('total', 0) for order in data['orders'])
    total_customers = len(set(order.get('customerName', '') for order in data['orders']))
    
    # Delivery orders count
    delivery_orders = [order for order in data['orders'] if order.get('orderType') == 'delivery']
    
    # Average rating
    avg_rating = 0
    rated_items = [item for item in data['items'] if item.get('ratingCount', 0) > 0]
    if rated_items:
        avg_rating = sum(item.get('totalRatings', 0) / item.get('ratingCount', 1) 
                        for item in rated_items) / len(rated_items)
    
    stats = {
        "totalOrders": len(data['orders']),
        "totalRevenue": total_revenue,
        "totalCustomers": total_customers,
        "totalItems": len(data['items']),
        "totalDeliveryOrders": len(delivery_orders),
        "averageRating": round(avg_rating, 1),
        "todayOrders": data['stats'].get('todayOrders', 0),
        "todayRevenue": data['stats'].get('todayRevenue', 0),
        "todayDeliveryOrders": data['stats'].get('deliveryOrders', 0),
        "deliveryStats": data.get('deliveryStats', {})
    }
    
    return jsonify(stats)

if __name__ == '__main__':
    # Create default data if not exists
    if not os.path.exists(DATA_FILE):
        print("Creating initial data file...")
        initial_data = {
            "items": [],
            "orders": [],
            "reviews": [],
            "stats": {
                "todayOrders": 0,
                "todayRevenue": 0,
                "totalOrders": 0,
                "pendingOrders": 0,
                "completedOrders": 0,
                "cancelledOrders": 0,
                "deliveryOrders": 0
            },
            "deliveryStats": {
                "totalDelivery": 0,
                "rider1Orders": 0,
                "rider2Orders": 0,
                "rider1Earnings": 0,
                "rider2Earnings": 0
            },
            "lastResetDate": datetime.now().strftime('%Y-%m-%d')
        }
        save_data(initial_data)
    
    print("Starting Flask server on http://localhost:5000")
    print("Access the application at: http://localhost:5000")
    print("\nCredentials:")
    app.run(debug=True, port=5000)