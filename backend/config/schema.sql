-- ================================================
-- IT Asset Management System - Full Database Schema
-- ================================================

CREATE DATABASE IF NOT EXISTS itams CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE itams;

-- Departments
CREATE TABLE IF NOT EXISTS departments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  head_name VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Locations
CREATE TABLE IF NOT EXISTS locations (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL,
  address TEXT,
  city VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Asset Categories
CREATE TABLE IF NOT EXISTS asset_categories (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(100) NOT NULL UNIQUE,
  description TEXT,
  depreciation_rate DECIMAL(5,2) DEFAULT 20.00,
  useful_life_years INT DEFAULT 5,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- Vendors
CREATE TABLE IF NOT EXISTS vendors (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(200) NOT NULL,
  type ENUM('purchase','rental','repair') NOT NULL,
  contact_person VARCHAR(100),
  email VARCHAR(150),
  phone VARCHAR(20),
  address TEXT,
  city VARCHAR(100),
  gst_number VARCHAR(20),
  pan_number VARCHAR(20),
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Device Users (employees)
CREATE TABLE IF NOT EXISTS device_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  employee_code VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  phone VARCHAR(20),
  department_id INT,
  designation VARCHAR(100),
  location_id INT,
  is_active TINYINT(1) DEFAULT 1,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
  FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL
);

-- Assets
CREATE TABLE IF NOT EXISTS assets (
  id INT AUTO_INCREMENT PRIMARY KEY,
  asset_tag VARCHAR(50) UNIQUE NOT NULL,
  name VARCHAR(200) NOT NULL,
  category_id INT,
  brand VARCHAR(100),
  model VARCHAR(100),
  serial_number VARCHAR(100),
  ownership_type ENUM('owned','rental') DEFAULT 'owned',
  status ENUM('available','assigned','under_repair','retired','reserved') DEFAULT 'available',
  purchase_date DATE,
  vendor_id INT,
  purchase_cost DECIMAL(12,2),
  invoice_number VARCHAR(100),
  current_value DECIMAL(12,2),
  department_id INT,
  location_id INT,
  assigned_to INT,
  notes TEXT,
  -- Warranty
  warranty_start DATE,
  warranty_end DATE,
  warranty_provider VARCHAR(150),
  warranty_contact VARCHAR(150),
  -- Rental fields
  rental_vendor_id INT,
  rental_start DATE,
  rental_end DATE,
  rental_amount DECIMAL(10,2),
  rental_deposit DECIMAL(10,2),
  billing_frequency ENUM('monthly','quarterly','annually'),
  renewal_due_date DATE,
  agreement_number VARCHAR(100),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (category_id) REFERENCES asset_categories(id) ON DELETE SET NULL,
  FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL,
  FOREIGN KEY (rental_vendor_id) REFERENCES vendors(id) ON DELETE SET NULL,
  FOREIGN KEY (department_id) REFERENCES departments(id) ON DELETE SET NULL,
  FOREIGN KEY (location_id) REFERENCES locations(id) ON DELETE SET NULL,
  FOREIGN KEY (assigned_to) REFERENCES device_users(id) ON DELETE SET NULL
);

-- Assignments
CREATE TABLE IF NOT EXISTS assignments (
  id INT AUTO_INCREMENT PRIMARY KEY,
  asset_id INT NOT NULL,
  user_id INT NOT NULL,
  assigned_by INT,
  assigned_date DATE NOT NULL,
  returned_date DATE,
  condition_at_issue ENUM('new','good','fair','poor') DEFAULT 'good',
  condition_at_return ENUM('new','good','fair','poor'),
  notes TEXT,
  status ENUM('active','returned') DEFAULT 'active',
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
  FOREIGN KEY (user_id) REFERENCES device_users(id) ON DELETE CASCADE
);

-- Repairs
CREATE TABLE IF NOT EXISTS repairs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  repair_number VARCHAR(30) UNIQUE NOT NULL,
  asset_id INT NOT NULL,
  issue_description TEXT NOT NULL,
  vendor_id INT,
  sent_date DATE,
  expected_return_date DATE,
  actual_return_date DATE,
  estimated_cost DECIMAL(10,2),
  actual_cost DECIMAL(10,2),
  warranty_claimed TINYINT(1) DEFAULT 0,
  status ENUM('open','in_progress','completed','cancelled') DEFAULT 'open',
  resolution_notes TEXT,
  created_by INT,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE,
  FOREIGN KEY (vendor_id) REFERENCES vendors(id) ON DELETE SET NULL
);

-- Asset Movements
CREATE TABLE IF NOT EXISTS asset_movements (
  id INT AUTO_INCREMENT PRIMARY KEY,
  asset_id INT NOT NULL,
  movement_type ENUM('department_transfer','user_transfer','location_transfer') NOT NULL,
  from_department_id INT,
  to_department_id INT,
  from_user_id INT,
  to_user_id INT,
  from_location_id INT,
  to_location_id INT,
  moved_by INT,
  reason TEXT,
  movement_date DATE NOT NULL,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
);

-- Asset Lifecycle Events
CREATE TABLE IF NOT EXISTS asset_lifecycle (
  id INT AUTO_INCREMENT PRIMARY KEY,
  asset_id INT NOT NULL,
  event_type ENUM('created','assigned','returned','repair_sent','repair_completed','moved','retired','updated','reserved') NOT NULL,
  description TEXT,
  performed_by INT,
  event_date TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  metadata JSON,
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
);

-- System Users (for login/auth)
CREATE TABLE IF NOT EXISTS system_users (
  id INT AUTO_INCREMENT PRIMARY KEY,
  name VARCHAR(150) NOT NULL,
  email VARCHAR(150) UNIQUE NOT NULL,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('super_admin','it_admin','asset_manager','employee','auditor') DEFAULT 'employee',
  is_active TINYINT(1) DEFAULT 1,
  last_login TIMESTAMP,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
);

-- Audit Logs
CREATE TABLE IF NOT EXISTS audit_logs (
  id INT AUTO_INCREMENT PRIMARY KEY,
  user_id INT,
  user_name VARCHAR(150),
  action ENUM('create','update','delete','assign','return','repair','transfer','login','logout') NOT NULL,
  module VARCHAR(50) NOT NULL,
  record_id INT,
  description TEXT,
  old_data JSON,
  new_data JSON,
  ip_address VARCHAR(45),
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (user_id) REFERENCES system_users(id) ON DELETE SET NULL
);

-- Notifications
CREATE TABLE IF NOT EXISTS notifications (
  id INT AUTO_INCREMENT PRIMARY KEY,
  type ENUM('warranty_expiry','rental_renewal','repair_update','asset_due') NOT NULL,
  title VARCHAR(200) NOT NULL,
  message TEXT,
  asset_id INT,
  is_read TINYINT(1) DEFAULT 0,
  created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
  FOREIGN KEY (asset_id) REFERENCES assets(id) ON DELETE CASCADE
);

-- ================================================
-- SEED DATA
-- ================================================

INSERT IGNORE INTO departments (name, description) VALUES
('Engineering', 'Software and hardware engineering team'),
('Finance', 'Accounts and financial operations'),
('Human Resources', 'HR and people management'),
('Marketing', 'Marketing and communications'),
('Sales', 'Sales and business development'),
('IT', 'Information technology and support'),
('Operations', 'Operations and logistics');

INSERT IGNORE INTO locations (name, city) VALUES
('HQ - Floor 1', 'Mumbai'),
('HQ - Floor 2', 'Mumbai'),
('Server Room A', 'Mumbai'),
('Server Room B', 'Mumbai'),
('Branch Office - Delhi', 'Delhi'),
('Data Center', 'Mumbai');

INSERT IGNORE INTO asset_categories (name, description, depreciation_rate, useful_life_years) VALUES
('Laptops', 'Portable computers', 25.00, 4),
('Desktops', 'Desktop computers and workstations', 20.00, 5),
('Monitors', 'Display screens and monitors', 20.00, 5),
('Networking', 'Routers, switches, firewalls', 15.00, 6),
('Printers', 'Printers, scanners, copiers', 20.00, 5),
('Mobile Phones', 'Smartphones and mobile devices', 33.33, 3),
('Servers', 'Physical and rack servers', 15.00, 6),
('Storage', 'NAS, SAN, external drives', 20.00, 5);

INSERT IGNORE INTO vendors (name, type, contact_person, email, phone, city, gst_number) VALUES
('Dell Technologies', 'purchase', 'Suresh Kumar', 'sales@dell.com', '+91 98765 43210', 'Bengaluru', '29AABCD1234E1Z5'),
('HP Inc.', 'purchase', 'Meera Singh', 'b2b@hp.com', '+91 87654 32109', 'Mumbai', '27AABCE1234F1Z2'),
('Lenovo India', 'purchase', 'Amit Joshi', 'business@lenovo.com', '+91 76543 21098', 'Delhi', '07AABCF1234G1Z8'),
('Apple India', 'purchase', 'Rohan Mehta', 'b2b@apple.com', '+91 65432 10987', 'Bengaluru', '29AABCG1234H1Z1'),
('TechFix Solutions', 'repair', 'Ajay Sharma', 'service@techfix.com', '+91 54321 09876', 'Delhi', '07AABCH1234I1Z3'),
('FastService Ltd.', 'repair', 'Kavya Reddy', 'service@fastservice.com', '+91 43210 98765', 'Chennai', '33AABCI1234J1Z6'),
('NetVendor Inc.', 'rental', 'Priya Nair', 'rental@netvendor.com', '+91 32109 87654', 'Hyderabad', '36AABCJ1234K1Z9'),
('CloudAssets Ltd.', 'rental', 'Vivek Patel', 'rental@cloudassets.com', '+91 21098 76543', 'Pune', '27AABCK1234L1Z4');

-- Default system users (password: Admin@123)
INSERT IGNORE INTO system_users (name, email, password_hash, role) VALUES
('Super Admin', 'admin@itams.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'super_admin'),
('IT Admin', 'itadmin@itams.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'it_admin'),
('Asset Manager', 'assetmgr@itams.com', '$2a$10$92IXUNpkjO0rOQ5byMi.Ye4oKoEa3Ro9llC/.og/at2.uheWG/igi', 'asset_manager');

INSERT IGNORE INTO device_users (employee_code, name, email, phone, department_id, designation, location_id) VALUES
('EMP001', 'Ravi Kumar', 'ravi@company.com', '+91 98001 11001', 6, 'IT Manager', 1),
('EMP002', 'Priya Sharma', 'priya.s@company.com', '+91 98001 11002', 2, 'Senior Accountant', 2),
('EMP003', 'John Doe', 'john@company.com', '+91 98001 11003', 1, 'Sr. Software Engineer', 1),
('EMP004', 'Rahul Gupta', 'rahul@company.com', '+91 98001 11004', 1, 'Lead Developer', 1),
('EMP005', 'Anita Patel', 'anita@company.com', '+91 98001 11005', 3, 'HR Manager', 2),
('EMP006', 'Sunita Rao', 'sunita@company.com', '+91 98001 11006', 4, 'Marketing Lead', 2),
('EMP007', 'Vijay Nair', 'vijay@company.com', '+91 98001 11007', 5, 'Sales Manager', 1);

INSERT IGNORE INTO assets (asset_tag, name, category_id, brand, model, serial_number, ownership_type, status,
  purchase_date, vendor_id, purchase_cost, department_id, location_id, assigned_to,
  warranty_start, warranty_end, warranty_provider) VALUES
('LA-2024-001', 'Dell XPS 15 Laptop', 1, 'Dell', 'XPS 9510', 'DX9021-001', 'owned', 'assigned',
  '2024-01-15', 1, 85000.00, 1, 1, 3, '2024-01-15', '2027-01-15', 'Dell ProSupport'),
('LA-2024-002', 'Lenovo ThinkPad X1 Carbon', 1, 'Lenovo', 'X1 Carbon Gen 11', 'LNV-X1-002', 'owned', 'assigned',
  '2024-02-01', 3, 92000.00, 1, 1, 4, '2024-02-01', '2027-02-01', 'Lenovo Premier'),
('DE-2024-001', 'HP EliteDesk 800 G6', 2, 'HP', 'EliteDesk 800 G6', 'HP-ED-001', 'owned', 'available',
  '2024-01-20', 2, 52000.00, 2, 2, NULL, '2024-01-20', '2027-01-20', 'HP Care Pack'),
('MN-2024-001', 'Samsung 27" 4K Monitor', 3, 'Samsung', 'S27A800', 'SAM-MN-001', 'owned', 'assigned',
  '2024-03-01', 1, 28000.00, 2, 2, 2, '2024-03-01', '2027-03-01', 'Samsung Care'),
('NW-2024-001', 'Cisco ASA 5508-X Firewall', 4, 'Cisco', 'ASA 5508-X', 'CSC-ASA-001', 'rental', 'assigned',
  NULL, NULL, NULL, 6, 3, NULL, NULL, NULL, NULL),
('PR-2024-001', 'HP LaserJet Pro M404dn', 5, 'HP', 'LaserJet Pro M404dn', 'HP-LJ-001', 'owned', 'under_repair',
  '2023-06-10', 2, 18000.00, 6, 1, NULL, '2023-06-10', '2025-06-10', 'HP Care'),
('MB-2024-001', 'Apple MacBook Pro M3', 1, 'Apple', 'MacBook Pro 14" M3', 'MBP-2024-001', 'owned', 'assigned',
  '2024-04-01', 4, 175000.00, 4, 2, 6, '2024-04-01', '2025-04-01', 'AppleCare+'),
('PH-2024-001', 'iPhone 15 Pro', 6, 'Apple', 'iPhone 15 Pro', 'APL-IP15-001', 'rental', 'assigned',
  NULL, NULL, NULL, 5, 1, 7, NULL, NULL, NULL),
('LA-2024-003', 'HP ProBook 450 G10', 1, 'HP', 'ProBook 450 G10', 'HP-PB-003', 'owned', 'available',
  '2024-05-01', 2, 62000.00, 1, 1, NULL, '2024-05-01', '2027-05-01', 'HP Care Pack'),
('SV-2024-001', 'Dell PowerEdge R750', 7, 'Dell', 'PowerEdge R750', 'DL-PE-001', 'owned', 'assigned',
  '2024-01-01', 1, 450000.00, 6, 3, NULL, '2024-01-01', '2027-01-01', 'Dell ProSupport Plus');

-- Assignments
INSERT IGNORE INTO assignments (asset_id, user_id, assigned_by, assigned_date, condition_at_issue, status) VALUES
(1, 3, 1, '2024-01-16', 'new', 'active'),
(2, 4, 1, '2024-02-02', 'new', 'active'),
(4, 2, 1, '2024-03-02', 'new', 'active'),
(7, 6, 1, '2024-04-02', 'new', 'active'),
(8, 7, 1, '2024-04-10', 'good', 'active');

-- Repairs
INSERT IGNORE INTO repairs (repair_number, asset_id, issue_description, vendor_id, sent_date, expected_return_date, estimated_cost, status) VALUES
('REP-2024-001', 6, 'Paper jam issue and roller worn out', 5, '2024-06-01', '2024-06-15', 4500.00, 'in_progress'),
('REP-2024-002', 3, 'Display flickering issue', 5, '2024-05-28', '2024-06-10', 6000.00, 'open');

-- Rental details update
UPDATE assets SET
  rental_vendor_id = 7,
  rental_start = '2024-01-01',
  rental_end = '2024-12-31',
  rental_amount = 8000.00,
  rental_deposit = 25000.00,
  billing_frequency = 'monthly',
  renewal_due_date = '2024-12-01',
  agreement_number = 'AGR-2024-001'
WHERE asset_tag = 'NW-2024-001';

UPDATE assets SET
  rental_vendor_id = 7,
  rental_start = '2024-04-01',
  rental_end = '2025-03-31',
  rental_amount = 3500.00,
  rental_deposit = 10000.00,
  billing_frequency = 'monthly',
  renewal_due_date = '2025-03-01',
  agreement_number = 'AGR-2024-002'
WHERE asset_tag = 'PH-2024-001';

-- Notifications
INSERT IGNORE INTO notifications (type, title, message, asset_id) VALUES
('warranty_expiry', 'Warranty Expiring - Apple MacBook Pro M3', 'Warranty expires in 30 days. Consider renewal.', 7),
('repair_update', 'Repair In Progress - HP LaserJet Pro', 'REP-2024-001 is currently in progress with TechFix Solutions.', 6);
