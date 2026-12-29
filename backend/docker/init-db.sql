CREATE DATABASE IF NOT EXISTS metergate_customer;
CREATE DATABASE IF NOT EXISTS metergate_limiter;

GRANT ALL PRIVILEGES ON metergate_customer.* TO 'metergate_user'@'%';
GRANT ALL PRIVILEGES ON metergate_limiter.* TO 'metergate_user'@'%';
FLUSH PRIVILEGES;
