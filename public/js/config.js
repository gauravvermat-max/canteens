// API Base URL - change if hosted on different server
const API_BASE = '/api';

// API Helper
const api = {
    getToken: () => localStorage.getItem('token'),

    headers: () => ({
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${localStorage.getItem('token')}`
    }),

    async get(url) {
        const res = await fetch(API_BASE + url, { headers: api.headers() });
        const data = await res.json();
        if (res.status === 401 || res.status === 403) {
            localStorage.removeItem('token');
            window.location.href = '/login.html';
            return;
        }
        return data;
    },

    async post(url, body) {
        const res = await fetch(API_BASE + url, {
            method: 'POST',
            headers: api.headers(),
            body: JSON.stringify(body)
        });
        const data = await res.json();
        if (res.status === 401 || res.status === 403) {
            localStorage.removeItem('token');
            window.location.href = '/login.html';
            return;
        }
        return data;
    },

    async put(url, body) {
        const res = await fetch(API_BASE + url, {
            method: 'PUT',
            headers: api.headers(),
            body: JSON.stringify(body)
        });
        return await res.json();
    },

    async patch(url, body = {}) {
        const res = await fetch(API_BASE + url, {
            method: 'PATCH',
            headers: api.headers(),
            body: JSON.stringify(body)
        });
        return await res.json();
    },

    async delete(url) {
        const res = await fetch(API_BASE + url, {
            method: 'DELETE',
            headers: api.headers()
        });
        return await res.json();
    }
};

// Toast Notification
function showToast(message, type = 'success') {
    const container = document.getElementById('toastContainer') || createToastContainer();
    const id = 'toast_' + Date.now();
    const bg = type === 'success' ? 'bg-success' : type === 'danger' ? 'bg-danger' : 'bg-warning';
    container.insertAdjacentHTML('beforeend', `
        <div id="${id}" class="toast align-items-center text-white ${bg} border-0 show mb-2" role="alert">
            <div class="d-flex">
                <div class="toast-body fw-semibold">${message}</div>
                <button type="button" class="btn-close btn-close-white me-2 m-auto" data-bs-dismiss="toast"></button>
            </div>
        </div>
    `);
    setTimeout(() => document.getElementById(id)?.remove(), 3500);
}

function createToastContainer() {
    const div = document.createElement('div');
    div.id = 'toastContainer';
    div.className = 'toast-container';
    document.body.appendChild(div);
    return div;
}

// Format currency
function formatCurrency(amount) {
    return '₹' + parseFloat(amount || 0).toFixed(2);
}

// Format date
function formatDate(dateStr) {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
}

// Format datetime
function formatDateTime(dateStr) {
    if (!dateStr) return '-';
    return new Date(dateStr).toLocaleString('en-IN', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' });
}

// WhatsApp reminder
function sendWhatsApp(contact, name, amount) {
    const phone = contact.replace(/\D/g, '');
    if (!phone || phone.length < 10) {
        showToast('No valid contact number available.', 'warning');
        return;
    }
    const msg = encodeURIComponent(
        `Dear ${name},\n\nThis is a reminder that you have a pending due of *${formatCurrency(amount)}* at the canteen.\n\nKindly clear the dues at your earliest convenience.\n\nThank you.`
    );
    const fullPhone = phone.startsWith('91') ? phone : '91' + phone;
    window.open(`https://wa.me/${fullPhone}?text=${msg}`, '_blank');
}
