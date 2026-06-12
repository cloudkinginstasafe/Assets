const mysql = require('mysql2/promise');
const fs = require('fs');
const path = require('path');
require('dotenv').config();

async function setupDatabase() {
  let conn;
  try {
    conn = await mysql.createConnection({
      host: process.env.DB_HOST || 'localhost',
      port: process.env.DB_PORT || 3306,
      user: process.env.DB_USER || 'root',
      password: process.env.DB_PASSWORD || '',
      multipleStatements: true,
    });

    const sql = fs.readFileSync(path.join(__dirname, 'schema.sql'), 'utf8');
    await conn.query(sql);
    console.log('✅ Database setup complete! Tables created and seed data inserted.');
    console.log('\nDefault login credentials:');
    console.log('  Super Admin  : admin@itams.com    / Admin@123');
    console.log('  IT Admin     : itadmin@itams.com  / Admin@123');
    console.log('  Asset Manager: assetmgr@itams.com / Admin@123');
  } catch (err) {
    console.error('❌ Database setup failed:', err.message);
  } finally {
    if (conn) await conn.end();
    process.exit();
  }
}

setupDatabase();
