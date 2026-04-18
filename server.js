require('dotenv').config();
const express = require('express');
const cors = require('cors');
const path = require('path');

const app = express();
const PORT = process.env.PORT || 3000;

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Serve static frontend files
app.use(express.static(path.join(__dirname, 'public')));

// API Routes
app.use('/api/auth', require('./routes/auth'));
app.use('/api/canteens', require('./routes/canteens'));
app.use('/api/menu', require('./routes/menu'));
app.use('/api/people', require('./routes/people'));
app.use('/api/orders', require('./routes/orders'));
app.use('/api/dues', require('./routes/dues'));
app.use('/api/reports', require('./routes/reports'));

// Health check
app.get('/api/health', (req, res) => {
    res.json({ success: true, message: 'Canteen Management System is running.' });
});

// Serve login page for all unmatched routes (SPA fallback)
app.get('*', (req, res) => {
    res.sendFile(path.join(__dirname, 'public', 'login.html'));
});

app.listen(PORT, () => {
    console.log(`\n✅ Canteen Management System running at http://localhost:${PORT}`);
    console.log(`📋 Admin Login: admin / admin@123\n`);
});
