const db = require('../config/db');
const { createAuditLog } = require('../middleware/auth');

const getAssignments = async (req, res) => {
  try {
    const { status = 'active', page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    const [rows] = await db.query(`
      SELECT asn.*,
        a.asset_tag, a.name AS asset_name, a.brand, a.model,
        ac.name AS category_name,
        du.name AS user_name, du.employee_code, du.designation,
        d.name AS department_name
      FROM assignments asn
      JOIN assets a ON asn.asset_id = a.id
      LEFT JOIN asset_categories ac ON a.category_id = ac.id
      JOIN device_users du ON asn.user_id = du.id
      LEFT JOIN departments d ON du.department_id = d.id
      WHERE asn.status = ?
      ORDER BY asn.assigned_date DESC
      LIMIT ? OFFSET ?
    `, [status, parseInt(limit), parseInt(offset)]);

    const [[{ total }]] = await db.query(
      'SELECT COUNT(*) AS total FROM assignments WHERE status = ?', [status]
    );

    res.json({ success: true, data: rows, total });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const assignAsset = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const { asset_id, user_id, assigned_date, condition_at_issue, notes } = req.body;

    // Check asset availability
    const [[asset]] = await conn.query('SELECT * FROM assets WHERE id = ?', [asset_id]);
    if (!asset) throw new Error('Asset not found');
    if (asset.status === 'assigned') throw new Error('Asset is already assigned');
    if (asset.status === 'under_repair') throw new Error('Asset is currently under repair');
    if (asset.status === 'retired') throw new Error('Asset is retired');

    // Create assignment
    const [result] = await conn.query(`
      INSERT INTO assignments (asset_id, user_id, assigned_by, assigned_date, condition_at_issue, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [asset_id, user_id, req.user.id, assigned_date, condition_at_issue || 'good', notes]);

    // Update asset status and assigned_to
    await conn.query(
      'UPDATE assets SET status = ?, assigned_to = ? WHERE id = ?',
      ['assigned', user_id, asset_id]
    );

    // Get user details for lifecycle
    const [[user]] = await conn.query('SELECT name, employee_code FROM device_users WHERE id = ?', [user_id]);

    // Lifecycle entry
    await conn.query(`
      INSERT INTO asset_lifecycle (asset_id, event_type, description, performed_by)
      VALUES (?, 'assigned', ?, ?)
    `, [asset_id, `Assigned to ${user.name} (${user.employee_code})`, req.user.id]);

    await conn.commit();

    await createAuditLog(req.user.id, req.user.name, 'assign', 'assignments', result.insertId,
      `Asset ${asset.asset_tag} assigned to ${user.name}`, null, req.body, req.ip);

    res.status(201).json({ success: true, message: 'Asset assigned successfully', id: result.insertId });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

const returnAsset = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const { assignment_id, returned_date, condition_at_return, notes } = req.body;

    const [[assignment]] = await conn.query(
      'SELECT asn.*, a.asset_tag, du.name AS user_name FROM assignments asn JOIN assets a ON asn.asset_id = a.id JOIN device_users du ON asn.user_id = du.id WHERE asn.id = ? AND asn.status = ?',
      [assignment_id, 'active']
    );
    if (!assignment) throw new Error('Active assignment not found');

    await conn.query(`
      UPDATE assignments SET status = 'returned', returned_date = ?, condition_at_return = ?, notes = ?
      WHERE id = ?
    `, [returned_date, condition_at_return, notes, assignment_id]);

    await conn.query(
      'UPDATE assets SET status = ?, assigned_to = NULL WHERE id = ?',
      ['available', assignment.asset_id]
    );

    await conn.query(`
      INSERT INTO asset_lifecycle (asset_id, event_type, description, performed_by)
      VALUES (?, 'returned', ?, ?)
    `, [assignment.asset_id, `Returned by ${assignment.user_name}. Condition: ${condition_at_return}`, req.user.id]);

    await conn.commit();

    await createAuditLog(req.user.id, req.user.name, 'return', 'assignments', assignment_id,
      `Asset ${assignment.asset_tag} returned by ${assignment.user_name}`, null, req.body, req.ip);

    res.json({ success: true, message: 'Asset returned successfully' });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

const reassignAsset = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();
    const { assignment_id, new_user_id, assigned_date, condition_at_issue, notes } = req.body;

    // Return current assignment
    const [[current]] = await conn.query(
      'SELECT asn.*, a.asset_tag, du.name AS user_name FROM assignments asn JOIN assets a ON asn.asset_id = a.id JOIN device_users du ON asn.user_id = du.id WHERE asn.id = ? AND asn.status = ?',
      [assignment_id, 'active']
    );
    if (!current) throw new Error('Active assignment not found');

    await conn.query(
      `UPDATE assignments SET status = 'returned', returned_date = ? WHERE id = ?`,
      [assigned_date, assignment_id]
    );

    // New assignment
    const [result] = await conn.query(`
      INSERT INTO assignments (asset_id, user_id, assigned_by, assigned_date, condition_at_issue, notes)
      VALUES (?, ?, ?, ?, ?, ?)
    `, [current.asset_id, new_user_id, req.user.id, assigned_date, condition_at_issue || 'good', notes]);

    const [[newUser]] = await conn.query('SELECT name, employee_code FROM device_users WHERE id = ?', [new_user_id]);
    await conn.query('UPDATE assets SET assigned_to = ? WHERE id = ?', [new_user_id, current.asset_id]);

    await conn.query(`
      INSERT INTO asset_lifecycle (asset_id, event_type, description, performed_by)
      VALUES (?, 'reassigned', ?, ?)
    `, [current.asset_id, `Reassigned from ${current.user_name} to ${newUser.name}`, req.user.id]);

    await conn.commit();
    res.json({ success: true, message: 'Asset reassigned successfully', id: result.insertId });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

module.exports = { getAssignments, assignAsset, returnAsset, reassignAsset };
