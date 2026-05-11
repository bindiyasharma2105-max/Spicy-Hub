// Import the functions you need from the SDKs you need
import { initializeApp, getApps, getApp } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-app.js";
import { getFirestore, collection, getDocs, getDoc, setDoc, doc, updateDoc, addDoc, deleteDoc, query, onSnapshot } from "https://www.gstatic.com/firebasejs/9.22.0/firebase-firestore.js";

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCn3s3OLqHEWLsuXz9ZbMRvk6uxb1xR32w",
  authDomain: "steam-spices.firebaseapp.com",
  projectId: "steam-spices",
  storageBucket: "steam-spices.firebasestorage.app",
  messagingSenderId: "673544611194",
  appId: "1:673544611194:web:455a1d90b711912962e2c3"
};

// Initialize Firebase safely (SINGLETON PATTERN FIX)
let app, db;
try {
    if (!getApps().length) {
        app = initializeApp(firebaseConfig);
    } else {
        app = getApp(); // Use existing app if already initialized
    }
    db = getFirestore(app);
    console.log("Firebase Initialized Successfully");
} catch (e) {
    console.error("Firebase Init Error:", e);
}

// Credentials
const ADMIN_CREDS = {
    username: "Bindiya",
    password: "bindiya@21"
};

const RIDER_CREDS = {
    rider01: "Rider@345",
    rider02: "Rider@543"
};

// Data Storage (Local Cache)
let menuData = {
    items: [],
    orders: [],
    stats: {
        todayOrders: 0,
        todayRevenue: 0,
        totalOrders: 0,
        pendingOrders: 0,
        completedOrders: 0,
        cancelledOrders: 0,
        deliveryOrders: 0
    },
    deliveryStats: {
        totalDelivery: 0,
        rider1Orders: 0,
        rider2Orders: 0,
        rider1Earnings: 0,
        rider2Earnings: 0
    }
};

// Admin Notifications Storage
let adminNotifications = [];
let currentDeliveryOrderId = null;

// Current State
let cart = [];
let currentOrderType = 'dine-in';
let currentSpiceLevel = 'medium';
let currentLoginType = 'owner';
let deliveryCharge = 0;
let currentOrderTotal = 0;

// DOM Elements (Global placeholders)
let menuItemsContainer, orderItemsContainer, grandTotalElement, adminOverlay, 
    adminDashboard, riderDashboard, mainContainer, loadingOverlay, itemCountElement, 
    currentSpiceLevelElement, customerNotification, notificationBody, deliveryDetails, 
    deliveryChargeElement, deliveryAreaSelect, customerPhone, completeOrderBtn, 
    paymentMethodModal, modalTotalAmount, upiPaymentModal, upiAmountValue, 
    deliveryConfirmationModal, summaryName, summaryPhone, summaryAddress, 
    summaryArea, summaryCharge, summaryTotal, orderSound, adminNotificationsPanel,
    adminNotificationsList, adminNotificationCount, adminNotificationBtn,
    riderDeliveryModal, deliveryCustomerName, deliveryOrderId, deliveryOrderAmount,
    scannerImage;

// Initialize
document.addEventListener('DOMContentLoaded', async () => {
    // 1. Initialize DOM Elements safely
    initializeDOM();

    // 2. Global Error Handler
    window.onerror = function(msg, url, line) {
        console.warn("Handled Global Error:", msg);
        return true; 
    };

    showLoading();
    
    // 3. Safety Timeout
    const loadingTimeout = setTimeout(() => {
        if(loadingOverlay && loadingOverlay.style.display !== 'none') {
            hideLoading();
            showToast("Slow network detected.", "info");
        }
    }, 8000);

    try {
        if (db) {
            await initializeFirebaseData(); 
            setupRealTimeListeners();
            loadAdminNotifications();
        } else {
            throw new Error("Database not connected");
        }
        
        // Initial Renders (Only if elements exist)
        if (menuItemsContainer) renderMenuItems();
        setupEventListeners();
        updateOrderSummary();
        updateDeliveryDetails();
        
        setSpiceLevel('medium');
        
        const isAdminLoggedIn = localStorage.getItem('adminLoggedIn') === 'true';
        const isRiderLoggedIn = localStorage.getItem('riderLoggedIn') === 'true';
        const riderName = localStorage.getItem('riderName');
        
        if (isAdminLoggedIn) {
            showAdminDashboard();
            startAdminDateTime();
            updateAdminNotificationCount();
        } else if (isRiderLoggedIn && riderName) {
            showRiderDashboard(riderName);
        }
        
        clearTimeout(loadingTimeout);
    } catch (error) {
        console.error("Init Flow Error:", error);
    } finally {
        hideLoading();
    }
});

function initializeDOM() {
    // Safe getters that return null if not found
    menuItemsContainer = document.getElementById('menuItems');
    orderItemsContainer = document.getElementById('orderItems');
    grandTotalElement = document.getElementById('grandTotal');
    adminOverlay = document.getElementById('adminOverlay');
    adminDashboard = document.getElementById('adminDashboard');
    riderDashboard = document.getElementById('riderDashboard');
    mainContainer = document.getElementById('mainContainer');
    loadingOverlay = document.getElementById('loadingOverlay');
    itemCountElement = document.getElementById('itemCount');
    currentSpiceLevelElement = document.getElementById('currentSpiceLevel');
    customerNotification = document.getElementById('customerNotification');
    notificationBody = document.getElementById('notificationBody');
    deliveryDetails = document.getElementById('deliveryDetails');
    deliveryChargeElement = document.getElementById('deliveryCharge');
    deliveryAreaSelect = document.getElementById('deliveryArea');
    customerPhone = document.getElementById('customerPhone');
    completeOrderBtn = document.getElementById('completeOrderBtn');
    paymentMethodModal = document.getElementById('paymentMethodModal');
    modalTotalAmount = document.getElementById('modalTotalAmount');
    upiPaymentModal = document.getElementById('upiPaymentModal');
    upiAmountValue = document.getElementById('upiAmountValue');
    deliveryConfirmationModal = document.getElementById('deliveryConfirmationModal');
    summaryName = document.getElementById('summaryName');
    summaryPhone = document.getElementById('summaryPhone');
    summaryAddress = document.getElementById('summaryAddress');
    summaryArea = document.getElementById('summaryArea');
    summaryCharge = document.getElementById('summaryCharge');
    summaryTotal = document.getElementById('summaryTotal');
    orderSound = document.getElementById('orderSound');
    adminNotificationsPanel = document.getElementById('adminNotificationsPanel');
    adminNotificationsList = document.getElementById('adminNotificationsList');
    adminNotificationCount = document.getElementById('adminNotificationCount');
    adminNotificationBtn = document.getElementById('adminNotificationBtn');
    riderDeliveryModal = document.getElementById('riderDeliveryModal');
    deliveryCustomerName = document.getElementById('deliveryCustomerName');
    deliveryOrderId = document.getElementById('deliveryOrderId');
    deliveryOrderAmount = document.getElementById('deliveryOrderAmount');
    scannerImage = document.getElementById('scannerImage');
}

// --- FIREBASE REAL-TIME LISTENERS ---
function setupRealTimeListeners() {
    if (!db) return;
    
    try {
        const ordersQuery = query(collection(db, "orders"));
        onSnapshot(ordersQuery, (snapshot) => {
            menuData.orders = [];
            snapshot.forEach((doc) => {
                menuData.orders.push({ firebaseId: doc.id, ...doc.data() });
            });
            
            // Update admin dashboard if admin is logged in
            if (localStorage.getItem('adminLoggedIn') === 'true') {
                updateAdminDashboard();
                updateAdminNotificationCount();
            }
            
            // Update rider dashboard if rider is logged in
            if (localStorage.getItem('riderLoggedIn') === 'true') {
                updateRiderDashboard();
            }
        }, (error) => {
            console.warn("Orders Listener:", error.message);
        });

        const itemsQuery = query(collection(db, "items"));
        onSnapshot(itemsQuery, (snapshot) => {
            menuData.items = [];
            snapshot.forEach((doc) => {
                menuData.items.push({ id: parseInt(doc.id), ...doc.data() });
            });
            menuData.items.sort((a, b) => a.id - b.id);
            
            renderMenuItems();
            if (localStorage.getItem('adminLoggedIn') === 'true') {
                renderStockManagement();
            }
        });

        onSnapshot(doc(db, "global", "stats"), (doc) => {
            if (doc.exists()) {
                menuData.stats = doc.data();
                if (localStorage.getItem('adminLoggedIn') === 'true') {
                    updateAdminDashboard();
                }
            }
        });

        onSnapshot(doc(db, "global", "deliveryStats"), (doc) => {
            if (doc.exists()) {
                menuData.deliveryStats = doc.data();
                if (localStorage.getItem('adminLoggedIn') === 'true') {
                    updateAdminDashboard();
                }
            }
        });
    } catch (e) {
        console.error("Listener Setup Failed:", e);
    }
}

