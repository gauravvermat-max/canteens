-- ============================================
-- CANTEEN MANAGEMENT SYSTEM - Database Schema
-- Compatible with MySQL 5.7+
-- ============================================

CREATE DATABASE IF NOT EXISTS canteen_mgmt CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
USE canteen_mgmt;

-- ============================================
-- Table: canteens
-- ============================================
CREATE TABLE IF NOT EXISTS canteens (
    id INT AUTO_INCREMENT PRIMARY KEY,
    name VARCHAR(100) NOT NULL,
    college VARCHAR(150) NOT NULL,
    address TEXT,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
);

-- ============================================
-- Table: menu_items
-- ============================================
CREATE TABLE IF NOT EXISTS menu_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    canteen_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    category VARCHAR(50) DEFAULT 'General',
    price DECIMAL(10,2) NOT NULL,
    available TINYINT(1) DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (canteen_id) REFERENCES canteens(id) ON DELETE CASCADE
);

-- ============================================
-- Table: people (students & teachers)
-- ============================================
CREATE TABLE IF NOT EXISTS people (
    id INT AUTO_INCREMENT PRIMARY KEY,
    canteen_id INT NOT NULL,
    name VARCHAR(100) NOT NULL,
    type ENUM('student','teacher') NOT NULL DEFAULT 'student',
    department VARCHAR(100),
    contact VARCHAR(15),
    credit_limit DECIMAL(10,2) DEFAULT 500.00,
    total_due DECIMAL(10,2) DEFAULT 0.00,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (canteen_id) REFERENCES canteens(id) ON DELETE CASCADE
);

-- ============================================
-- Table: orders
-- ============================================
CREATE TABLE IF NOT EXISTS orders (
    id INT AUTO_INCREMENT PRIMARY KEY,
    canteen_id INT NOT NULL,
    person_id INT DEFAULT NULL,
    subtotal DECIMAL(10,2) NOT NULL DEFAULT 0.00,
    payment_type ENUM('cash','due') NOT NULL DEFAULT 'cash',
    status ENUM('completed','cancelled') DEFAULT 'completed',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (canteen_id) REFERENCES canteens(id) ON DELETE CASCADE,
    FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE SET NULL
);

-- ============================================
-- Table: order_items
-- ============================================
CREATE TABLE IF NOT EXISTS order_items (
    id INT AUTO_INCREMENT PRIMARY KEY,
    order_id INT NOT NULL,
    menu_item_id INT DEFAULT NULL,
    item_name VARCHAR(100) NOT NULL,
    quantity INT NOT NULL DEFAULT 1,
    price DECIMAL(10,2) NOT NULL,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE,
    FOREIGN KEY (menu_item_id) REFERENCES menu_items(id) ON DELETE SET NULL
);

-- ============================================
-- Table: due_transactions
-- ============================================
CREATE TABLE IF NOT EXISTS due_transactions (
    id INT AUTO_INCREMENT PRIMARY KEY,
    person_id INT NOT NULL,
    order_id INT DEFAULT NULL,
    amount DECIMAL(10,2) NOT NULL,
    paid_amount DECIMAL(10,2) DEFAULT 0.00,
    remaining DECIMAL(10,2) NOT NULL,
    status ENUM('pending','partial','paid') DEFAULT 'pending',
    notes TEXT,
    due_date DATE DEFAULT NULL,
    paid_date DATE DEFAULT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    FOREIGN KEY (person_id) REFERENCES people(id) ON DELETE CASCADE,
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE SET NULL
);

-- ============================================
-- Sample Seed Data
-- ============================================

INSERT INTO canteens (name, college, address) VALUES
('Main Canteen', 'ABC College of Engineering', 'Block A, Ground Floor, Near Main Gate'),
('North Block Canteen', 'XYZ Institute of Technology', 'North Block, Near Library'),
('Central Canteen', 'PQR University', 'Central Plaza, Hostel Block');

INSERT INTO menu_items (canteen_id, name, category, price, available) VALUES
(1, 'Masala Chai', 'Beverages', 10.00, 1),
(1, 'Samosa', 'Snacks', 10.00, 1),
(1, 'Veg Thali', 'Meals', 60.00, 1),
(1, 'Cold Drink', 'Beverages', 20.00, 1),
(1, 'Bread Omelette', 'Breakfast', 30.00, 1),
(2, 'Coffee', 'Beverages', 15.00, 1),
(2, 'Poha', 'Breakfast', 25.00, 1),
(2, 'Dal Rice', 'Meals', 50.00, 1),
(2, 'Sandwich', 'Snacks', 35.00, 1),
(3, 'Lemon Tea', 'Beverages', 10.00, 1),
(3, 'Idli Sambar', 'Breakfast', 30.00, 1),
(3, 'Chicken Biryani', 'Meals', 80.00, 1);

INSERT INTO people (canteen_id, name, type, department, contact, credit_limit) VALUES
(1, 'Dr. Ramesh Kumar', 'teacher', 'Computer Science', '9876543210', 2000.00),
(1, 'Prof. Sunita Sharma', 'teacher', 'Mathematics', '9876543211', 2000.00),
(1, 'Rahul Verma', 'student', 'B.Tech CSE Sem 3', '9876543212', 500.00),
(1, 'Priya Singh', 'student', 'B.Tech ECE Sem 5', '9876543213', 500.00),
(2, 'Dr. Anand Mishra', 'teacher', 'Physics', '9876543214', 2000.00),
(2, 'Amit Patel', 'student', 'MBA Sem 2', '9876543215', 500.00),
(3, 'Prof. Kavita Joshi', 'teacher', 'Chemistry', '9876543216', 2000.00),
(3, 'Sneha Gupta', 'student', 'BCA Sem 4', '9876543217', 500.00);
