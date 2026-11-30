-- Synthetic data, loaded once only by LocalFixtureInstaller inside its transaction.
INSERT INTO buyer (id, enabled) VALUES (1, TRUE), (2, TRUE), (3, FALSE);

INSERT INTO product_stock (id, name, saleable, unit_price, book_quantity, reserved_quantity)
VALUES (101, '示範白米', TRUE, 80, 20, 0),
       (102, '示範雞蛋', TRUE, 60, 2, 0),
       (103, '示範肥皂', FALSE, 45, 10, 0),
       (104, '示範牛奶', TRUE, 90, 20, 0);
