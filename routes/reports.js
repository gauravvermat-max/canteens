const express = require('express');
const router = express.Router();
const db = require('../config/db');
const auth = require('../middleware/auth');

// GET dashboard summary
router.get('/dashboard', auth, async (req, res) => {
    try {
        const [totalSales] = await db.query(
            `SELECT COALESCE(SUM(subtotal),0) AS total FROM orders WHERE status='completed' AND DATE(created_at)=CURDATE()`
        );
        const [totalDue] = await db.query(
            `SELECT COALESCE(SUM(total_due),0) AS total FROM people`
        );
        const [totalPeople] = await db.query(
            `SELECT COUNT(*) AS total, SUM(CASE WHEN type='teacher' THEN 1 ELSE 0 END) AS teachers,
             SUM(CASE WHEN type='student' THEN 1 ELSE 0 END) AS students FROM people`
        );
        const [canteenSales] = await db.query(
            `SELECT c.name, COALESCE(SUM(o.subtotal),0) AS sales
             FROM canteens c LEFT JOIN orders o ON c.id=o.canteen_id
             AND o.status='completed' AND DATE(o.created_at)=CURDATE()
             GROUP BY c.id, c.name`
        );
        const [topDefaulters] = await db.query(
            `SELECT p.name, p.type, p.contact, p.total_due, c.name AS canteen_name
             FROM people p JOIN canteens c ON p.canteen_id=c.id
             WHERE p.total_due > 0 ORDER BY p.total_due DESC LIMIT 5`
        );
        const [recentOrders] = await db.query(
            `SELECT o.id, o.subtotal, o.payment_type, o.created_at,
             c.name AS canteen_name, COALESCE(p.name,'Walk-in') AS person_name
             FROM orders o JOIN canteens c ON o.canteen_id=c.id
             LEFT JOIN people p ON o.person_id=p.id
             WHERE o.status='completed' ORDER BY o.created_at DESC LIMIT 10`
        );
        res.json({
            success: true,
            data: {
                today_sales: totalSales[0].total,
                total_due: totalDue[0].total,
                people: totalPeople[0],
                canteen_sales: canteenSales,
                top_defaulters: topDefaulters,
                recent_orders: recentOrders
            }
        });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// GET sales report
router.get('/sales', auth, async (req, res) => {
    try {
        const { canteen_id, from_date, to_date, period } = req.query;
        let dateFilter = '';
        const params = [];

        if (from_date && to_date) {
            dateFilter = 'AND DATE(o.created_at) BETWEEN ? AND ?';
            params.push(from_date, to_date);
        } else if (period === 'week') {
            dateFilter = 'AND DATE(o.created_at) >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)';
        } else if (period === 'month') {
            dateFilter = 'AND MONTH(o.created_at)=MONTH(CURDATE()) AND YEAR(o.created_at)=YEAR(CURDATE())';
        } else {
            dateFilter = 'AND DATE(o.created_at)=CURDATE()';
        }

        if (canteen_id) { dateFilter += ' AND o.canteen_id=?'; params.push(canteen_id); }

        const [daily] = await db.query(
            `SELECT DATE(o.created_at) AS date, COUNT(*) AS orders,
             SUM(o.subtotal) AS total,
             SUM(CASE WHEN o.payment_type='cash' THEN o.subtotal ELSE 0 END) AS cash_total,
             SUM(CASE WHEN o.payment_type='due' THEN o.subtotal ELSE 0 END) AS due_total
             FROM orders o WHERE o.status='completed' ${dateFilter}
             GROUP BY DATE(o.created_at) ORDER BY date DESC`,
            params
        );

        const [byCanteen] = await db.query(
            `SELECT c.name AS canteen, COUNT(o.id) AS orders, COALESCE(SUM(o.subtotal),0) AS total
             FROM canteens c LEFT JOIN orders o ON c.id=o.canteen_id AND o.status='completed' ${dateFilter.replace(/o\./g,'o.')}
             GROUP BY c.id, c.name`,
            params
        );

        const [topItems] = await db.query(
            `SELECT oi.item_name, SUM(oi.quantity) AS qty, SUM(oi.quantity*oi.price) AS revenue
             FROM order_items oi JOIN orders o ON oi.order_id=o.id
             WHERE o.status='completed' ${dateFilter}
             GROUP BY oi.item_name ORDER BY qty DESC LIMIT 10`,
            params
        );

        res.json({ success: true, data: { daily, byCanteen, topItems } });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// GET due report
router.get('/dues', auth, async (req, res) => {
    try {
        const [summary] = await db.query(
            `SELECT c.name AS canteen,
             COUNT(CASE WHEN p.total_due>0 THEN 1 END) AS people_with_due,
             COALESCE(SUM(p.total_due),0) AS total_due,
             SUM(CASE WHEN p.type='teacher' THEN p.total_due ELSE 0 END) AS teacher_due,
             SUM(CASE WHEN p.type='student' THEN p.total_due ELSE 0 END) AS student_due
             FROM canteens c LEFT JOIN people p ON c.id=p.canteen_id
             GROUP BY c.id, c.name`
        );
        const [overLimit] = await db.query(
            `SELECT p.name, p.type, p.total_due, p.credit_limit, c.name AS canteen
             FROM people p JOIN canteens c ON p.canteen_id=c.id
             WHERE p.total_due >= p.credit_limit * 0.8 AND p.total_due > 0
             ORDER BY (p.total_due/p.credit_limit) DESC`
        );
        res.json({ success: true, data: { summary, overLimit } });
    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

// ============================================================
// GET CSV Export — daily / weekly / monthly per canteen
// Query params: period (today|week|month), canteen_id, type (sales|dues|items)
// ============================================================
router.get('/export', auth, async (req, res) => {
    try {
        const { period = 'today', canteen_id, type = 'sales' } = req.query;

        // --- Build date filter ---
        let dateFilter = '';
        let periodLabel = '';
        const params = [];

        if (period === 'week') {
            dateFilter = "AND DATE(o.created_at) >= DATE_SUB(CURDATE(), INTERVAL 7 DAY)";
            periodLabel = 'Weekly';
        } else if (period === 'month') {
            dateFilter = "AND MONTH(o.created_at)=MONTH(CURDATE()) AND YEAR(o.created_at)=YEAR(CURDATE())";
            periodLabel = 'Monthly';
        } else {
            dateFilter = "AND DATE(o.created_at)=CURDATE()";
            periodLabel = 'Daily';
        }

        let canteenName = 'All_Canteens';
        if (canteen_id) {
            dateFilter += ' AND o.canteen_id=?';
            params.push(parseInt(canteen_id));
            const [cn] = await db.query('SELECT name FROM canteens WHERE id=?', [canteen_id]);
            if (cn.length) canteenName = cn[0].name.replace(/\s+/g, '_');
        }

        const today = new Date().toISOString().split('T')[0];
        let csvContent = '';
        let filename = '';

        // ---- DUES REPORT ----
        if (type === 'dues') {
            const duesParams = canteen_id ? [parseInt(canteen_id)] : [];
            const cFilter = canteen_id ? 'AND c.id=?' : '';
            const [dues] = await db.query(
                `SELECT p.name, p.type, p.department, c.name AS canteen,
                 p.contact, p.total_due, p.credit_limit,
                 COUNT(CASE WHEN dt.status!='paid' THEN 1 END) AS pending_txns
                 FROM people p
                 JOIN canteens c ON p.canteen_id=c.id
                 LEFT JOIN due_transactions dt ON dt.person_id=p.id
                 WHERE p.total_due > 0 ${cFilter}
                 GROUP BY p.id ORDER BY p.total_due DESC`,
                duesParams
            );

            csvContent  = `Dues Report — ${canteenName.replace(/_/g,' ')} — Exported: ${today}\n\n`;
            csvContent += 'Name,Type,Department,Canteen,Contact,Total Due (Rs),Credit Limit (Rs),Pending Transactions\n';
            dues.forEach(d => {
                csvContent += `"${d.name}","${d.type}","${d.department||''}","${d.canteen}","${d.contact||''}",${parseFloat(d.total_due).toFixed(2)},${parseFloat(d.credit_limit).toFixed(2)},${d.pending_txns}\n`;
            });

            if (!dues.length) csvContent += 'No pending dues.\n';
            filename = `Dues_Report_${canteenName}_${today}.csv`;

        // ---- ITEMS REPORT ----
        } else if (type === 'items') {
            const [items] = await db.query(
                `SELECT c.name AS canteen, oi.item_name,
                 SUM(oi.quantity) AS qty_sold,
                 SUM(oi.quantity * oi.price) AS revenue,
                 AVG(oi.price) AS avg_price
                 FROM order_items oi
                 JOIN orders o ON oi.order_id=o.id
                 JOIN canteens c ON o.canteen_id=c.id
                 WHERE o.status='completed' ${dateFilter}
                 GROUP BY c.id, oi.item_name ORDER BY revenue DESC`,
                params
            );

            csvContent  = `${periodLabel} Item-wise Sales — ${canteenName.replace(/_/g,' ')} — Exported: ${today}\n\n`;
            csvContent += 'Canteen,Item Name,Quantity Sold,Revenue (Rs),Avg Price (Rs)\n';
            items.forEach(i => {
                csvContent += `"${i.canteen}","${i.item_name}",${i.qty_sold},${parseFloat(i.revenue).toFixed(2)},${parseFloat(i.avg_price).toFixed(2)}\n`;
            });

            if (!items.length) csvContent += 'No sales data for this period.\n';
            filename = `${periodLabel}_Items_Report_${canteenName}_${today}.csv`;

        // ---- SALES REPORT (default) ----
        } else {
            const [rows] = await db.query(
                `SELECT DATE(o.created_at) AS date, c.name AS canteen,
                 COUNT(*) AS total_orders,
                 SUM(o.subtotal) AS total_sales,
                 SUM(CASE WHEN o.payment_type='cash' THEN o.subtotal ELSE 0 END) AS cash_collected,
                 SUM(CASE WHEN o.payment_type='due'  THEN o.subtotal ELSE 0 END) AS added_to_due,
                 COUNT(DISTINCT o.person_id) AS unique_customers
                 FROM orders o
                 JOIN canteens c ON o.canteen_id=c.id
                 WHERE o.status='completed' ${dateFilter}
                 GROUP BY DATE(o.created_at), c.id, c.name
                 ORDER BY date DESC, c.name`,
                params
            );

            const [summary] = await db.query(
                `SELECT COUNT(*) AS total_orders,
                 COALESCE(SUM(o.subtotal),0) AS total_sales,
                 COALESCE(SUM(CASE WHEN o.payment_type='cash' THEN o.subtotal ELSE 0 END),0) AS cash_total,
                 COALESCE(SUM(CASE WHEN o.payment_type='due'  THEN o.subtotal ELSE 0 END),0) AS due_total
                 FROM orders o WHERE o.status='completed' ${dateFilter}`,
                params
            );

            const s = summary[0];
            csvContent  = `${periodLabel} Sales Report — ${canteenName.replace(/_/g,' ')} — Exported: ${today}\n\n`;
            csvContent += `Summary\n`;
            csvContent += `Total Orders,${s.total_orders}\n`;
            csvContent += `Total Sales (Rs),${parseFloat(s.total_sales).toFixed(2)}\n`;
            csvContent += `Cash Collected (Rs),${parseFloat(s.cash_total).toFixed(2)}\n`;
            csvContent += `Added to Due (Rs),${parseFloat(s.due_total).toFixed(2)}\n\n`;

            csvContent += 'Date,Canteen,Total Orders,Total Sales (Rs),Cash Collected (Rs),Added to Due (Rs),Unique Customers\n';
            rows.forEach(r => {
                csvContent += `"${r.date}","${r.canteen}",${r.total_orders},${parseFloat(r.total_sales).toFixed(2)},${parseFloat(r.cash_collected).toFixed(2)},${parseFloat(r.added_to_due).toFixed(2)},${r.unique_customers}\n`;
            });

            if (!rows.length) csvContent += 'No sales data for this period.\n';
            filename = `${periodLabel}_Sales_Report_${canteenName}_${today}.csv`;
        }

        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
        res.send('\uFEFF' + csvContent); // BOM for Excel UTF-8 compatibility

    } catch (err) {
        res.status(500).json({ success: false, message: err.message });
    }
});

module.exports = router;