// Initialize Default Data
async function initializeFirebaseData() {
    if (!db) return;
    try {
        const itemsSnapshot = await getDocs(collection(db, "items"));
        if (itemsSnapshot.empty) {
            const defaultItems = [
                { id: 1, name: "Veg Momos", description: "Steamed vegetable dumplings", category: "momos", rating: 0, totalRatings: 0, ratingCount: 0, inStock: true, prices: { half: 30, full: 60 } },
                { id: 2, name: "Paneer Momos", description: "Steamed cottage cheese dumplings", category: "momos", rating: 0, totalRatings: 0, ratingCount: 0, inStock: true, prices: { half: 40, full: 80 } },
                { id: 3, name: "Cheese Corn Momo", description: "Steamed cheese and corn", category: "momos", rating: 0, totalRatings: 0, ratingCount: 0, inStock: true, prices: { half: 40, full: 80 } },
                { id: 4, name: "Veg Gravy Momo", description: "Veg momos in spicy gravy", category: "momos", rating: 0, totalRatings: 0, ratingCount: 0, inStock: true, prices: { half: 50, full: 100 } },
                { id: 5, name: "Paneer Gravy Momo", description: "Paneer momos in rich gravy", category: "momos", rating: 0, totalRatings: 0, ratingCount: 0, inStock: true, prices: { half: 60, full: 120 } },
                { id: 6, name: "Cheese Corn Gravy", description: "Cheese corn momos in gravy", category: "momos", rating: 0, totalRatings: 0, ratingCount: 0, inStock: true, prices: { half: 60, full: 120 } },
                { id: 7, name: "Burger", description: "Spicy veg burger", category: "burger", rating: 0, totalRatings: 0, ratingCount: 0, inStock: true, prices: { regular: 30 } },
                { id: 8, name: "Spring Roll", description: "Crispy vegetable spring rolls", category: "rolls", rating: 0, totalRatings: 0, ratingCount: 0, inStock: true, prices: { half: 30, full: 60 } }
            ];

            for (const item of defaultItems) {
                await setDoc(doc(db, "items", item.id.toString()), item);
            }
            await setDoc(doc(db, "global", "stats"), menuData.stats);
            await setDoc(doc(db, "global", "deliveryStats"), menuData.deliveryStats);
        }
    } catch (e) {
        console.warn("Init Data Skipped (likely exists or permission):", e);
    }
}

// --- ADMIN NOTIFICATION SYSTEM ---
function loadAdminNotifications() {
    const savedNotifications = localStorage.getItem('adminNotifications');
    if (savedNotifications) {
        adminNotifications = JSON.parse(savedNotifications);
    }
}

function saveAdminNotifications() {
    localStorage.setItem('adminNotifications', JSON.stringify(adminNotifications));
}

window.addAdminNotification = function(type, message, details = {}) {
    const notification = {
        id: Date.now(),
        type: type,
        message: message,
        details: details,
        timestamp: new Date().toISOString(),
        read: false
    };
    
    adminNotifications.unshift(notification);
    if (adminNotifications.length > 50) {
        adminNotifications = adminNotifications.slice(0, 50);
    }
    
    saveAdminNotifications();
    updateAdminNotificationCount();
    renderAdminNotifications();
    
    // Play sound for important notifications
    if (type === 'new_order' || type === 'delivery_confirmed') {
        playOrderSound();
    }
    
    // Show notification panel if admin is logged in
    if (localStorage.getItem('adminLoggedIn') === 'true' && adminNotificationsPanel) {
        adminNotificationsPanel.style.display = 'block';
    }
}

function updateAdminNotificationCount() {
    if (adminNotificationCount) {
        const unreadCount = adminNotifications.filter(n => !n.read).length;
        adminNotificationCount.textContent = unreadCount;
        
        if (unreadCount > 0) {
            adminNotificationCount.style.display = 'flex';
            adminNotificationBtn.classList.add('has-notifications');
        } else {
            adminNotificationCount.style.display = 'none';
            adminNotificationBtn.classList.remove('has-notifications');
        }
    }
}

function renderAdminNotifications() {
    if (!adminNotificationsList) return;
    
    if (adminNotifications.length === 0) {
        adminNotificationsList.innerHTML = `
            <div class="empty-notifications">
                <i class="fas fa-bell-slash"></i>
                <p>No notifications yet</p>
            </div>
        `;
        return;
    }
    
    let html = '';
    adminNotifications.forEach(notification => {
        const timeAgo = getTimeAgo(new Date(notification.timestamp));
        const icon = getNotificationIcon(notification.type);
        
        html += `
            <div class="admin-notification-item ${notification.read ? 'read' : 'unread'}" onclick="markNotificationRead(${notification.id})">
                <div class="notification-icon">${icon}</div>
                <div class="notification-content">
                    <div class="notification-message">${notification.message}</div>
                    <div class="notification-time">${timeAgo}</div>
                    ${notification.details.orderType ? `<div class="notification-details">${notification.details.orderType} • ${notification.details.paymentMethod || ''}</div>` : ''}
                </div>
            </div>
        `;
    });
    
    adminNotificationsList.innerHTML = html;
}

function getNotificationIcon(type) {
    switch(type) {
        case 'new_order': return '<i class="fas fa-shopping-cart"></i>';
        case 'order_prepared': return '<i class="fas fa-utensils"></i>';
        case 'delivery_confirmed': return '<i class="fas fa-check-circle"></i>';
        case 'payment_received': return '<i class="fas fa-rupee-sign"></i>';
        default: return '<i class="fas fa-bell"></i>';
    }
}

function getTimeAgo(date) {
    const now = new Date();
    const diff = now - date;
    
    const minutes = Math.floor(diff / 60000);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);
    
    if (minutes < 1) return 'Just now';
    if (minutes < 60) return `${minutes}m ago`;
    if (hours < 24) return `${hours}h ago`;
    return `${days}d ago`;
}

window.markNotificationRead = function(notificationId) {
    const notification = adminNotifications.find(n => n.id === notificationId);
    if (notification) {
        notification.read = true;
        saveAdminNotifications();
        updateAdminNotificationCount();
        renderAdminNotifications();
    }
}

window.toggleAdminNotifications = function() {
    if (adminNotificationsPanel) {
        const isVisible = adminNotificationsPanel.style.display === 'block';
        adminNotificationsPanel.style.display = isVisible ? 'none' : 'block';
    }
}

window.clearAdminNotifications = function() {
    adminNotifications = [];
    saveAdminNotifications();
    updateAdminNotificationCount();
    renderAdminNotifications();
}

// --- CLEAR ALL DATA FUNCTION ---
window.clearAllData = async function() {
    const confirmed = confirm("WARNING: Delete ALL ORDERS and RESET STATISTICS?");
    if (!confirmed) return;

    showLoading();
    try {
        const ordersSnapshot = await getDocs(collection(db, "orders"));
        const deletePromises = ordersSnapshot.docs.map(document => deleteDoc(document.ref));
        await Promise.all(deletePromises);

        const initialStats = {
            todayOrders: 0, todayRevenue: 0, totalOrders: 0,
            pendingOrders: 0, completedOrders: 0, cancelledOrders: 0, deliveryOrders: 0
        };
        await setDoc(doc(db, "global", "stats"), initialStats);

        const initialDeliveryStats = {
            totalDelivery: 0, rider1Orders: 0, rider2Orders: 0,
            rider1Earnings: 0, rider2Earnings: 0
        };
        await setDoc(doc(db, "global", "deliveryStats"), initialDeliveryStats);

        // Clear notifications
        adminNotifications = [];
        saveAdminNotifications();
        updateAdminNotificationCount();
        renderAdminNotifications();

        showToast("System Reset Successful!", "success");
    } catch (error) {
        showToast("Failed to clear data.", "error");
    } finally {
        hideLoading();
    }
}

