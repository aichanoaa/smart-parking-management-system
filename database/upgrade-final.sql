-- Existing PARKWISE databases: run this file once (safe to run again).
-- No existing table/data is dropped or overwritten.
USE parkwise;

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

-- Optional: inspect your registered users, then promote your own separate admin
-- account by changing the example email and executing the following statement.
-- UPDATE users SET role='ADMIN' WHERE email='your-admin-email@example.com';
