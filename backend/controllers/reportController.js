const db = require('../config/db');

const assetSummaryReport = async (req, res) => {
  try {
    const [byStatus] = await db.query('SELECT status, COUNT(*) AS count FROM assets GROUP BY status');
    const [byCategory] = await db.query(`
      SELECT ac.name AS category, COUNT(a.id) AS count, SUM(a.purchase_cost) AS total_value
      FROM assets a LEFT JOIN asset_categories ac ON a.category_id = ac.id
      GROUP BY ac.id, ac.name ORDER BY count DESC
    `);
    const [byDept] = await db.query(`
      SELECT d.name AS department, COUNT(a.id) AS count
      FROM assets a LEFT JOIN departments d ON a.department_id = d.id
      GROUP BY d.id, d.name ORDER BY count DESC
    `);
    const [byOwnership] = await db.query('SELECT ownership_type, COUNT(*) AS count, SUM(purchase_cost) AS total_value FROM assets GROUP BY ownership_type');
    const [[totals]] = await db.query(`
      SELECT COUNT(*) AS total_assets, SUM(purchase_cost) AS total_value,
        AVG(purchase_cost) AS avg_value FROM assets WHERE status != 'retired'
    `);

    res.json({ success: true, data: { byStatus, byCategory, byDept, byOwnership, totals } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const assignmentReport = async (req, res) => {
  try {
    const { from_date, to_date, department_id } = req.query;
    let where = ['1=1'];
    let params = [];
    if (from_date) { where.push('asn.assigned_date >= ?'); params.push(from_date); }
    if (to_date) { where.push('asn.assigned_date <= ?'); params.push(to_date); }
    if (department_id) { where.push('du.department_id = ?'); params.push(department_id); }

    const [rows] = await db.query(`
      SELECT asn.*, a.asset_tag, a.name AS asset_name, a.brand, ac.name AS category,
        du.name AS user_name, du.employee_code, d.name AS department_name,
        DATEDIFF(IFNULL(asn.returned_date, CURDATE()), asn.assigned_date) AS days_assigned
      FROM assignments asn
      JOIN assets a ON asn.asset_id = a.id
      LEFT JOIN asset_categories ac ON a.category_id = ac.id
      JOIN device_users du ON asn.user_id = du.id
      LEFT JOIN departments d ON du.department_id = d.id
      WHERE ${where.join(' AND ')}
      ORDER BY asn.assigned_date DESC
    `, params);

    res.json({ success: true, data: rows, total: rows.length });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const repairReport = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT r.*, a.asset_tag, a.name AS asset_name, ac.name AS category,
        v.name AS vendor_name,
        DATEDIFF(IFNULL(r.actual_return_date, CURDATE()), r.sent_date) AS days_in_repair
      FROM repairs r
      JOIN assets a ON r.asset_id = a.id
      LEFT JOIN asset_categories ac ON a.category_id = ac.id
      LEFT JOIN vendors v ON r.vendor_id = v.id
      ORDER BY r.created_at DESC
    `);

    const [[totals]] = await db.query(`
      SELECT COUNT(*) AS total, SUM(actual_cost) AS total_cost,
        AVG(actual_cost) AS avg_cost,
        SUM(status = 'completed') AS completed,
        SUM(status IN ('open','in_progress')) AS active
      FROM repairs
    `);

    res.json({ success: true, data: rows, totals });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const warrantyReport = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT a.id, a.asset_tag, a.name, a.brand, a.model,
        ac.name AS category_name, d.name AS department_name,
        a.warranty_start, a.warranty_end, a.warranty_provider,
        DATEDIFF(a.warranty_end, CURDATE()) AS days_remaining,
        CASE
          WHEN a.warranty_end < CURDATE() THEN 'expired'
          WHEN a.warranty_end <= DATE_ADD(CURDATE(), INTERVAL 30 DAY) THEN 'critical'
          WHEN a.warranty_end <= DATE_ADD(CURDATE(), INTERVAL 60 DAY) THEN 'warning'
          ELSE 'active'
        END AS warranty_status
      FROM assets a
      LEFT JOIN asset_categories ac ON a.category_id = ac.id
      LEFT JOIN departments d ON a.department_id = d.id
      WHERE a.warranty_end IS NOT NULL AND a.status != 'retired'
      ORDER BY a.warranty_end ASC
    `);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const rentalRenewalReport = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT a.id, a.asset_tag, a.name, a.brand,
        v.name AS vendor_name, v.email AS vendor_email, v.phone AS vendor_phone,
        a.rental_start, a.rental_end, a.rental_amount, a.billing_frequency,
        a.renewal_due_date, a.agreement_number,
        DATEDIFF(a.renewal_due_date, CURDATE()) AS days_to_renewal
      FROM assets a
      LEFT JOIN vendors v ON a.rental_vendor_id = v.id
      WHERE a.ownership_type = 'rental' AND a.status != 'retired'
      ORDER BY a.renewal_due_date ASC
    `);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const vendorReport = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT v.*,
        COUNT(DISTINCT a.id) AS purchased_assets,
        SUM(a.purchase_cost) AS total_spend,
        COUNT(DISTINCT r.id) AS repair_count,
        SUM(r.actual_cost) AS repair_spend
      FROM vendors v
      LEFT JOIN assets a ON a.vendor_id = v.id
      LEFT JOIN repairs r ON r.vendor_id = v.id
      WHERE v.is_active = 1
      GROUP BY v.id ORDER BY total_spend DESC
    `);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

module.exports = { assetSummaryReport, assignmentReport, repairReport, warrantyReport, rentalRenewalReport, vendorReport };
