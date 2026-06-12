const db = require('../config/db');
const { createAuditLog } = require('../middleware/auth');

// ========== DEPARTMENTS ==========
const getDepartments = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT d.*, COUNT(a.id) AS asset_count
      FROM departments d
      LEFT JOIN assets a ON a.department_id = d.id
      GROUP BY d.id ORDER BY d.name
    `);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const createDepartment = async (req, res) => {
  try {
    const { name, description, head_name } = req.body;
    const [r] = await db.query('INSERT INTO departments (name, description, head_name) VALUES (?,?,?)', [name, description, head_name]);
    await createAuditLog(req.user.id, req.user.name, 'create', 'departments', r.insertId, `Created department: ${name}`, null, req.body, req.ip);
    res.status(201).json({ success: true, message: 'Department created', id: r.insertId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const updateDepartment = async (req, res) => {
  try {
    const { name, description, head_name } = req.body;
    await db.query('UPDATE departments SET name=?, description=?, head_name=? WHERE id=?', [name, description, head_name, req.params.id]);
    res.json({ success: true, message: 'Department updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const deleteDepartment = async (req, res) => {
  try {
    await db.query('DELETE FROM departments WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Department deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// ========== LOCATIONS ==========
const getLocations = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT l.*, COUNT(a.id) AS asset_count FROM locations l LEFT JOIN assets a ON a.location_id = l.id GROUP BY l.id ORDER BY l.name');
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const createLocation = async (req, res) => {
  try {
    const { name, address, city } = req.body;
    const [r] = await db.query('INSERT INTO locations (name, address, city) VALUES (?,?,?)', [name, address, city]);
    res.status(201).json({ success: true, message: 'Location created', id: r.insertId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const updateLocation = async (req, res) => {
  try {
    const { name, address, city } = req.body;
    await db.query('UPDATE locations SET name=?, address=?, city=? WHERE id=?', [name, address, city, req.params.id]);
    res.json({ success: true, message: 'Location updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// ========== ASSET CATEGORIES ==========
const getCategories = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT ac.*, COUNT(a.id) AS asset_count
      FROM asset_categories ac LEFT JOIN assets a ON a.category_id = ac.id
      GROUP BY ac.id ORDER BY ac.name
    `);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const createCategory = async (req, res) => {
  try {
    const { name, description, depreciation_rate, useful_life_years } = req.body;
    const [r] = await db.query('INSERT INTO asset_categories (name, description, depreciation_rate, useful_life_years) VALUES (?,?,?,?)',
      [name, description, depreciation_rate || 20, useful_life_years || 5]);
    res.status(201).json({ success: true, message: 'Category created', id: r.insertId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const updateCategory = async (req, res) => {
  try {
    const { name, description, depreciation_rate, useful_life_years } = req.body;
    await db.query('UPDATE asset_categories SET name=?, description=?, depreciation_rate=?, useful_life_years=? WHERE id=?',
      [name, description, depreciation_rate, useful_life_years, req.params.id]);
    res.json({ success: true, message: 'Category updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// ========== VENDORS ==========
const getVendors = async (req, res) => {
  try {
    const { type } = req.query;
    let q = 'SELECT v.*, COUNT(a.id) AS asset_count FROM vendors v LEFT JOIN assets a ON a.vendor_id = v.id WHERE v.is_active = 1';
    const params = [];
    if (type) { q += ' AND v.type = ?'; params.push(type); }
    q += ' GROUP BY v.id ORDER BY v.name';
    const [rows] = await db.query(q, params);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const getVendor = async (req, res) => {
  try {
    const [[vendor]] = await db.query('SELECT * FROM vendors WHERE id = ?', [req.params.id]);
    if (!vendor) return res.status(404).json({ success: false, message: 'Vendor not found' });
    const [assets] = await db.query('SELECT asset_tag, name, status FROM assets WHERE vendor_id = ?', [req.params.id]);
    res.json({ success: true, data: { ...vendor, assets } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const createVendor = async (req, res) => {
  try {
    const { name, type, contact_person, email, phone, address, city, gst_number, pan_number } = req.body;
    const [r] = await db.query(`
      INSERT INTO vendors (name, type, contact_person, email, phone, address, city, gst_number, pan_number)
      VALUES (?,?,?,?,?,?,?,?,?)
    `, [name, type, contact_person, email, phone, address, city, gst_number, pan_number]);
    await createAuditLog(req.user.id, req.user.name, 'create', 'vendors', r.insertId, `Created vendor: ${name}`, null, req.body, req.ip);
    res.status(201).json({ success: true, message: 'Vendor created', id: r.insertId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const updateVendor = async (req, res) => {
  try {
    const { name, type, contact_person, email, phone, address, city, gst_number, pan_number } = req.body;
    await db.query(`UPDATE vendors SET name=?,type=?,contact_person=?,email=?,phone=?,address=?,city=?,gst_number=?,pan_number=? WHERE id=?`,
      [name, type, contact_person, email, phone, address, city, gst_number, pan_number, req.params.id]);
    res.json({ success: true, message: 'Vendor updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const deleteVendor = async (req, res) => {
  try {
    await db.query('UPDATE vendors SET is_active = 0 WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Vendor deactivated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// ========== DEVICE USERS ==========
const getDeviceUsers = async (req, res) => {
  try {
    const { search, department_id } = req.query;
    let where = ['du.is_active = 1'];
    let params = [];
    if (search) {
      where.push('(du.name LIKE ? OR du.email LIKE ? OR du.employee_code LIKE ?)');
      const s = `%${search}%`;
      params.push(s, s, s);
    }
    if (department_id) { where.push('du.department_id = ?'); params.push(department_id); }
    const [rows] = await db.query(`
      SELECT du.*, d.name AS department_name, l.name AS location_name,
        COUNT(a.id) AS asset_count
      FROM device_users du
      LEFT JOIN departments d ON du.department_id = d.id
      LEFT JOIN locations l ON du.location_id = l.id
      LEFT JOIN assets a ON a.assigned_to = du.id
      WHERE ${where.join(' AND ')}
      GROUP BY du.id ORDER BY du.name
    `, params);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const getDeviceUser = async (req, res) => {
  try {
    const [[user]] = await db.query(`
      SELECT du.*, d.name AS department_name, l.name AS location_name
      FROM device_users du
      LEFT JOIN departments d ON du.department_id = d.id
      LEFT JOIN locations l ON du.location_id = l.id
      WHERE du.id = ?
    `, [req.params.id]);
    if (!user) return res.status(404).json({ success: false, message: 'User not found' });
    const [assets] = await db.query(`
      SELECT a.asset_tag, a.name, a.brand, a.model, a.status, ac.name AS category
      FROM assets a LEFT JOIN asset_categories ac ON a.category_id = ac.id
      WHERE a.assigned_to = ?
    `, [req.params.id]);
    res.json({ success: true, data: { ...user, assets } });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const createDeviceUser = async (req, res) => {
  try {
    const { employee_code, name, email, phone, department_id, designation, location_id } = req.body;
    const [r] = await db.query(`
      INSERT INTO device_users (employee_code, name, email, phone, department_id, designation, location_id)
      VALUES (?,?,?,?,?,?,?)
    `, [employee_code, name, email, phone, department_id || null, designation, location_id || null]);
    await createAuditLog(req.user.id, req.user.name, 'create', 'device_users', r.insertId, `Added device user: ${name}`, null, req.body, req.ip);
    res.status(201).json({ success: true, message: 'Device user created', id: r.insertId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const updateDeviceUser = async (req, res) => {
  try {
    const { name, email, phone, department_id, designation, location_id } = req.body;
    await db.query('UPDATE device_users SET name=?,email=?,phone=?,department_id=?,designation=?,location_id=? WHERE id=?',
      [name, email, phone, department_id || null, designation, location_id || null, req.params.id]);
    res.json({ success: true, message: 'Device user updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// ========== MOVEMENTS ==========
const getMovements = async (req, res) => {
  try {
    const [rows] = await db.query(`
      SELECT m.*,
        a.asset_tag, a.name AS asset_name,
        fd.name AS from_dept, td.name AS to_dept,
        fl.name AS from_loc, tl.name AS to_loc,
        fu.name AS from_user, tu.name AS to_user,
        su.name AS moved_by_name
      FROM asset_movements m
      JOIN assets a ON m.asset_id = a.id
      LEFT JOIN departments fd ON m.from_department_id = fd.id
      LEFT JOIN departments td ON m.to_department_id = td.id
      LEFT JOIN locations fl ON m.from_location_id = fl.id
      LEFT JOIN locations tl ON m.to_location_id = tl.id
      LEFT JOIN device_users fu ON m.from_user_id = fu.id
      LEFT JOIN device_users tu ON m.to_user_id = tu.id
      LEFT JOIN system_users su ON m.moved_by = su.id
      ORDER BY m.created_at DESC LIMIT 100
    `);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const createMovement = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const { asset_id, movement_type, from_department_id, to_department_id,
      from_user_id, to_user_id, from_location_id, to_location_id, reason, movement_date } = req.body;

    const [r] = await conn.query(`
      INSERT INTO asset_movements (asset_id, movement_type, from_department_id, to_department_id,
        from_user_id, to_user_id, from_location_id, to_location_id, moved_by, reason, movement_date)
      VALUES (?,?,?,?,?,?,?,?,?,?,?)
    `, [asset_id, movement_type, from_department_id || null, to_department_id || null,
      from_user_id || null, to_user_id || null, from_location_id || null, to_location_id || null,
      req.user.id, reason, movement_date]);

    // Update asset record
    const updates = {};
    if (to_department_id) updates.department_id = to_department_id;
    if (to_location_id) updates.location_id = to_location_id;

    if (Object.keys(updates).length) {
      const setClause = Object.keys(updates).map(k => `${k} = ?`).join(', ');
      await conn.query(`UPDATE assets SET ${setClause} WHERE id = ?`, [...Object.values(updates), asset_id]);
    }

    await conn.query(`
      INSERT INTO asset_lifecycle (asset_id, event_type, description, performed_by)
      VALUES (?, 'moved', ?, ?)
    `, [asset_id, `Movement: ${movement_type}. Reason: ${reason}`, req.user.id]);

    await conn.commit();
    res.status(201).json({ success: true, message: 'Movement logged', id: r.insertId });
  } catch (err) {
    await conn.rollback();
    res.status(500).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

// ========== WARRANTY ==========
const getWarrantyAlerts = async (req, res) => {
  try {
    const { days = 90 } = req.query;
    const [rows] = await db.query(`
      SELECT a.id, a.asset_tag, a.name, a.warranty_end, a.warranty_provider,
        a.warranty_contact, ac.name AS category_name,
        DATEDIFF(a.warranty_end, CURDATE()) AS days_remaining
      FROM assets a
      LEFT JOIN asset_categories ac ON a.category_id = ac.id
      WHERE a.warranty_end IS NOT NULL
        AND a.status != 'retired'
        AND a.warranty_end <= DATE_ADD(CURDATE(), INTERVAL ? DAY)
      ORDER BY a.warranty_end ASC
    `, [parseInt(days)]);
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// ========== AUDIT LOGS ==========
const getAuditLogs = async (req, res) => {
  try {
    const { action, module, from_date, to_date, page = 1, limit = 50 } = req.query;
    const offset = (page - 1) * limit;
    let where = ['1=1'];
    let params = [];
    if (action) { where.push('al.action = ?'); params.push(action); }
    if (module) { where.push('al.module = ?'); params.push(module); }
    if (from_date) { where.push('al.created_at >= ?'); params.push(from_date); }
    if (to_date) { where.push('al.created_at <= ?'); params.push(to_date + ' 23:59:59'); }
    const whereClause = where.join(' AND ');
    const [rows] = await db.query(
      `SELECT * FROM audit_logs WHERE ${whereClause} ORDER BY created_at DESC LIMIT ? OFFSET ?`,
      [...params, parseInt(limit), parseInt(offset)]
    );
    const [[{ total }]] = await db.query(`SELECT COUNT(*) AS total FROM audit_logs WHERE ${whereClause}`, params);
    res.json({ success: true, data: rows, total });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// ========== NOTIFICATIONS ==========
const getNotifications = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT * FROM notifications WHERE is_read = 0 ORDER BY created_at DESC');
    const [[{ total_unread }]] = await db.query('SELECT COUNT(*) AS total_unread FROM notifications WHERE is_read = 0');
    res.json({ success: true, data: rows, total_unread });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const markNotificationRead = async (req, res) => {
  try {
    if (req.params.id === 'all') {
      await db.query('UPDATE notifications SET is_read = 1');
    } else {
      await db.query('UPDATE notifications SET is_read = 1 WHERE id = ?', [req.params.id]);
    }
    res.json({ success: true, message: 'Notification marked as read' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

// ========== SYSTEM USERS ==========
const bcrypt = require('bcryptjs');

const getSystemUsers = async (req, res) => {
  try {
    const [rows] = await db.query('SELECT id, name, email, role, is_active, last_login, created_at FROM system_users ORDER BY name');
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const createSystemUser = async (req, res) => {
  try {
    const { name, email, password, role } = req.body;
    const hash = await bcrypt.hash(password, 10);
    const [r] = await db.query('INSERT INTO system_users (name, email, password_hash, role) VALUES (?,?,?,?)', [name, email, hash, role]);
    res.status(201).json({ success: true, message: 'System user created', id: r.insertId });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

const updateSystemUser = async (req, res) => {
  try {
    const { name, email, role, is_active } = req.body;
    await db.query('UPDATE system_users SET name=?,email=?,role=?,is_active=? WHERE id=?', [name, email, role, is_active, req.params.id]);
    res.json({ success: true, message: 'System user updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
};

module.exports = {
  getDepartments, createDepartment, updateDepartment, deleteDepartment,
  getLocations, createLocation, updateLocation,
  getCategories, createCategory, updateCategory,
  getVendors, getVendor, createVendor, updateVendor, deleteVendor,
  getDeviceUsers, getDeviceUser, createDeviceUser, updateDeviceUser,
  getMovements, createMovement,
  getWarrantyAlerts,
  getAuditLogs,
  getNotifications, markNotificationRead,
  getSystemUsers, createSystemUser, updateSystemUser
};
