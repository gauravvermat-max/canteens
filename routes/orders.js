const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

// GET orders (filtered by canteen/date)
router.get('/', auth, async (req, res) => {
    try {
        let query = `SELECT o.*, c.name AS canteen_name,
                     COALESCE(p.name,'Walk-in') AS person_name, p.type AS person_type
                     FROM orders o JOIN canteens c ON o.canteen_id=c.id
                     LEFT JOIN people p ON o.person_id=p.id WHERE o.status='completed'`;
        const params = [];
        if (req.query.canteen_id) { query += ' AND o.canteen_id=?'; params.push(req.query.canteen_id); }
        if (req.query.date) { query += ' AND DATE(o.created_at)=?'; params.push(req.query.date); }
        query += ' ORDER BY o.created_at DESC LIMIT 100';
        const [rows] = await db.query(query, params);
        res.json({ success: true, data: rows });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// GET single order with items
router.get('/:id', auth, async (req, res) => {
    try {
        const [order] = await db.query(
            `SELECT o.*, c.name AS canteen_name, COALESCE(p.name,'Walk-in') AS person_name
             FROM orders o JOIN canteens c ON o.canteen_id=c.id
             LEFT JOIN people p ON o.person_id=p.id WHERE o.id=?`,
            [req.params.id]
        );
        if (!order.length) return res.status(404).json({ success: false, message: 'Order not found.' });
        const [items] = await db.query('SELECT * FROM order_items WHERE order_id=?', [req.params.id]);
        res.json({ success: true, data: { ...order[0], items } });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// POST create order (billing)
router.post('/', auth, async (req, res) => {
    const conn = await db.getConnection();
    try {
        await conn.beginTransaction();
        const { canteen_id, person_id, items, payment_type } = req.body;

        if (!canteen_id || !items || !items.length) {
            await conn.rollback();
            conn.release();
            return res.status(400).json({ success: false, message: 'Canteen and items are required.' });
        }

        // If due payment, validate person and credit limit
        if (payment_type === 'due') {
            if (!person_id) {
                await conn.rollback();
                conn.release();
                return res.status(400).json({ success: false, message: 'Person required for due payment.' });
            }
            const [person] = await conn.query('SELECT * FROM people WHERE id=?', [person_id]);
            if (!person.length) {
                await conn.rollback();
                conn.release();
                return res.status(400).json({ success: false, message: 'Person not found.' });
            }
            const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);
            const newDue = parseFloat(person[0].total_due) + subtotal;
            if (newDue > parseFloat(person[0].credit_limit)) {
                await conn.rollback();
                conn.release();
                return res.status(400).json({
                    success: false,
                    message: `Credit limit exceeded. Current due: ₹${person[0].total_due}, Limit: ₹${person[0].credit_limit}`
                });
            }
        }

        const subtotal = items.reduce((sum, i) => sum + i.price * i.quantity, 0);

        // Insert order
        const [orderResult] = await conn.query(
            'INSERT INTO orders (canteen_id, person_id, subtotal, payment_type) VALUES (?, ?, ?, ?)',
            [canteen_id, person_id || null, subtotal, payment_type || 'cash']
        );
        const orderId = orderResult.insertId;

        // Insert order items
        for (const item of items) {
            await conn.query(
                'INSERT INTO order_items (order_id, menu_item_id, item_name, quantity, price) VALUES (?, ?, ?, ?, ?)',
                [orderId, item.menu_item_id || null, item.name, item.quantity, item.price]
            );
        }

        // If due, create due transaction and update person's total_due
        if (payment_type === 'due' && person_id) {
            await conn.query(
                'INSERT INTO due_transactions (person_id, order_id, amount, paid_amount, remaining, status) VALUES (?, ?, ?, 0, ?, "pending")',
                [person_id, orderId, subtotal, subtotal]
            );
            await conn.query(
                'UPDATE people SET total_due = total_due + ? WHERE id=?',
                [subtotal, person_id]
            );
        }

        await conn.commit();
        conn.release();
        res.json({ success: true, message: 'Order placed successfully.', order_id: orderId, total: subtotal });
    } catch (err) {
        await conn.rollback();
        conn.release();
        res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;