// --- RENDER MENU ITEMS ---
function renderMenuItems() {
    if (!menuItemsContainer) return;
    menuItemsContainer.innerHTML = '';
    const isAdminLoggedIn = localStorage.getItem('adminLoggedIn') === 'true';
    
    menuData.items.forEach(item => {
        const isMomo = item.category === 'momos';
        const isRolls = item.category === 'rolls';
        const isGravy = item.name.toLowerCase().includes('gravy'); 
        
        const showCookingType = isMomo && !isGravy; 
        const showPortion = isMomo || isRolls;
        
        const itemElement = document.createElement('div');
        itemElement.className = `menu-item ${!item.inStock ? 'out-of-stock' : ''}`;
        
        const priceHTML = showPortion ? 
            `<div class="item-price"><div class="full-price">₹${item.prices.full}</div><div class="half-price">Half: ₹${item.prices.half}</div></div>` :
            `<div class="item-price"><div class="full-price">₹${item.prices.regular}</div></div>`;
        
        const avgRating = item.ratingCount > 0 ? (item.totalRatings / item.ratingCount).toFixed(1) : '0.0';
        
        const cookingTypeHTML = showCookingType ? `
            <div class="cooking-type-section">
                <label class="cooking-type-label">Cooking Type:</label>
                <div class="cooking-type-buttons">
                    <button class="cooking-type-btn active" id="steamed-${item.id}" onclick="setCookingType(${item.id}, 'steamed')">
                        <i class="fas fa-cloud"></i> Steamed
                    </button>
                    <button class="cooking-type-btn" id="fried-${item.id}" onclick="setCookingType(${item.id}, 'fried')">
                        <i class="fas fa-fire"></i> Fried
                    </button>
                </div>
            </div>
        ` : '';
        
        itemElement.innerHTML = `
            ${isAdminLoggedIn ? `
                <div class="stock-toggle">
                    <button class="toggle-btn ${item.inStock ? 'in-stock' : 'out-stock'}" onclick="toggleStock(${item.id})">
                        <i class="fas fa-power-off"></i> ${item.inStock ? 'In Stock' : 'Out of Stock'}
                    </button>
                </div>
            ` : ''}
            ${!item.inStock ? '<div class="out-of-stock-badge">Out of Stock</div>' : ''}
            <div class="item-header"><div class="item-name">${item.name}</div>${priceHTML}</div>
            <p class="item-description">${item.description}</p>
            <div class="item-controls">
                <div class="quantity-section">
                    <label class="quantity-label">Quantity:</label>
                    <div class="quantity-control">
                        <button class="quantity-btn minus" onclick="updateQuantity(${item.id}, -1)" ${!item.inStock ? 'disabled' : ''}>-</button>
                        <span class="quantity-display" id="quantity-${item.id}">0</span>
                        <button class="quantity-btn plus" onclick="updateQuantity(${item.id}, 1)" ${!item.inStock ? 'disabled' : ''}>+</button>
                    </div>
                </div>
                ${cookingTypeHTML}
                ${showPortion ? `
                    <div class="portion-section">
                        <label class="portion-label">Portion Size:</label>
                        <div class="portion-buttons">
                            <button class="portion-btn" id="half-${item.id}" onclick="setPortion(${item.id}, 'half')">Half Plate</button>
                            <button class="portion-btn active" id="full-${item.id}" onclick="setPortion(${item.id}, 'full')">Full Plate</button>
                        </div>
                    </div>
                ` : ''}
                <button class="add-to-cart-btn" onclick="addToCart(${item.id})" ${!item.inStock ? 'disabled' : ''}>
                    <i class="fas fa-shopping-cart"></i> ${!item.inStock ? 'Out of Stock' : 'Add to Cart'}
                </button>
                <div class="rating-section">
                    <div class="rating-stars">
                        ${[1,2,3,4,5].map(star => `<span class="star" data-item="${item.id}" data-rating="${star}" onclick="rateItem(${item.id}, ${star})">${star <= Math.floor(avgRating) ? '★' : '☆'}</span>`).join('')}
                    </div>
                    <div class="rating-text">${avgRating} (${item.ratingCount})</div>
                </div>
            </div>
        `;
        menuItemsContainer.appendChild(itemElement);
        
        const cartItem = getCartItem(item.id);
        if (cartItem) {
            if (showPortion) updatePortionButtons(item.id, cartItem.portion);
            if (showCookingType) updateCookingTypeButtons(item.id, cartItem.cookingType || 'steamed');
        }
        updateQuantityDisplay(item.id);
    });
}

// --- COOKING TYPE FUNCTIONS ---
window.setCookingType = function(itemId, cookingType) {
    const cartItem = getCartItem(itemId);
    if (cartItem && cartItem.quantity > 0) {
        cartItem.cookingType = cookingType;
        updateCookingTypeButtons(itemId, cookingType);
        updateOrderSummary();
    } else {
        showToast('Please select quantity first!', 'error');
    }
}

function updateCookingTypeButtons(itemId, cookingType) {
    const steamedBtn = document.getElementById(`steamed-${itemId}`);
    const friedBtn = document.getElementById(`fried-${itemId}`);
    if (steamedBtn && friedBtn) {
        steamedBtn.classList.remove('active');
        friedBtn.classList.remove('active');
        if (cookingType === 'steamed') steamedBtn.classList.add('active');
        else if (cookingType === 'fried') friedBtn.classList.add('active');
    }
}

window.toggleStock = async function(itemId) {
    const item = menuData.items.find(i => i.id === itemId);
    if (item) {
        try {
            await updateDoc(doc(db, "items", itemId.toString()), { inStock: !item.inStock });
            showToast(`${item.name} stock updated!`, 'success');
        } catch(e) { showToast("Error updating stock", "error"); }
    }
}

window.rateItem = async function(itemId, rating) {
    const item = menuData.items.find(i => i.id === itemId);
    if(item) {
        try {
            await updateDoc(doc(db, "items", itemId.toString()), { 
                ratingCount: (item.ratingCount || 0) + 1,
                totalRatings: (item.totalRatings || 0) + rating
            });
            showToast(`Thanks for your ${rating} star rating!`, 'success');
        } catch(e) { console.error(e); }
    }
}

function getCartItem(itemId) { return cart.find(item => item.id === itemId); }

window.updateQuantity = function(itemId, change) {
    const item = menuData.items.find(i => i.id === itemId);
    if (!item) return;
    
    const cartItem = getCartItem(itemId);
    let quantity = cartItem ? cartItem.quantity : 0;
    
    if (change === 1 && !item.inStock) { 
        showToast('Item is out of stock!', 'error'); 
        return; 
    }
    
    quantity += change;
    quantity = Math.max(0, quantity);
    
    if (quantity === 0 && cartItem) { 
        cart = cart.filter(item => item.id !== itemId); 
    } else if (quantity > 0) {
        const isMomo = item.category === 'momos';
        const isRolls = item.category === 'rolls';
        const isGravy = item.name.toLowerCase().includes('gravy');

        if (cartItem) { 
            cartItem.quantity = quantity; 
        } else {
            cart.push({ 
                id: itemId, 
                name: item.name, 
                quantity: quantity, 
                portion: (isMomo || isRolls) ? 'full' : null, 
                cookingType: (isMomo && !isGravy) ? 'steamed' : null,
                price: (isMomo || isRolls) ? item.prices.full : item.prices.regular, 
                spiceLevel: currentSpiceLevel 
            });
        }
    }
    updateQuantityDisplay(itemId);
    updateOrderSummary();
}

function updateQuantityDisplay(itemId) {
    const cartItem = getCartItem(itemId);
    const quantityElement = document.getElementById(`quantity-${itemId}`);
    if (quantityElement) quantityElement.textContent = cartItem ? cartItem.quantity : 0;
}

window.setPortion = function(itemId, portion) {
    const cartItem = getCartItem(itemId);
    if (cartItem && cartItem.quantity > 0) {
        cartItem.portion = portion;
        const item = menuData.items.find(i => i.id === itemId);
        cartItem.price = item.prices[portion];
        updatePortionButtons(itemId, portion);
        updateOrderSummary();
    } else { 
        showToast('Please select quantity first!', 'error'); 
    }
}

function updatePortionButtons(itemId, portion) {
    const halfBtn = document.getElementById(`half-${itemId}`);
    const fullBtn = document.getElementById(`full-${itemId}`);
    if (halfBtn && fullBtn) {
        halfBtn.classList.remove('active');
        fullBtn.classList.remove('active');
        if (portion === 'half') halfBtn.classList.add('active');
        else fullBtn.classList.add('active');
    }
}

window.addToCart = function(itemId) {
    const item = menuData.items.find(i => i.id === itemId);
    if (!item) return;
    if (!item.inStock) { 
        showToast('Item is out of stock!', 'error'); 
        return; 
    }
    updateQuantity(itemId, 1);
    showToast(`${item.name} added to cart!`, 'success');
}

window.setSpiceLevel = function(level) {
    currentSpiceLevel = level;
    if (currentSpiceLevelElement) {
        currentSpiceLevelElement.textContent = level.charAt(0).toUpperCase() + level.slice(1);
    }
    document.querySelectorAll('.spice-option').forEach(option => {
        option.classList.remove('active');
        if (option.dataset.spice === level) option.classList.add('active');
    });
    cart.forEach(item => { item.spiceLevel = level; });
    updateOrderSummary();
    showToast(`Spice level set to ${level}!`, 'success');
}

