const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

// GET all due transactions with person info
router.get('/', auth, async (req, res) => {
    try {
        let query = `SELECT dt.*, p.name AS person_name, p.type AS person_type,
                     p.contact, p.department, c.name AS canteen_name,
                     o.created_at AS order_date
                     FROM due_transactions dt
                     JOIN people p ON dt.person_id=p.id
                     JOIN canteens c ON p.canteen_id=c.id
                     LEFT JOIN orders o ON dt.order_id=o.id WHERE 1=1`;
        const params = [];
        if (req.query.status) { query += ' AND dt.status=?'; params.push(req.query.status); }
        if (req.query.canteen_id) { query += ' AND c.id=?'; params.push(req.query.canteen_id); }
        if (req.query.person_id) { query += ' AND dt.person_id=?'; params.push(req.query.person_id); }
        if (req.query.search) {
            query += ' AND (p.name LIKE ? OR p.contact LIKE ?)';
            const s = `%${req.query.search}%`;
            params.push(s, s);
        }
        query += ' ORDER BY dt.created_at DESC';
        const [rows] = await db.query(query, params);
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// GET due summary per person
router.get('/summary', auth, async (req, res) => {
    try {
        let query = `SELECT p.id, p.name, p.type, p.contact, p.department,
                     c.name AS canteen_name, p.total_due, p.credit_limit,
                     COUNT(CASE WHEN dt.status != 'paid' THEN 1 END) AS pending_count
                     FROM people p
                     JOIN canteens c ON p.canteen_id=c.id
                     LEFT JOIN due_transactions dt ON p.id=dt.person_id
                     WHERE p.total_due > 0`;
        const params = [];
        if (req.query.canteen_id) { query += ' AND c.id=?'; params.push(req.query.canteen_id); }
        query += ' GROUP BY p.id ORDER BY p.total_due DESC';
        const [rows] = await db.query(query, params);
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST record a payment against a due
router.post('/:id/pay', auth, async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const { pay_amount, notes } = req.body;
        const [due] = await conn.query('SELECT * FROM due_transactions WHERE id=?', [req.params.id]);
        if (!due.length) {
            await conn.rollback(); conn.release();
            return res.status(404).json({ success: false, message: 'Due transaction not found.' });
        }
        const d = due[0];
        if (d.status === 'paid') {
            await conn.rollback(); conn.release();
            return res.status(400).json({ success: false, message: 'Already fully paid.' });
        }

        const paying = parseFloat(pay_amount);
        const newPaid = parseFloat(d.paid_amount) + paying;
        const newRemaining = parseFloat(d.amount) - newPaid;
        const newStatus = newRemaining <= 0 ? 'paid' : 'partial';
        const paidDate = newStatus === 'paid' ? new Date().toISOString().split('T')[0] : null;

        await conn.query(
            'UPDATE due_transactions SET paid_amount=?, remaining=?, status=?, notes=?, paid_date=? WHERE id=?',
            [newPaid, Math.max(0, newRemaining), newStatus, notes || d.notes, paidDate, req.params.id]
        );

        // Update person's total_due
        await conn.query(
            'UPDATE people SET total_due = GREATEST(0, total_due - ?) WHERE id=?',
            [paying, d.person_id]
        );

        await conn.commit();
        conn.release();
        res.json({ success: true, message: `Payment of ₹${paying} recorded. Status: ${newStatus}` });
    } catch (err) {
        await conn.rollback(); conn.release();
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST pay all dues for a person
router.post('/person/:personId/payall', auth, async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const today = new Date().toISOString().split('T')[0];
        await conn.query(
            `UPDATE due_transactions SET paid_amount=amount, remaining=0, status='paid', paid_date=?
             WHERE person_id=? AND status != 'paid'`,
            [today, req.params.personId]
        );
        await conn.query('UPDATE people SET total_due=0 WHERE id=?', [req.params.personId]);
        await conn.commit(); conn.release();
        res.json({ success: true, message: 'All dues cleared.' });
    } catch (err) {
        await conn.rollback(); conn.release();
        res.status(500).json({ success: false, message: err.message });
    }
});

// DELETE due transaction
router.delete('/:id', auth, async (req, res) => {
    try {
        const [due] = await db.query('SELECT * FROM due_transactions WHERE id=?', [req.params.id]);
        if (!due.length) return res.status(404).json({ success: false, message: 'Not found.' });
        const d = due[0];
        if (d.status !== 'paid') {
            await db.query('UPDATE people SET total_due = GREATEST(0, total_due - ?) WHERE id=?', [d.remaining, d.person_id]);
        }
        await db.query('DELETE FROM due_transactions WHERE id=?', [req.params.id]);
        res.json({ success: true, message: 'Due deleted.' });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;
