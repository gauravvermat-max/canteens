const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

// GET menu items (optionally filtered by canteen)
router.get('/', auth, async (req, res) => {
    try {
        let query = `SELECT m.*, c.name AS canteen_name FROM menu_items m
                     JOIN canteens c ON m.canteen_id = c.id`;
        const params = [];
        if (req.query.canteen_id) {
            query += ' WHERE m.canteen_id = ?';
            params.push(req.query.canteen_id);
        }
        query += ' ORDER BY m.category, m.name';
        const [rows] = await db.query(query, params);
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST create menu item
router.post('/', auth, async (req, res) => {
    try {
        const { canteen_id, name, category, price } = req.body;
        if (!canteen_id || !name || !price) {
            return res.status(400).json({ success: false, message: 'Canteen, name and price are required.' });
        }
        const [result] = await db.query(
            'INSERT INTO menu_items (canteen_id, name, category, price, available) VALUES (?, ?, ?, ?, 1)',
            [canteen_id, name, category || 'General', price]
        );
        res.json({ success: true, message: 'Menu item added.', id: result.insertId });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// PUT update menu item
router.put('/:id', auth, async (req, res) => {
    try {
        const { name, category, price, available } = req.body;
        await db.query(
            'UPDATE menu_items SET name=?, category=?, price=?, available=? WHERE id=?',
            [name, category, price, available, req.params.id]
        );
        res.json({ success: true, message: 'Menu item updated.' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// PATCH toggle availability
router.patch('/:id/toggle', auth, async (req, res) => {
    try {
        await db.query(
            'UPDATE menu_items SET available = NOT available WHERE id=?',
            [req.params.id]
        );
        res.json({ success: true, message: 'Availability toggled.' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// DELETE menu item
router.delete('/:id', auth, async (req, res) => {
    try {
        await db.query('DELETE FROM menu_items WHERE id=?', [req.params.id]);
        res.json({ success: true, message: 'Menu item deleted.' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;