window.setOrderType = function(type) {
    currentOrderType = type;
    document.querySelectorAll('.type-btn').forEach(btn => {
        btn.classList.remove('active');
        if (btn.dataset.type === type) btn.classList.add('active');
    });
    updateDeliveryDetails();
}

// --- DELIVERY DETAILS WITH PHONE VALIDATION ---
function updateDeliveryDetails() {
    if (!deliveryDetails) return;
    
    const orderType = currentOrderType;
    if (orderType === 'delivery') {
        deliveryDetails.style.display = 'block';
        if(customerPhone) {
            customerPhone.required = true;
            customerPhone.pattern = "[0-9]{10}";
        }
        if(document.getElementById('deliveryAddress')) document.getElementById('deliveryAddress').required = true;
        if(deliveryAreaSelect) deliveryAreaSelect.required = true;
        updateDeliveryCharge();
    } else {
        deliveryDetails.style.display = 'none';
        if(customerPhone) customerPhone.required = false;
        if(document.getElementById('deliveryAddress')) document.getElementById('deliveryAddress').required = false;
        if(deliveryAreaSelect) deliveryAreaSelect.required = false;
        deliveryCharge = 0;
        if(deliveryChargeElement) deliveryChargeElement.textContent = '₹0';
    }
    updateOrderSummary();
}

window.updateDeliveryCharge = function() {
    if (!deliveryAreaSelect) return;
    const area = deliveryAreaSelect.value;
    if (area === 'within-nahan') { 
        deliveryCharge = 30; 
        if(deliveryChargeElement) deliveryChargeElement.textContent = '₹30'; 
    } else if (area === 'outside-nahan') { 
        deliveryCharge = 50; 
        if(deliveryChargeElement) deliveryChargeElement.textContent = '₹50'; 
    } else { 
        deliveryCharge = 0; 
        if(deliveryChargeElement) deliveryChargeElement.textContent = '₹0'; 
    }
    updateOrderSummary();
}

// --- ORDER SUMMARY ---
function updateOrderSummary() {
    if (!orderItemsContainer) return;
    orderItemsContainer.innerHTML = '';
    
    if (cart.length === 0) {
        orderItemsContainer.innerHTML = `<div class="empty-order"><i class="fas fa-shopping-cart"></i><p>Your cart is empty</p><small>Add items from the menu</small></div>`;
        if (grandTotalElement) grandTotalElement.textContent = '₹0';
        if (itemCountElement) itemCountElement.textContent = '0 items';
        if (completeOrderBtn) {
            completeOrderBtn.disabled = true;
            completeOrderBtn.style.opacity = '0.6';
            completeOrderBtn.style.cursor = 'not-allowed';
        }
        return;
    }
    
    if (completeOrderBtn) {
        completeOrderBtn.disabled = false;
        completeOrderBtn.style.opacity = '1';
        completeOrderBtn.style.cursor = 'pointer';
    }
    
    let grandTotal = 0;
    let totalItems = 0;
    
    cart.forEach(cartItem => {
        const item = menuData.items.find(i => i.id === cartItem.id);
        if (!item) return;
        
        const price = cartItem.price;
        const total = price * cartItem.quantity;
        grandTotal += total;
        totalItems += cartItem.quantity;
        
        const orderItem = document.createElement('div');
        orderItem.className = 'order-item';
        
        const cookingTypeBadge = cartItem.cookingType ? 
            `<span class="cooking-type-badge ${cartItem.cookingType}">${cartItem.cookingType}</span>` : '';
        
        orderItem.innerHTML = `
            <div class="order-item-details">
                <div class="order-item-name">
                    ${item.name}
                    ${cookingTypeBadge}
                    <span class="order-spice-level">${cartItem.spiceLevel}</span>
                </div>
                <div class="order-item-meta">
                    <span>${cartItem.portion ? `${cartItem.portion} plate` : 'Regular'}</span>
                    <span>•</span>
                    <span>${cartItem.quantity} × ₹${price}</span>
                </div>
            </div>
            <div class="order-item-price">₹${total}</div>
        `;
        orderItemsContainer.appendChild(orderItem);
    });
    
    if (currentOrderType === 'delivery' && deliveryCharge > 0) {
        grandTotal += deliveryCharge;
        const deliveryItem = document.createElement('div');
        deliveryItem.className = 'order-item';
        deliveryItem.innerHTML = `
            <div class="order-item-details">
                <div class="order-item-name">
                    Delivery Charge
                    <span class="order-spice-level">
                        ${deliveryAreaSelect?.value === 'within-nahan' ? 'Within Nahan' : 'Outside Nahan'}
                    </span>
                </div>
            </div>
            <div class="order-item-price">₹${deliveryCharge}</div>
        `;
        orderItemsContainer.appendChild(deliveryItem);
    }
    
    if (grandTotalElement) grandTotalElement.textContent = `₹${grandTotal.toFixed(2)}`;
    if (itemCountElement) itemCountElement.textContent = `${totalItems} ${totalItems === 1 ? 'item' : 'items'}`;
    currentOrderTotal = grandTotal;
}

// --- COMPLETE ORDER PROCESS ---
window.completeOrderProcess = function() {
    const nameInput = document.getElementById('customerName');
    if (!nameInput) { showToast("Name input missing!", "error"); return; }
    
    const customerName = nameInput.value.trim();
    
    if (!customerName) {
        showToast('Please enter your name!', 'error');
        return;
    }
    
    if (cart.length === 0) {
        showToast('Your cart is empty!', 'error');
        return;
    }
    
    const outOfStockItems = cart.filter(cartItem => {
        const item = menuData.items.find(i => i.id === cartItem.id);
        return item && !item.inStock;
    });
    
    if (outOfStockItems.length > 0) {
        showToast('Some items in your cart are out of stock!', 'error');
        return;
    }
    
    let grandTotal = 0;
    cart.forEach(cartItem => {
        grandTotal += (cartItem.price * cartItem.quantity);
    });
    
    if (currentOrderType === 'delivery') {
        grandTotal += deliveryCharge;
        const customerPhoneVal = document.getElementById('customerPhone')?.value.trim();
        const deliveryAddress = document.getElementById('deliveryAddress')?.value.trim();
        const deliveryArea = deliveryAreaSelect ? deliveryAreaSelect.value : '';
        
        if (!customerPhoneVal || customerPhoneVal.length !== 10 || !/^\d{10}$/.test(customerPhoneVal)) {
            showToast('Please enter a valid 10-digit phone number!', 'error');
            return;
        }
        
        if (!deliveryAddress) {
            showToast('Please enter delivery address!', 'error');
            return;
        }
        
        if (!deliveryArea) {
            showToast('Please select delivery area!', 'error');
            return;
        }
        
        showDeliveryConfirmationModal(customerName, customerPhoneVal, deliveryAddress, deliveryArea, grandTotal);
    } else {
        showPaymentMethodModal(grandTotal);
    }
}

// --- SHOW PAYMENT METHOD MODAL ---
window.showPaymentMethodModal = function(grandTotal) {
    if (modalTotalAmount) modalTotalAmount.textContent = `₹${grandTotal.toFixed(2)}`;
    if (paymentMethodModal) paymentMethodModal.style.display = 'flex';
}

window.closePaymentMethodModal = function() {
    if (paymentMethodModal) paymentMethodModal.style.display = 'none';
}

// --- PAYMENT METHOD SELECTION ---
window.placeOrderWithPayment = function(paymentMethod) {
    closePaymentMethodModal();
    if (paymentMethod === 'cash') {
        placeOrderFinal('cash');
    } else if (paymentMethod === 'online') {
        showUPIPaymentModal();
    }
}

// --- SHOW UPI PAYMENT MODAL ---
window.showUPIPaymentModal = function() {
    if (upiAmountValue) upiAmountValue.textContent = `₹${currentOrderTotal.toFixed(2)}`;
    if (upiPaymentModal) upiPaymentModal.style.display = 'flex';
}

window.closeUPIPaymentModal = function() {
    if (upiPaymentModal) upiPaymentModal.style.display = 'none';
}

