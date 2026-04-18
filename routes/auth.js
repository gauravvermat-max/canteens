const express = require('express');
const router = express.Router();
const jwt = require('jsonwebtoken');
require('dotenv').config();

// Admin credentials from .env
const ADMIN_USERNAME = process.env.ADMIN_USERNAME || 'admin';
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD || 'admin@123';
const JWT_SECRET = process.env.JWT_SECRET || 'canteen_mgmt_secret_key_2024';

// POST /api/auth/login
router.post('/login', (req, res) => {
    const { username, password } = req.body;

    if (!username || !password) {
        return res.status(400).json({ success: false, message: 'Username and password are required.' });
    }

    if (username === ADMIN_USERNAME && password === ADMIN_PASSWORD) {
        const token = jwt.sign(
            { username, role: 'admin' },
            JWT_SECRET,
            { expiresIn: '24h' }
        );
        return res.json({
            success: true,
            message: 'Login successful.',
            token,
            user: { username, role: 'admin' }
        });
    }

    return res.status(401).json({ success: false, message: 'Invalid username or password.' });
});

// GET /api/auth/verify
router.get('/verify', require('../middleware/auth'), (req, res) => {
    res.json({ success: true, user: req.user });
});

module.exports = router;
