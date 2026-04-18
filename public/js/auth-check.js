// Run on every protected page - redirects to login if no token
(function() {
    const token = localStorage.getItem('token');
    if (!token) {
        window.location.href = '/login.html';
        return;
    }
    // Verify token validity
    fetch('/api/auth/verify', {
        headers: { 'Authorization': `Bearer ${token}` }
    }).then(res => {
        if (!res.ok) {
            localStorage.removeItem('token');
            window.location.href = '/login.html';
        }
    }).catch(() => {
        // Allow offline use - don't redirect on network error
    });
})();

// Logout function
function logout() {
    if (confirm('Are you sure you want to logout?')) {
        localStorage.removeItem('token');
        window.location.href = '/login.html';
    }
}

// Set active nav item
document.addEventListener('DOMContentLoaded', () => {
    const path = window.location.pathname;
    const navLinks = document.querySelectorAll('.bottom-nav a');
    navLinks.forEach(link => {
        if (link.getAttribute('href') && path.endsWith(link.getAttribute('href').split('/').pop())) {
            link.classList.add('active');
        }
    });
});