// --- OPEN UPI APPS ---
window.openUPIApp = function(appName) {
    const amount = currentOrderTotal.toFixed(2);
    const upiId = '918091795788@ptyes';
    
    let upiUrl = '';
    switch(appName) {
        case 'googlepay':
            upiUrl = `tez://upi/pay?pa=${upiId}&pn=Steam%20%26%20Spices&am=${amount}&cu=INR`;
            break;
        case 'phonepe':
            upiUrl = `phonepe://upi/pay?pa=${upiId}&pn=Steam%20%26%20Spices&am=${amount}&cu=INR`;
            break;
        case 'paytm':
            upiUrl = `paytmmp://upi/pay?pa=${upiId}&pn=Steam%20%26%20Spices&am=${amount}&cu=INR`;
            break;
        case 'any':
        default:
            upiUrl = `upi://pay?pa=${upiId}&pn=Steam%20%26%20Spices&am=${amount}&cu=INR&tn=Food%20Order%20Payment`;
            break;
    }
    
    window.open(upiUrl, '_blank');
    showToast(`Opening ${appName === 'any' ? 'UPI app' : appName}...`, 'info');
}

window.openAnyUPIApp = function() {
    openUPIApp('any');
}

// --- CONFIRM UPI PAYMENT ---
window.confirmUPIPayment = function() {
    const confirmed = confirm("Have you completed the payment?");
    if (confirmed) {
        closeUPIPaymentModal();
        placeOrderFinal('online');
    }
}

// --- SHOW DELIVERY CONFIRMATION MODAL ---
window.showDeliveryConfirmationModal = function(name, phone, address, area, total) {
    if (summaryName) summaryName.textContent = name;
    if (summaryPhone) summaryPhone.textContent = phone;
    if (summaryAddress) summaryAddress.textContent = address;
    if (summaryArea) summaryArea.textContent = area === 'within-nahan' ? 'Within Nahan' : 'Outside Nahan';
    if (summaryCharge) summaryCharge.textContent = `₹${deliveryCharge}`;
    if (summaryTotal) summaryTotal.textContent = `₹${total.toFixed(2)}`;
    
    if (deliveryConfirmationModal) deliveryConfirmationModal.style.display = 'flex';
}

window.closeDeliveryConfirmationModal = function() {
    if (deliveryConfirmationModal) deliveryConfirmationModal.style.display = 'none';
}

window.confirmDeliveryOrder = function() {
    closeDeliveryConfirmationModal();
    placeOrderFinal('cash');
}

// --- RIDER DELIVERY CONFIRMATION MODAL (FIXED FOR LOCAL IMAGE) ---
window.showRiderDeliveryModal = function(orderId, customerName, orderAmount) {
    currentDeliveryOrderId = orderId;
    if (deliveryCustomerName) deliveryCustomerName.textContent = customerName;
    if (deliveryOrderId) deliveryOrderId.textContent = orderId;
    if (deliveryOrderAmount) deliveryOrderAmount.textContent = `₹${orderAmount}`;
    
    // Update QR amount display
    const qrAmountElement = document.getElementById('qrAmount');
    if (qrAmountElement) {
        qrAmountElement.textContent = `₹${orderAmount}`;
    }
    
    // Use local image (images/image.jpeg)
    if (scannerImage) {
        scannerImage.src = "images/image.jpeg";
        scannerImage.alt = `UPI Payment QR Code for ₹${orderAmount}`;
        
        // Add cache busting if image doesn't load
        scannerImage.onerror = function() {
            console.log("Local QR image failed to load, using fallback");
            // Fallback to QR code generator
            this.src = `https://api.qrserver.com/v1/create-qr-code/?size=250x250&data=upi://pay?pa=918091795788@ptyes&pn=Steam%20Spices&am=${orderAmount}&cu=INR&tn=Order%20${orderId}`;
        };
    }
    
    if (riderDeliveryModal) riderDeliveryModal.style.display = 'flex';
}

// ... rest of your script.js remains the same ...

window.closeRiderDeliveryModal = function() {
    if (riderDeliveryModal) riderDeliveryModal.style.display = 'none';
    currentDeliveryOrderId = null;
}

window.confirmDeliveryPayment = async function() {
    if (!currentDeliveryOrderId) return;
    
    showLoading();
    try {
        await updateDoc(doc(db, "orders", currentDeliveryOrderId), { status: 'completed' });
        
        // Find the order to get details
        const order = menuData.orders.find(o => o.firebaseId === currentDeliveryOrderId);
        if (order) {
            // Send notification to customer
            sendCustomerNotification(order.customerName, 'delivered');
            
            // Send admin notification
            addAdminNotification(
                'delivery_confirmed',
                `Delivery confirmed for ${order.customerName}`,
                { orderType: order.orderType, paymentMethod: order.paymentMethod }
            );
            
            addAdminNotification(
                'payment_received',
                `Payment received for ${order.customerName}'s order`,
                { amount: order.total, paymentMethod: order.paymentMethod }
            );
            
            // Update delivery stats
            if (order.deliveryDetails && order.deliveryDetails.rider) {
                const riderName = order.deliveryDetails.rider;
                if (riderName === 'rider01') {
                    menuData.deliveryStats.rider1Earnings += (order.deliveryDetails.charge || 0);
                } else if (riderName === 'rider02') {
                    menuData.deliveryStats.rider2Earnings += (order.deliveryDetails.charge || 0);
                }
                await updateDoc(doc(db, "global", "deliveryStats"), menuData.deliveryStats);
            }
        }
        
        showToast('Delivery confirmed! Payment received.', 'success');
        closeRiderDeliveryModal();
        
        // Update rider dashboard
        updateRiderDashboard();
        
    } catch (error) {
        console.error('Error confirming delivery:', error);
        showToast('Error confirming delivery', 'error');
    } finally {
        hideLoading();
    }
}

// --- FINAL ORDER PLACEMENT FUNCTION ---
async function placeOrderFinal(paymentMethod) {
    showLoading();
    
    try {
        const customerName = document.getElementById('customerName')?.value.trim();
        const cPhone = document.getElementById('customerPhone')?.value.trim();
        const deliveryAddress = document.getElementById('deliveryAddress')?.value.trim();
        const deliveryArea = deliveryAreaSelect?.value;
        
        let grandTotal = 0;
        const orderItems = cart.map(cartItem => {
            const item = menuData.items.find(i => i.id === cartItem.id);
            const price = cartItem.price;
            const total = price * cartItem.quantity;
            grandTotal += total;
            return { 
                itemId: item.id, 
                name: item.name, 
                quantity: cartItem.quantity, 
                portion: cartItem.portion, 
                cookingType: cartItem.cookingType || null,
                price: price, 
                total: total, 
                spiceLevel: cartItem.spiceLevel 
            };
        });
        
        if (currentOrderType === 'delivery') {
            grandTotal += deliveryCharge;
        }
        
        const now = new Date();
        const order = {
            id: Date.now(),
            customerName: customerName,
            customerPhone: currentOrderType === 'delivery' ? cPhone : '',
            orderType: currentOrderType,
            paymentMethod: paymentMethod,
            items: orderItems,
            total: grandTotal,
            date: now.toISOString().split('T')[0],
            time: now.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            timestamp: now.toISOString(),
            status: 'recent',
            deliveryDetails: currentOrderType === 'delivery' ? { 
                address: deliveryAddress, 
                area: deliveryArea, 
                charge: deliveryCharge, 
                rider: null, 
                deliveryStatus: 'pending', 
                phone: cPhone 
            } : null
        };
        
        const docRef = await addDoc(collection(db, "orders"), order);
        order.firebaseId = docRef.id;
        
        menuData.stats.totalOrders++;
        menuData.stats.todayOrders++;
        menuData.stats.todayRevenue += grandTotal;
        
        if (currentOrderType === 'delivery') {
            menuData.stats.deliveryOrders++;
            menuData.deliveryStats.totalDelivery++;
            await updateDoc(doc(db, "global", "deliveryStats"), menuData.deliveryStats);
        }
        
        await updateDoc(doc(db, "global", "stats"), menuData.stats);
        
        playOrderSound();
        
        // Send customer notification
        sendCustomerNotification(customerName, 'placed', paymentMethod);
        
        // Send admin notification
        addAdminNotification(
            'new_order',
            `New order from ${customerName}`,
            { 
                orderType: currentOrderType, 
                paymentMethod: paymentMethod,
                amount: grandTotal 
            }
        );
        
        cart = [];
        if(document.getElementById('customerName')) document.getElementById('customerName').value = '';
        if(document.getElementById('customerPhone')) document.getElementById('customerPhone').value = '';
        if(document.getElementById('deliveryAddress')) document.getElementById('deliveryAddress').value = '';
        if(deliveryAreaSelect) deliveryAreaSelect.value = '';
        
        updateOrderSummary();
        updateDeliveryDetails();
        
        const paymentText = paymentMethod === 'online' ? 'Online payment confirmed!' : 'Cash payment selected!';
        showToast(`Order placed successfully! ${paymentText}`, 'success');
        
    } catch (error) {
        console.error('Error placing order:', error);
        showToast('Failed to place order.', 'error');
    } finally {
        hideLoading();
    }
}

