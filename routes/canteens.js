const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

// GET all canteens
router.get('/', auth, async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM canteens ORDER BY created_at DESC');
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// GET single canteen
router.get('/:id', auth, async (req, res) => {
    try {
        const [rows] = await db.query('SELECT * FROM canteens WHERE id = ?', [req.params.id]);
        if (!rows.length) return res.status(404).json({ success: false, message: 'Canteen not found.' });
        res.json({ success: true, data: rows[0] });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST create canteen
router.post('/', auth, async (req, res) => {
    try {
        const { name, college, address } = req.body;
        if (!name || !college) return res.status(400).json({ success: false, message: 'Name and college are required.' });
        const [result] = await db.query(
            'INSERT INTO canteens (name, college, address) VALUES (?, ?, ?)',
            [name, college, address || '']
        );
        res.json({ success: true, message: 'Canteen added.', id: result.insertId });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// PUT update canteen
router.put('/:id', auth, async (req, res) => {
    try {
        const { name, college, address } = req.body;
        await db.query(
            'UPDATE canteens SET name=?, college=?, address=? WHERE id=?',
            [name, college, address, req.params.id]
        );
        res.json({ success: true, message: 'Canteen updated.' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// DELETE canteen
router.delete('/:id', auth, async (req, res) => {
    try {
        await db.query('DELETE FROM canteens WHERE id=?', [req.params.id]);
        res.json({ success: true, message: 'Canteen deleted.' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;
