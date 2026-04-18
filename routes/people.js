const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

// GET all people (optional filters)
router.get('/', auth, async (req, res) => {
    try {
        let query = `SELECT p.*, c.name AS canteen_name, c.college
                     FROM people p JOIN canteens c ON p.canteen_id = c.id WHERE 1=1`;
        const params = [];
        if (req.query.canteen_id) { query += ' AND p.canteen_id=?'; params.push(req.query.canteen_id); }
        if (req.query.type) { query += ' AND p.type=?'; params.push(req.query.type); }
        if (req.query.search) {
            query += ' AND (p.name LIKE ? OR p.department LIKE ? OR p.contact LIKE ?)';
            const s = `%${req.query.search}%`;
            params.push(s, s, s);
        }
        query += ' ORDER BY p.name';
        const [rows] = await db.query(query, params);
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// GET single person with due details
router.get('/:id', auth, async (req, res) => {
    try {
        const [person] = await db.query(
            `SELECT p.*, c.name AS canteen_name, c.college FROM people p
             JOIN canteens c ON p.canteen_id = c.id WHERE p.id=?`,
            [req.params.id]
        );
        if (!person.length) return res.status(404).json({ success: false, message: 'Person not found.' });
        const [dues] = await db.query(
            `SELECT dt.*, o.created_at AS order_date FROM due_transactions dt
             LEFT JOIN orders o ON dt.order_id = o.id
             WHERE dt.person_id=? ORDER BY dt.created_at DESC`,
            [req.params.id]
        );
        res.json({ success: true, data: { ...person[0], dues } });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST create person
router.post('/', auth, async (req, res) => {
    try {
        const { canteen_id, name, type, department, contact, credit_limit } = req.body;
        if (!canteen_id || !name || !type) {
            return res.status(400).json({ success: false, message: 'Canteen, name and type are required.' });
        }
        const [result] = await db.query(
            'INSERT INTO people (canteen_id, name, type, department, contact, credit_limit) VALUES (?, ?, ?, ?, ?, ?)',
            [canteen_id, name, type, department || '', contact || '', credit_limit || 500]
        );
        res.json({ success: true, message: 'Person added.', id: result.insertId });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// PUT update person
router.put('/:id', auth, async (req, res) => {
    try {
        const { name, type, department, contact, credit_limit, canteen_id } = req.body;
        await db.query(
            'UPDATE people SET name=?, type=?, department=?, contact=?, credit_limit=?, canteen_id=? WHERE id=?',
            [name, type, department, contact, credit_limit, canteen_id, req.params.id]
        );
        res.json({ success: true, message: 'Person updated.' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// DELETE person
router.delete('/:id', auth, async (req, res) => {
    try {
        const [person] = await db.query('SELECT total_due FROM people WHERE id=?', [req.params.id]);
        if (person.length && parseFloat(person[0].total_due) > 0) {
            return res.status(400).json({ success: false, message: 'Cannot delete person with pending dues.' });
        }
        await db.query('DELETE FROM people WHERE id=?', [req.params.id]);
        res.json({ success: true, message: 'Person deleted.' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;
