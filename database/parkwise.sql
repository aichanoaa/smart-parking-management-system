CREATE DATABASE IF NOT EXISTS parkwise CHARACTER SET utf8mb4 COLLATE utf8mb4_0900_ai_ci;
USE parkwise;

CREATE TABLE IF NOT EXISTS users (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL,
  email VARCHAR(254) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role ENUM('USER', 'ADMIN') NOT NULL DEFAULT 'USER'
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS areas (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  name VARCHAR(100) NOT NULL UNIQUE,
  address VARCHAR(180) NOT NULL,
  floors INT NOT NULL CHECK (floors BETWEEN 1 AND 20)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS spots (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  area_id BIGINT NOT NULL,
  label VARCHAR(16) NOT NULL,
  floor INT NOT NULL CHECK (floor >= 0),
  category ENUM('Standard', 'Electric', 'Accessible') NOT NULL,
  status ENUM('Available', 'Occupied', 'Reserved') NOT NULL DEFAULT 'Available',
  hourly_rate DECIMAL(8,2) NOT NULL CHECK (hourly_rate >= 0),
  UNIQUE (area_id, floor, label),
  FOREIGN KEY (area_id) REFERENCES areas(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS vehicles (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  name VARCHAR(100) NOT NULL,
  plate VARCHAR(20) NOT NULL UNIQUE,
  color VARCHAR(60) NOT NULL,
  category ENUM('Standard', 'Electric', 'Accessible') NOT NULL,
  FOREIGN KEY (user_id) REFERENCES users(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS reservations (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  user_id BIGINT NOT NULL,
  vehicle_id BIGINT NOT NULL,
  spot_id BIGINT NOT NULL,
  plate VARCHAR(20) NOT NULL,
  start_at DATETIME NOT NULL,
  end_at DATETIME NOT NULL,
  status ENUM('Upcoming', 'Active', 'Completed', 'Cancelled') NOT NULL,
  rate DECIMAL(8,2) NOT NULL,
  amount DECIMAL(10,2) NOT NULL,
  checked_in_at DATETIME NULL,
  checked_out_at DATETIME NULL,
  CHECK (end_at > start_at),
  INDEX spot_schedule (spot_id, status, start_at, end_at),
  INDEX user_schedule (user_id, start_at),
  FOREIGN KEY (user_id) REFERENCES users(id),
  FOREIGN KEY (vehicle_id) REFERENCES vehicles(id),
  FOREIGN KEY (spot_id) REFERENCES spots(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payments (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  reservation_id BIGINT NOT NULL UNIQUE,
  amount DECIMAL(10,2) NOT NULL,
  status ENUM('Pending', 'Paid', 'Refunded') NOT NULL DEFAULT 'Pending',
  created_at DATETIME NOT NULL,
  FOREIGN KEY (reservation_id) REFERENCES reservations(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS activity (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  reservation_id BIGINT NOT NULL,
  plate VARCHAR(20) NOT NULL,
  direction ENUM('Entry', 'Exit') NOT NULL,
  recorded_at DATETIME NOT NULL,
  FOREIGN KEY (reservation_id) REFERENCES reservations(id)
) ENGINE=InnoDB;

CREATE TABLE IF NOT EXISTS payment_events (
  id BIGINT PRIMARY KEY AUTO_INCREMENT,
  payment_id BIGINT NOT NULL,
  admin_id BIGINT NOT NULL,
  action ENUM('CashConfirmed','RefundRecorded') NOT NULL,
  recorded_at DATETIME NOT NULL,
  INDEX payment_event_history (payment_id, id),
  FOREIGN KEY (payment_id) REFERENCES payments(id),
  FOREIGN KEY (admin_id) REFERENCES users(id)
) ENGINE=InnoDB;


INSERT IGNORE INTO areas (name, address, floors) VALUES
  ('Central Plaza', '123 Market Street', 2),
  ('Riverside Towers', '456 Riverside Avenue', 1),
  ('City Mall', '88 Market Boulevard', 1);

INSERT IGNORE INTO spots (area_id, label, floor, category, status, hourly_rate)
SELECT a.id, n.label, n.floor, n.category, n.status, n.rate
FROM areas a JOIN (
  SELECT 'Central Plaza' area, 'A-01' label, 0 floor, 'Standard' category, 'Available' status, 3.00 rate
  UNION ALL SELECT 'Central Plaza', 'A-02', 0, 'Standard', 'Occupied', 3.00
  UNION ALL SELECT 'Central Plaza', 'A-03', 0, 'Electric', 'Available', 4.50
  UNION ALL SELECT 'Central Plaza', 'A-04', 0, 'Accessible', 'Available', 3.00
  UNION ALL SELECT 'Central Plaza', 'B-01', 1, 'Standard', 'Available', 3.00
  UNION ALL SELECT 'Riverside Towers', 'A-01', 0, 'Standard', 'Available', 2.50
  UNION ALL SELECT 'City Mall', 'A-01', 0, 'Standard', 'Available', 2.00
) n ON a.name = n.area;
