const db = require('../config/db');
const { createAuditLog } = require('../middleware/auth');

// GET all assets with filters
const getAssets = async (req, res) => {
  try {
    const { search, status, category_id, department_id, ownership_type, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let where = ['1=1'];
    let params = [];

    if (search) {
      where.push('(a.asset_tag LIKE ? OR a.name LIKE ? OR a.serial_number LIKE ? OR a.brand LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s, s);
    }
    if (status) { where.push('a.status = ?'); params.push(status); }
    if (category_id) { where.push('a.category_id = ?'); params.push(category_id); }
    if (department_id) { where.push('a.department_id = ?'); params.push(department_id); }
    if (ownership_type) { where.push('a.ownership_type = ?'); params.push(ownership_type); }

    const whereClause = where.join(' AND ');

    const [assets] = await db.query(`
      SELECT a.*,
        ac.name AS category_name,
        d.name AS department_name,
        l.name AS location_name,
        v.name AS vendor_name,
        du.name AS assigned_user_name,
        du.employee_code AS assigned_user_code
      FROM assets a
      LEFT JOIN asset_categories ac ON a.category_id = ac.id
      LEFT JOIN departments d ON a.department_id = d.id
      LEFT JOIN locations l ON a.location_id = l.id
      LEFT JOIN vendors v ON a.vendor_id = v.id
      LEFT JOIN device_users du ON a.assigned_to = du.id
      WHERE ${whereClause}
      ORDER BY a.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, parseInt(limit), parseInt(offset)]);

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM assets a WHERE ${whereClause}`,
      params
    );

    res.json({ success: true, data: assets, total, page: parseInt(page), limit: parseInt(limit) });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// GET single asset with full details
const getAsset = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT a.*,
        ac.name AS category_name,
        d.name AS department_name,
        l.name AS location_name,
        v.name AS vendor_name,
        rv.name AS rental_vendor_name,
        du.name AS assigned_user_name,
        du.employee_code AS assigned_user_code,
        du.email AS assigned_user_email
      FROM assets a
      LEFT JOIN asset_categories ac ON a.category_id = ac.id
      LEFT JOIN departments d ON a.department_id = d.id
      LEFT JOIN locations l ON a.location_id = l.id
      LEFT JOIN vendors v ON a.vendor_id = v.id
      LEFT JOIN vendors rv ON a.rental_vendor_id = rv.id
      LEFT JOIN device_users du ON a.assigned_to = du.id
      WHERE a.id = ?
    `, [req.params.id]);

    if (!rows.length) return res.status(404).json({ success: false, message: 'Asset not found' });

    // Get lifecycle
    const [lifecycle] = await db.query(`
      SELECT al.*, su.name AS performed_by_name
      FROM asset_lifecycle al
      LEFT JOIN system_users su ON al.performed_by = su.id
      WHERE al.asset_id = ?
      ORDER BY al.event_date DESC
    `, [req.params.id]);

    res.json({ success: true, data: { ...rows[0], lifecycle } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

// CREATE asset
const createAsset = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const {
      asset_tag, name, category_id, brand, model, serial_number, ownership_type,
      purchase_date, vendor_id, purchase_cost, invoice_number,
      department_id, location_id, notes,
      warranty_start, warranty_end, warranty_provider, warranty_contact,
      rental_vendor_id, rental_start, rental_end, rental_amount, rental_deposit,
      billing_frequency, renewal_due_date, agreement_number
    } = req.body;

    // Check duplicate tag
    const [existing] = await conn.query('SELECT id FROM assets WHERE asset_tag = ?', [asset_tag]);
    if (existing.length) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'Asset tag already exists' });
    }

    const [result] = await conn.query(`
      INSERT INTO assets (
        asset_tag, name, category_id, brand, model, serial_number, ownership_type,
        purchase_date, vendor_id, purchase_cost, invoice_number,
        department_id, location_id, notes,
        warranty_start, warranty_end, warranty_provider, warranty_contact,
        rental_vendor_id, rental_start, rental_end, rental_amount, rental_deposit,
        billing_frequency, renewal_due_date, agreement_number
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `, [
      asset_tag, name, category_id || null, brand, model, serial_number, ownership_type || 'owned',
      purchase_date || null, vendor_id || null, purchase_cost || null, invoice_number,
      department_id || null, location_id || null, notes,
      warranty_start || null, warranty_end || null, warranty_provider, warranty_contact,
      rental_vendor_id || null, rental_start || null, rental_end || null, rental_amount || null, rental_deposit || null,
      billing_frequency || null, renewal_due_date || null, agreement_number
    ]);

    // Lifecycle entry
    await conn.query(`
      INSERT INTO asset_lifecycle (asset_id, event_type, description, performed_by)
      VALUES (?, 'created', ?, ?)
    `, [result.insertId, `Asset ${asset_tag} created — ${name}`, req.user.id]);

    await conn.commit();

    await createAuditLog(req.user.id, req.user.name, 'create', 'assets', result.insertId,
      `Created asset ${asset_tag} — ${name}`, null, req.body, req.ip);

    res.status(201).json({ success: true, message: 'Asset created successfully', id: result.insertId });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

// UPDATE asset
const updateAsset = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const [old] = await conn.query('SELECT * FROM assets WHERE id = ?', [req.params.id]);
    if (!old.length) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Asset not found' });
    }

    const fields = [
      'name', 'category_id', 'brand', 'model', 'serial_number',
      'purchase_date', 'vendor_id', 'purchase_cost', 'invoice_number',
      'department_id', 'location_id', 'notes',
      'warranty_start', 'warranty_end', 'warranty_provider', 'warranty_contact',
      'rental_vendor_id', 'rental_start', 'rental_end', 'rental_amount',
      'rental_deposit', 'billing_frequency', 'renewal_due_date', 'agreement_number'
    ];

    const updates = fields.filter(f => req.body[f] !== undefined);
    if (!updates.length) {
      await conn.rollback();
      return res.status(400).json({ success: false, message: 'No fields to update' });
    }

    const setClause = updates.map(f => `${f} = ?`).join(', ');
    const values = updates.map(f => req.body[f] || null);

    await conn.query(`UPDATE assets SET ${setClause} WHERE id = ?`, [...values, req.params.id]);

    await conn.query(`
      INSERT INTO asset_lifecycle (asset_id, event_type, description, performed_by)
      VALUES (?, 'updated', 'Asset details updated', ?)
    `, [req.params.id, req.user.id]);

    await conn.commit();

    await createAuditLog(req.user.id, req.user.name, 'update', 'assets', req.params.id,
      `Updated asset ${old[0].asset_tag}`, old[0], req.body, req.ip);

    res.json({ success: true, message: 'Asset updated successfully' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

// DELETE / Retire asset
const deleteAsset = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const [rows] = await conn.query('SELECT * FROM assets WHERE id = ?', [req.params.id]);
    if (!rows.length) {
      await conn.rollback();
      return res.status(404).json({ success: false, message: 'Asset not found' });
    }
    await conn.query('UPDATE assets SET status = ? WHERE id = ?', ['retired', req.params.id]);
    await conn.query(`
      INSERT INTO asset_lifecycle (asset_id, event_type, description, performed_by)
      VALUES (?, 'retired', 'Asset retired from service', ?)
    `, [req.params.id, req.user.id]);
    await conn.commit();
    await createAuditLog(req.user.id, req.user.name, 'delete', 'assets', req.params.id,
      `Retired asset ${rows[0].asset_tag}`, rows[0], null, req.ip);
    res.json({ success: true, message: 'Asset retired successfully' });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

// Dashboard stats
const getDashboardStats = async (req, res) => {
  try {
    const [[stats]] = await db.query(`
      SELECT
        COUNT(*) AS total,
        SUM(status = 'assigned') AS assigned,
        SUM(status = 'available') AS available,
        SUM(status = 'under_repair') AS under_repair,
        SUM(status = 'retired') AS retired,
        SUM(ownership_type = 'rental') AS rental,
        SUM(ownership_type = 'owned') AS owned,
        SUM(warranty_end < CURDATE()) AS expired_warranty,
        SUM(warranty_end BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 30 DAY)) AS expiring_30d,
        SUM(warranty_end BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 60 DAY)) AS expiring_60d,
        SUM(warranty_end BETWEEN CURDATE() AND DATE_ADD(CURDATE(), INTERVAL 90 DAY)) AS expiring_90d
      FROM assets WHERE status != 'retired' OR status IS NULL
    `);

    const [byCategory] = await db.query(`
      SELECT ac.name, COUNT(a.id) AS count
      FROM assets a
      LEFT JOIN asset_categories ac ON a.category_id = ac.id
      GROUP BY ac.id, ac.name ORDER BY count DESC LIMIT 8
    `);

    const [byDepartment] = await db.query(`
      SELECT d.name, COUNT(a.id) AS count
      FROM assets a
      LEFT JOIN departments d ON a.department_id = d.id
      GROUP BY d.id, d.name ORDER BY count DESC
    `);

    const [byStatus] = await db.query(`
      SELECT status, COUNT(*) AS count FROM assets GROUP BY status
    `);

    const [recentActivity] = await db.query(`
      SELECT al.*, a.asset_tag, a.name AS asset_name, su.name AS by_name
      FROM asset_lifecycle al
      LEFT JOIN assets a ON al.asset_id = a.id
      LEFT JOIN system_users su ON al.performed_by = su.id
      ORDER BY al.event_date DESC LIMIT 10
    `);

    const [openRepairs] = await db.query(
      `SELECT COUNT(*) AS count FROM repairs WHERE status IN ('open','in_progress')`
    );

    const [notifications] = await db.query(
      `SELECT * FROM notifications WHERE is_read = 0 ORDER BY created_at DESC LIMIT 10`
    );

    res.json({
      success: true,
      data: {
        stats,
        byCategory,
        byDepartment,
        byStatus,
        recentActivity,
        openRepairs: openRepairs[0].count,
        notifications
      }
    });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

module.exports = { getAssets, getAsset, createAsset, updateAsset, deleteAsset, getDashboardStats };