// --- PLAY ORDER SOUND ---
function playOrderSound() {
    try {
        if (!orderSound) {
            // Create a fallback sound if audio element doesn't exist
            orderSound = new Audio('https://assets.mixkit.co/sfx/preview/mixkit-message-pop-alert-2354.mp3');
        }
        
        // Reset sound and try to play
        orderSound.currentTime = 0;
        const playPromise = orderSound.play();
        
        if (playPromise !== undefined) {
            playPromise.catch(error => {
                // Auto-play was prevented. This is a benign error in modern browsers.
                console.log("Audio autoplay prevented by browser (benign).");
                // Try to play with user interaction
                document.addEventListener('click', function playOnce() {
                    orderSound.play();
                    document.removeEventListener('click', playOnce);
                });
            });
        }
    } catch (error) {
        console.warn('Audio error ignored', error);
    }
}

// --- SEND CUSTOMER NOTIFICATION ---
function sendCustomerNotification(customerName, action, paymentMethod = null) {
    if (!notificationBody || !customerNotification) return;
    
    let message = '', title = '';
    switch (action) {
        case 'placed':
            title = 'Order Placed Successfully!';
            message = `Thank you ${customerName}! Your order has been placed.`;
            if (paymentMethod) {
                message += ` Payment method: ${paymentMethod === 'online' ? 'Online Payment' : 'Cash on Delivery'}`;
            }
            break;
        case 'accepted': 
            title = 'Order Accepted'; 
            message = `Your order is being prepared!`; 
            break;
        case 'cancelled': 
            title = 'Order Cancelled'; 
            message = `Order cancelled.`; 
            break;
        case 'rider_assigned': 
            title = 'Rider Assigned'; 
            message = `Rider assigned: ${paymentMethod}.`; 
            break;
        case 'delivered': 
            title = 'Delivered'; 
            message = `Order delivered.`; 
            break;
        case 'prepared':
            title = 'Order Prepared';
            message = `Your order is ready!`;
            break;
        case 'out_for_delivery':
            title = 'Out for Delivery';
            message = `Your order is out for delivery!`;
            break;
    }
    
    notificationBody.innerHTML = `
        <h4>${title}</h4>
        <p>${message}</p>
        <p style="margin-top: 15px; color: #ff9f43;">
            <i class="fas fa-clock"></i> Order Time: ${new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
        </p>
    `;
    customerNotification.style.display = 'flex';
    playOrderSound();
    
    // Auto close notification after 5 seconds
    setTimeout(() => {
        if (customerNotification.style.display === 'flex') {
            customerNotification.style.display = 'none';
        }
    }, 5000);
}

// --- SETUP EVENT LISTENERS ---
function setupEventListeners() {
    document.querySelectorAll('.type-btn').forEach(btn => {
        btn.addEventListener('click', function() {
            document.querySelectorAll('.type-btn').forEach(b => b.classList.remove('active'));
            this.classList.add('active');
            currentOrderType = this.dataset.type;
            updateDeliveryDetails();
        });
    });
    
    if (deliveryAreaSelect) {
        deliveryAreaSelect.addEventListener('change', updateDeliveryCharge);
    }
    
    if (customerPhone) {
        customerPhone.addEventListener('input', function(e) {
            this.value = this.value.replace(/\D/g, '');
            if (this.value.length > 10) this.value = this.value.slice(0, 10);
            if (this.value.length === 10) this.style.borderColor = 'var(--success)';
            else this.style.borderColor = 'rgba(255, 255, 255, 0.2)';
        });
    }
    
    if (completeOrderBtn) {
        completeOrderBtn.addEventListener('mouseenter', function() {
            if (!this.disabled) {
                this.style.transform = 'translateY(-3px)';
                this.style.boxShadow = '0 10px 25px rgba(255, 56, 56, 0.3)';
            }
        });
        
        completeOrderBtn.addEventListener('mouseleave', function() {
            if (!this.disabled) {
                this.style.transform = 'translateY(0)';
                this.style.boxShadow = '0 5px 15px rgba(255, 56, 56, 0.2)';
            }
        });
    }
}

// --- ADMIN LOGIN FUNCTIONS ---
window.setLoginType = function(type) {
    currentLoginType = type;
    document.querySelectorAll('.login-option-btn').forEach(btn => btn.classList.remove('active'));
    const activeBtn = document.querySelector(`.login-option-btn[onclick*="${type}"]`);
    if (activeBtn) activeBtn.classList.add('active');
    
    const ownerLogin = document.getElementById('ownerLogin');
    const riderLogin = document.getElementById('riderLogin');
    if (ownerLogin) ownerLogin.style.display = type === 'owner' ? 'block' : 'none';
    if (riderLogin) riderLogin.style.display = type === 'rider' ? 'block' : 'none';
    if (document.getElementById('loginHint')) document.getElementById('loginHint').textContent = type === 'owner' ? 'Owner Access Only' : 'Rider Access Only';
}

window.openAdminLogin = function() { 
    if(adminOverlay) adminOverlay.style.display = 'flex'; 
    setLoginType('owner'); 
}

window.closeAdminLogin = function() { 
    if(adminOverlay) adminOverlay.style.display = 'none'; 
}

window.adminLogin = function() {
    if (currentLoginType === 'owner') {
        const username = document.getElementById('adminUsername')?.value;
        const password = document.getElementById('adminPassword')?.value;
        if (username === ADMIN_CREDS.username && password === ADMIN_CREDS.password) {
            showAdminDashboard();
            localStorage.setItem('adminLoggedIn', 'true');
            localStorage.setItem('riderLoggedIn', 'false');
            localStorage.removeItem('riderName');
            closeAdminLogin();
            startAdminDateTime();
            updateAdminNotificationCount();
            renderAdminNotifications();
            showToast('Owner login successful!', 'success');
        } else { 
            showToast('Invalid owner credentials!', 'error'); 
        }
    } else if (currentLoginType === 'rider') {
        const rider = document.getElementById('riderSelect')?.value;
        const password = document.getElementById('riderPassword')?.value;
        if (rider && password === RIDER_CREDS[rider]) {
            showRiderDashboard(rider);
            localStorage.setItem('riderLoggedIn', 'true');
            localStorage.setItem('adminLoggedIn', 'false');
            localStorage.setItem('riderName', rider);
            closeAdminLogin();
            showToast(`Welcome ${rider}!`, 'success');
        } else { 
            showToast('Invalid rider credentials!', 'error'); 
        }
    }
}

window.showAdminDashboard = function() {
    if(mainContainer) mainContainer.style.display = 'none';
    if(adminDashboard) adminDashboard.style.display = 'block';
    if(riderDashboard) riderDashboard.style.display = 'none';
    updateAdminDashboard();
    renderMenuItems();
    renderStockManagement();
    renderAdminNotifications();
}

window.showRiderDashboard = function(riderName) {
    if(mainContainer) mainContainer.style.display = 'none';
    if(adminDashboard) adminDashboard.style.display = 'none';
    if(riderDashboard) riderDashboard.style.display = 'block';
    if(document.getElementById('riderName')) document.getElementById('riderName').textContent = riderName.charAt(0).toUpperCase() + riderName.slice(1);
    updateRiderDashboard();
}

window.logoutAdmin = function() {
    if(mainContainer) mainContainer.style.display = 'block';
    if(adminDashboard) adminDashboard.style.display = 'none';
    if(riderDashboard) riderDashboard.style.display = 'none';
    if(adminNotificationsPanel) adminNotificationsPanel.style.display = 'none';
    localStorage.setItem('adminLoggedIn', 'false');
    renderMenuItems();
}

window.logoutRider = function() {
    if(mainContainer) mainContainer.style.display = 'block';
    if(adminDashboard) adminDashboard.style.display = 'none';
    if(riderDashboard) riderDashboard.style.display = 'none';
    localStorage.setItem('riderLoggedIn', 'false');
    localStorage.removeItem('riderName');
}

// --- ADMIN DASHBOARD FUNCTIONS ---
function startAdminDateTime() {
    const dateTimeElement = document.getElementById('adminDateTime');
    if (dateTimeElement) {
        updateDateTime();
        setInterval(updateDateTime, 1000);
    }
    function updateDateTime() {
        const now = new Date();
        dateTimeElement.textContent = `${now.toLocaleDateString('en-IN', {weekday: 'long', year: 'numeric', month: 'long', day: 'numeric'})} | ${now.toLocaleTimeString('en-IN', {hour: '2-digit', minute: '2-digit', second: '2-digit'})}`;
    }
}

