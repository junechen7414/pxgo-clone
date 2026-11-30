CREATE TABLE buyer (
    id INTEGER PRIMARY KEY CHECK (id > 0),
    enabled BOOLEAN NOT NULL
);

CREATE TABLE product_stock (
    id INTEGER PRIMARY KEY CHECK (id > 0),
    name VARCHAR(200) NOT NULL CHECK (CHAR_LENGTH(TRIM(name)) > 0),
    saleable BOOLEAN NOT NULL,
    unit_price INTEGER NOT NULL CHECK (unit_price > 0),
    book_quantity INTEGER NOT NULL CHECK (book_quantity >= 0),
    reserved_quantity INTEGER NOT NULL DEFAULT 0,
    CONSTRAINT ck_stock_reservation CHECK (
        reserved_quantity >= 0 AND reserved_quantity <= book_quantity
    )
);

CREATE TABLE purchase_submission (
    id UUID PRIMARY KEY,
    buyer_id INTEGER NOT NULL REFERENCES buyer(id),
    submission_key UUID NOT NULL,
    submitted_at TIMESTAMP(6) WITH TIME ZONE NOT NULL,
    CONSTRAINT uq_buyer_submission_key UNIQUE (buyer_id, submission_key)
);

CREATE TABLE purchase_submission_item (
    submission_id UUID NOT NULL REFERENCES purchase_submission(id),
    line_number INTEGER NOT NULL CHECK (line_number >= 0),
    product_id INTEGER NOT NULL CHECK (product_id > 0),
    requested_quantity INTEGER NOT NULL CHECK (requested_quantity > 0),
    agreed_unit_price INTEGER NOT NULL CHECK (agreed_unit_price > 0),
    accepted_quantity INTEGER NOT NULL,
    reserved_quantity INTEGER NOT NULL,
    reason VARCHAR(40),
    accepted_name VARCHAR(200),
    accepted_unit_price INTEGER CHECK (accepted_unit_price > 0),
    observed_unit_price INTEGER CHECK (observed_unit_price > 0),
    PRIMARY KEY (submission_id, line_number),
    CONSTRAINT uq_submission_product UNIQUE (submission_id, product_id),
    CONSTRAINT ck_item_acceptance CHECK (
        (accepted_quantity = requested_quantity AND reason IS NULL
            AND accepted_name IS NOT NULL AND accepted_unit_price IS NOT NULL
            AND accepted_unit_price = agreed_unit_price AND observed_unit_price IS NULL)
        OR
        (accepted_quantity = 0 AND reason IS NOT NULL
            AND reason IN ('PRODUCT_NOT_FOUND', 'NOT_SALEABLE', 'PRICE_CHANGED', 'INSUFFICIENT_STOCK')
            AND accepted_name IS NULL AND accepted_unit_price IS NULL
            AND ((reason = 'PRICE_CHANGED' AND observed_unit_price IS NOT NULL)
                OR (reason <> 'PRICE_CHANGED' AND observed_unit_price IS NULL)))
    ),
    CONSTRAINT ck_item_reservation CHECK (
        reserved_quantity >= 0 AND reserved_quantity <= accepted_quantity
    )
);

-- Opt-in local fixtures only. Never populated by the migration itself.
CREATE TABLE local_fixture_installation (
    name VARCHAR(64) PRIMARY KEY,
    installed_at TIMESTAMP(6) WITH TIME ZONE NOT NULL
);
