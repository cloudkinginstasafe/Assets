const db = require('../config/db');
const { createAuditLog } = require('../middleware/auth');

let repairCounter = 1;

const generateRepairNumber = async () => {
  const [[row]] = await db.query('SELECT COUNT(*) AS cnt FROM repairs');
  const year = new Date().getFullYear();
  return `REP-${year}-${String(row.cnt + 1).padStart(3, '0')}`;
};

const getRepairs = async (req, res) => {
  try {
    const { status, page = 1, limit = 20 } = req.query;
    const offset = (page - 1) * limit;

    let where = '1=1';
    let params = [];
    if (status) { where += ' AND r.status = ?'; params.push(status); }

    const [rows] = await db.query(`
      SELECT r.*, a.asset_tag, a.name AS asset_name, a.brand, a.model,
        v.name AS vendor_name, su.name AS created_by_name
      FROM repairs r
      JOIN assets a ON r.asset_id = a.id
      LEFT JOIN vendors v ON r.vendor_id = v.id
      LEFT JOIN system_users su ON r.created_by = su.id
      WHERE ${where}
      ORDER BY r.created_at DESC
      LIMIT ? OFFSET ?
    `, [...params, parseInt(limit), parseInt(offset)]);

    const [[{ total }]] = await db.query(
      `SELECT COUNT(*) AS total FROM repairs r WHERE ${where}`, params
    );

    res.json({ success: true, data: rows, total });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
};

const createRepair = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const { asset_id, issue_description, vendor_id, sent_date, expected_return_date,
      estimated_cost, warranty_claimed } = req.body;

    const [[asset]] = await conn.query('SELECT * FROM assets WHERE id = ?', [asset_id]);
    if (!asset) throw new Error('Asset not found');

    const repair_number = await generateRepairNumber();

    const [result] = await conn.query(`
      INSERT INTO repairs (repair_number, asset_id, issue_description, vendor_id, sent_date,
        expected_return_date, estimated_cost, warranty_claimed, status, created_by)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, 'open', ?)
    `, [repair_number, asset_id, issue_description, vendor_id || null, sent_date || null,
      expected_return_date || null, estimated_cost || null, warranty_claimed ? 1 : 0, req.user.id]);

    await conn.query('UPDATE assets SET status = ? WHERE id = ?', ['under_repair', asset_id]);

    await conn.query(`
      INSERT INTO asset_lifecycle (asset_id, event_type, description, performed_by)
      VALUES (?, 'repair_sent', ?, ?)
    `, [asset_id, `Sent for repair: ${issue_description}. Repair #${repair_number}`, req.user.id]);

    await conn.commit();

    await createAuditLog(req.user.id, req.user.name, 'repair', 'repairs', result.insertId,
      `Repair ${repair_number} created for asset ${asset.asset_tag}`, null, req.body, req.ip);

    res.status(201).json({ success: true, message: 'Repair logged successfully', id: result.insertId, repair_number });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

const updateRepair = async (req, res) => {
  const conn = await db.getConnection();
  try {
    await conn.beginTransaction();

    const { status, actual_cost, actual_return_date, resolution_notes } = req.body;
    const [[repair]] = await conn.query('SELECT r.*, a.asset_tag FROM repairs r JOIN assets a ON r.asset_id = a.id WHERE r.id = ?', [req.params.id]);
    if (!repair) throw new Error('Repair not found');

    await conn.query(`
      UPDATE repairs SET status = ?, actual_cost = ?, actual_return_date = ?, resolution_notes = ?
      WHERE id = ?
    `, [status, actual_cost || null, actual_return_date || null, resolution_notes, req.params.id]);

    if (status === 'completed') {
      await conn.query('UPDATE assets SET status = ? WHERE id = ?', ['available', repair.asset_id]);
      await conn.query(`
        INSERT INTO asset_lifecycle (asset_id, event_type, description, performed_by)
        VALUES (?, 'repair_completed', ?, ?)
      `, [repair.asset_id, `Repair completed. Cost: ₹${actual_cost || 0}. ${resolution_notes || ''}`, req.user.id]);
    }

    await conn.commit();

    await createAuditLog(req.user.id, req.user.name, 'repair', 'repairs', req.params.id,
      `Repair ${repair.repair_number} updated to ${status}`, null, req.body, req.ip);

    res.json({ success: true, message: 'Repair updated successfully' });
  } catch (err) {
    await conn.rollback();
    res.status(400).json({ success: false, message: err.message });
  } finally {
    conn.release();
  }
};

module.exports = { getRepairs, createRepair, updateRepair };