window.updateAdminDashboard = function() {
    const today = new Date().toISOString().split('T')[0];
    const todayOrders = menuData.orders.filter(order => order.date === today);
    const recentOrders = todayOrders.filter(order => order.status === 'recent');
    const preparingOrders = todayOrders.filter(order => order.status === 'preparing');
    const completedOrders = todayOrders.filter(order => order.status === 'completed');
    const cancelledOrders = todayOrders.filter(order => order.status === 'cancelled');
    const deliveryOrders = todayOrders.filter(order => order.orderType === 'delivery');
    const todayRevenue = completedOrders.reduce((sum, order) => sum + order.total, 0);
    
    // Safety checks for dashboard elements
    if(document.getElementById('recentOrders')) document.getElementById('recentOrders').textContent = recentOrders.length;
    if(document.getElementById('preparingOrders')) document.getElementById('preparingOrders').textContent = preparingOrders.length;
    if(document.getElementById('completedOrders')) document.getElementById('completedOrders').textContent = completedOrders.length;
    if(document.getElementById('totalRevenue')) document.getElementById('totalRevenue').textContent = `₹${todayRevenue.toFixed(2)}`;
    if(document.getElementById('deliveryOrders')) document.getElementById('deliveryOrders').textContent = deliveryOrders.length;
    if(document.getElementById('rider1Orders')) document.getElementById('rider1Orders').textContent = menuData.deliveryStats.rider1Orders;
    if(document.getElementById('rider2Orders')) document.getElementById('rider2Orders').textContent = menuData.deliveryStats.rider2Orders;
    
    renderStockManagement();
    updateOrdersList('recentOrdersList', recentOrders, 'recent');
    updateOrdersList('preparingOrdersList', preparingOrders, 'preparing');
    updateOrdersList('completedOrdersList', completedOrders.slice(0, 10), 'completed');
    updateOrdersList('cancelledOrdersList', cancelledOrders.slice(0, 10), 'cancelled');
    updateDeliveryOrdersList();
}

function updateOrdersList(elementId, orders, status) {
    const ordersList = document.getElementById(elementId);
    if (!ordersList) return;
    ordersList.innerHTML = '';
    if (orders.length === 0) { 
        ordersList.innerHTML = '<div class="empty-order"><p>No orders</p></div>'; 
        return; 
    }
    orders.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));
    orders.forEach(order => ordersList.appendChild(createOrderCard(order, status)));
}

function createOrderCard(order, status) {
    const orderCard = document.createElement('div');
    orderCard.className = `order-card ${status}`;
    
    const itemsList = order.items.map(item => {
        let itemText = `${item.quantity} ${item.name} (${item.spiceLevel})`;
        if (item.portion) itemText += ` - ${item.portion}`;
        if (item.cookingType) itemText += ` - ${item.cookingType}`;
        return itemText;
    }).join(', ');
    
    orderCard.innerHTML = `
        <div class="order-header"><h4>${order.customerName}</h4><div class="order-time">${order.time}</div></div>
        <div class="order-details">
            <div class="order-items-list">${itemsList}</div>
            <div class="order-spice">Payment: ${order.paymentMethod ? order.paymentMethod.toUpperCase() : 'CASH'}</div>
            <div><span class="order-type-badge">${order.orderType.toUpperCase()}</span><span class="order-total-badge">₹${order.total.toFixed(2)}</span></div>
            ${order.orderType === 'delivery' ? `<div class="order-spice">${order.customerPhone} - ${order.deliveryDetails?.address}</div>` : ''}
        </div>
        ${status === 'recent' ? `
            <div class="order-actions">
                <button class="action-btn accept" onclick="acceptOrder('${order.firebaseId}')"><i class="fas fa-check"></i> Accept</button>
                <button class="action-btn cancel" onclick="cancelOrder('${order.firebaseId}')"><i class="fas fa-times"></i> Cancel</button>
            </div>
        ` : ''}
        ${status === 'preparing' && order.orderType !== 'delivery' ? `
            <div class="order-actions"><button class="action-btn prepare" onclick="completeOrder('${order.firebaseId}')"><i class="fas fa-utensils"></i> Prepared</button></div>
        ` : ''}
        ${status === 'preparing' && order.orderType === 'delivery' && order.deliveryDetails?.rider ? `
            <div class="order-actions"><button class="action-btn prepare" onclick="showOrderPreparedNotification('${order.firebaseId}')"><i class="fas fa-utensils"></i> Prepared</button></div>
        ` : ''}
    `;
    return orderCard;
}

function updateDeliveryOrdersList() {
    const deliveryOrdersList = document.getElementById('deliveryOrdersList');
    if (!deliveryOrdersList) return;
    deliveryOrdersList.innerHTML = '';
    const today = new Date().toISOString().split('T')[0];
    const deliveryOrders = menuData.orders.filter(order => order.date === today && order.orderType === 'delivery' && order.status !== 'recent');
    if (deliveryOrders.length === 0) { 
        deliveryOrdersList.innerHTML = '<div class="empty-order"><p>No delivery orders</p></div>'; 
        return; 
    }
    
    deliveryOrders.forEach(order => {
        const deliveryCard = document.createElement('div');
        deliveryCard.className = 'order-card';
        
        const itemsList = order.items.map(item => {
            let itemText = `${item.quantity} ${item.name}`;
            if (item.cookingType) itemText += ` (${item.cookingType})`;
            return itemText;
        }).join(', ');
        
        const riderInfo = order.deliveryDetails && order.deliveryDetails.rider ? `Assigned to: ${order.deliveryDetails.rider}` : 'Not assigned';
        
        deliveryCard.innerHTML = `
            <div class="order-header"><h4>${order.customerName}</h4><div class="order-time">${order.time}</div></div>
            <div class="order-details">
                <div class="order-items-list">${itemsList}</div>
                <div class="order-spice">${order.customerPhone || ''}</div>
                <div class="order-spice">${order.deliveryDetails?.address || ''}</div>
                <div><span class="order-type-badge">${order.deliveryDetails?.area}</span><span class="order-total-badge">₹${order.total.toFixed(2)}</span><span class="order-type-badge">${riderInfo}</span></div>
            </div>
            ${order.status === 'preparing' && order.deliveryDetails && !order.deliveryDetails.rider ? `
                <div class="order-actions">
                    <button class="action-btn accept" onclick="assignRider('${order.firebaseId}', 'rider01')"><i class="fas fa-user"></i> Rider 1</button>
                    <button class="action-btn prepare" onclick="assignRider('${order.firebaseId}', 'rider02')"><i class="fas fa-user"></i> Rider 2</button>
                </div>
            ` : ''}
        `;
        deliveryOrdersList.appendChild(deliveryCard);
    });
}

window.acceptOrder = async function(firebaseId) {
    try {
        await updateDoc(doc(db, "orders", firebaseId), { status: 'preparing' });
        const order = menuData.orders.find(o => o.firebaseId === firebaseId);
        if(order) {
            sendCustomerNotification(order.customerName, 'accepted');
            
            // Send admin notification
            addAdminNotification(
                'order_prepared',
                `Order prepared for ${order.customerName}`,
                { orderType: order.orderType }
            );
            
            // If it's a delivery order, send out for delivery notification
            if (order.orderType === 'delivery' && order.deliveryDetails) {
                sendCustomerNotification(order.customerName, 'out_for_delivery');
            }
        }
        showToast('Order accepted!', 'success');
    } catch(e) { console.error(e); }
}

window.cancelOrder = async function(firebaseId) {
    try {
        const orderRef = doc(db, "orders", firebaseId);
        await updateDoc(orderRef, { status: 'cancelled' });
        const order = menuData.orders.find(o => o.firebaseId === firebaseId);
        if (order && order.orderType === 'delivery') {
            menuData.stats.deliveryOrders = Math.max(0, menuData.stats.deliveryOrders - 1);
            await updateDoc(doc(db, "global", "stats"), { deliveryOrders: menuData.stats.deliveryOrders });
        }
        if(order) sendCustomerNotification(order.customerName, 'cancelled');
        showToast('Order cancelled!', 'success');
    } catch(e) { console.error(e); }
}

window.completeOrder = async function(firebaseId) {
    try {
        await updateDoc(doc(db, "orders", firebaseId), { status: 'completed' });
        const order = menuData.orders.find(o => o.firebaseId === firebaseId);
        if(order) {
            sendCustomerNotification(order.customerName, 'prepared');
        }
        showToast('Order marked as prepared!', 'success');
    } catch(e) { console.error(e); }
}

window.assignRider = async function(firebaseId, riderName) {
    try {
        await updateDoc(doc(db, "orders", firebaseId), { "deliveryDetails.rider": riderName });
        if (riderName === 'rider01') menuData.deliveryStats.rider1Orders++;
        else if (riderName === 'rider02') menuData.deliveryStats.rider2Orders++;
        await updateDoc(doc(db, "global", "deliveryStats"), menuData.deliveryStats);
        const order = menuData.orders.find(o => o.firebaseId === firebaseId);
        if(order) sendCustomerNotification(order.customerName, 'rider_assigned', riderName);
        showToast(`Order assigned to ${riderName}!`, 'success');
    } catch(e) { console.error(e); }
}

window.showOrderPreparedNotification = async function(firebaseId) {
    const order = menuData.orders.find(o => o.firebaseId === firebaseId);
    if(order) {
        sendCustomerNotification(order.customerName, "prepared");
        if (order.orderType === 'delivery') {
            sendCustomerNotification(order.customerName, 'out_for_delivery');
        }
        showToast('Notification sent!', 'success');
    }
}

// --- RIDER DASHBOARD FUNCTIONS (COMPLETED) ---
window.updateRiderDashboard = function() {
    const riderName = localStorage.getItem('riderName');
    if (!riderName) return;
    
    const today = new Date().toISOString().split('T')[0];
    
    // Filter orders specific to this rider and today
    const myOrders = menuData.orders.filter(order => 
        order.date === today && 
        order.deliveryDetails && 
        order.deliveryDetails.rider === riderName
    );

    // Split into pending and completed
    const pendingOrders = myOrders.filter(order => order.status === 'preparing');
    const completedOrders = myOrders.filter(order => order.status === 'completed');
    
    // Calculate earnings based on delivery charge
    const earnings = completedOrders.reduce((sum, order) => sum + (order.deliveryDetails.charge || 0), 0);

    // Update Rider Stats safely
    if (document.getElementById('assignedOrders')) document.getElementById('assignedOrders').textContent = pendingOrders.length;
    if (document.getElementById('deliveredOrders')) document.getElementById('deliveredOrders').textContent = completedOrders.length;
    if (document.getElementById('riderEarnings')) document.getElementById('riderEarnings').textContent = `₹${earnings}`;

    // Render Pending List
    const pendingList = document.getElementById('riderOrdersList');
    if (pendingList) {
        pendingList.innerHTML = '';
        if (pendingOrders.length === 0) {
             pendingList.innerHTML = '<div class="empty-order"><p>No pending deliveries</p></div>';
        } else {
            pendingOrders.forEach(order => {
                const card = document.createElement('div');
                card.className = 'order-card';
                card.innerHTML = `
                    <div class="order-header"><h4>${order.customerName}</h4><span class="order-time">${order.time}</span></div>
                    <div class="order-details">
                        <p style="margin-bottom:5px;"><strong>Address:</strong> ${order.deliveryDetails.address}</p>
                        <p style="margin-bottom:5px;"><strong>Phone:</strong> <a href="tel:${order.customerPhone}" style="color:var(--primary)">${order.customerPhone}</a></p>
                        <p><strong>Collect:</strong> ₹${order.total.toFixed(2)} (${order.paymentMethod.toUpperCase()})</p>
                    </div>
                    <div class="order-actions">
                        <button class="action-btn prepare" onclick="showRiderDeliveryModal('${order.firebaseId}', '${order.customerName}', '${order.total.toFixed(2)}')">
                            <i class="fas fa-check-circle"></i> Confirm Delivery
                        </button>
                    </div>
                `;
                pendingList.appendChild(card);
            });
        }
    }

    // Render Completed List
    const completedList = document.getElementById('riderHistoryList');
    if (completedList) {
        completedList.innerHTML = '';
        if (completedOrders.length === 0) {
            completedList.innerHTML = '<div class="empty-order"><p>No completed deliveries</p></div>';
        } else {
            completedOrders.forEach(order => {
                const card = document.createElement('div');
                card.className = 'order-card completed'; // Add completed class for opacity/styling
                card.innerHTML = `
                    <div class="order-header"><h4>${order.customerName}</h4><span class="order-time">${order.time}</span></div>
                    <div class="order-details">
                        <p>${order.deliveryDetails.address}</p>
                        <p style="color:var(--success); font-weight:bold;">Delivered</p>
                    </div>
                `;
                completedList.appendChild(card);
            });
        }
    }
}

// --- RIDER ACTION: MARK DELIVERED ---
window.riderMarkDelivered = async function(firebaseId) {
    if(confirm('Are you sure this order is delivered and payment collected?')) {
        showLoading();
        try {
            await updateDoc(doc(db, "orders", firebaseId), { status: 'completed' });
            
            // Find the order to get customer name and payment method
            const order = menuData.orders.find(o => o.firebaseId === firebaseId);
            if (order) {
                // Send notification to customer
                sendCustomerNotification(order.customerName, 'delivered');
                // Send admin notification about payment confirmation
                addAdminNotification(
                    'payment_received',
                    `Payment received for ${order.customerName}'s order`,
                    { amount: order.total, paymentMethod: order.paymentMethod }
                );
            }
            
            showToast('Delivery confirmed! Great job.', 'success');
        } catch (e) {
            console.error(e);
            showToast('Error updating status.', 'error');
        } finally {
            hideLoading();
        }
    }
}

// --- STOCK MANAGEMENT RENDER ---
window.renderStockManagement = function() {
    const stockList = document.getElementById('stockItemsList');
    if (!stockList) return;
    
    stockList.innerHTML = '';
    
    // Sort items by ID for consistent list
    const sortedItems = [...menuData.items].sort((a,b) => a.id - b.id);
    
    sortedItems.forEach(item => {
        const itemRow = document.createElement('div');
        itemRow.className = 'stock-item';
        itemRow.innerHTML = `
            <div class="stock-item-info">
                <div class="stock-item-name">${item.name}</div>
                <div class="stock-item-price">₹${item.prices.full || item.prices.regular}</div>
            </div>
            <div class="stock-item-toggle">
                <input type="checkbox" class="stock-toggle-checkbox" id="stock-toggle-${item.id}" ${item.inStock ? 'checked' : ''} onchange="toggleStock(${item.id})">
                <label class="stock-toggle-slider" for="stock-toggle-${item.id}"></label>
            </div>
        `;
        stockList.appendChild(itemRow);
    });
}

// --- NEW MISSING UTILITY FUNCTIONS ADDED HERE ---

// Function to close notification (Called by HTML)
window.closeNotification = function() {
    if (customerNotification) customerNotification.style.display = 'none';
}

// Function to enable all items (Called by HTML)
window.enableAllItems = async function() {
    const confirmed = confirm("Are you sure you want to ENABLE all menu items?");
    if (!confirmed) return;
    
    showLoading();
    try {
        const updatePromises = menuData.items.map(item => 
            updateDoc(doc(db, "items", item.id.toString()), { inStock: true })
        );
        await Promise.all(updatePromises);
        showToast("All items marked as In Stock", "success");
    } catch (error) {
        console.error("Batch update failed:", error);
        showToast("Failed to update items", "error");
    } finally {
        hideLoading();
    }
}

// Function to disable all items (Called by HTML)
window.disableAllItems = async function() {
    const confirmed = confirm("Are you sure you want to DISABLE all menu items?");
    if (!confirmed) return;
    
    showLoading();
    try {
        const updatePromises = menuData.items.map(item => 
            updateDoc(doc(db, "items", item.id.toString()), { inStock: false })
        );
        await Promise.all(updatePromises);
        showToast("All items marked as Out of Stock", "success");
    } catch (error) {
        console.error("Batch update failed:", error);
        showToast("Failed to update items", "error");
    } finally {
        hideLoading();
    }
}

// --- UTILITY FUNCTIONS ---

// Toast Notification
window.showToast = function(message, type = 'info') {
    const toast = document.getElementById('toast');
    if (!toast) return;
    
    toast.textContent = message;
    toast.className = 'toast';
    toast.classList.add(type);
    toast.classList.add('show');
    
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Loading Overlay Helpers
window.showLoading = function() {
    if (loadingOverlay) loadingOverlay.style.display = 'flex';
}

window.hideLoading = function() {
    if (loadingOverlay) loadingOverlay.style.display = 'none';
}

// Close modals when clicking outside
window.onclick = function(event) {
    if (event.target === adminOverlay) closeAdminLogin();
    if (event.target === paymentMethodModal) closePaymentMethodModal();
    if (event.target === upiPaymentModal) closeUPIPaymentModal();
    if (event.target === deliveryConfirmationModal) closeDeliveryConfirmationModal();
    if (event.target === riderDeliveryModal) closeRiderDeliveryModal();
    if (event.target === customerNotification) {
        customerNotification.style.display = 'none';
    }
    if (event.target === adminNotificationsPanel) {
        adminNotificationsPanel.style.display = 'none';
    }
}