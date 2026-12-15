-- Run after import-stitch-directory.sql in the development database.
BEGIN;
LOCK TABLE "Brands", "Malls", "Stores" IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO "Brands" ("Id","Name","Code","IsActive","CreatedAt","UpdatedAt")
SELECT gen_random_uuid(), 'Guerlain', 'GUERLAIN', true, now(), now()
WHERE NOT EXISTS (SELECT FROM "Brands" WHERE lower(trim("Name")) = 'guerlain' OR upper("Code") = 'GUERLAIN');

INSERT INTO "Malls" ("Id","Name","City","Address","IsActive","CreatedAt","UpdatedAt")
SELECT gen_random_uuid(), m.name, m.city, 'Address pending', true, now(), now()
FROM (VALUES ('Harbour City','Hong Kong'), ('IFS Chengdu','Chengdu'), ('MixC Shenzhen','Shenzhen')) m(name,city)
WHERE NOT EXISTS (
    SELECT FROM "Malls" WHERE lower(trim("Name")) = lower(m.name) AND lower(trim("City")) = lower(m.city)
);

-- Shop numbers are examples. StoreType 0 is Permanent Counter.
-- Status 0 = PreOpening, 1 = Open, 2 = Closed (including historical).
CREATE TEMP TABLE import_stores ON COMMIT DROP AS
SELECT b."Id" AS brand_id, m."Id" AS mall_id, x.shop, x.status
FROM (VALUES
    ('LOREAL', 'Plaza 66', 'Shanghai', 'L1-101', 1),
    ('LANCOME', 'SKP Beijing', 'Beijing', 'L1-102', 0),
    ('KIEHLS', 'Harbour City', 'Hong Kong', 'L1-103', 1),
    ('YSL', 'IFS Chengdu', 'Chengdu', 'L1-104', 2),
    ('GUERLAIN', 'MixC Shenzhen', 'Shenzhen', 'L1-105', 2)
) x(code, mall, city, shop, status)
LEFT JOIN "Brands" b ON upper(b."Code") = x.code
LEFT JOIN "Malls" m ON lower(trim(m."Name")) = lower(x.mall) AND lower(trim(m."City")) = lower(x.city);

ALTER TABLE import_stores ADD PRIMARY KEY (shop),
    ALTER COLUMN brand_id SET NOT NULL, ALTER COLUMN mall_id SET NOT NULL;

DO $$
DECLARE
    item record;
    code text;
BEGIN
    FOR item IN SELECT * FROM import_stores ORDER BY shop LOOP
        IF EXISTS (SELECT FROM "Stores" WHERE "BrandId" = item.brand_id
                   AND "MallId" = item.mall_id AND "ShopNumber" = item.shop) THEN
            CONTINUE;
        END IF;
        LOOP
            code := nextval('"StoreCodeSequence"')::text;
            code := 'ST-' || lpad(code, greatest(6, length(code)), '0');
            EXIT WHEN NOT EXISTS (SELECT FROM "Stores" WHERE "StoreCode" = code);
        END LOOP;
        INSERT INTO "Stores" ("Id","BrandId","MallId","StoreCode","ShopNumber","StoreType","Status","CreatedAt","UpdatedAt")
        VALUES (gen_random_uuid(), item.brand_id, item.mall_id, code, item.shop, 0, item.status, now(), now());
    END LOOP;
END $$;

SELECT s."StoreCode", b."Name", m."Name", s."ShopNumber", s."StoreType", s."Status"
FROM import_stores i
JOIN "Stores" s ON s."BrandId" = i.brand_id AND s."MallId" = i.mall_id AND s."ShopNumber" = i.shop
JOIN "Brands" b ON b."Id" = i.brand_id
JOIN "Malls" m ON m."Id" = i.mall_id
ORDER BY i.shop;
SELECT count(*) AS total_stores FROM "Stores";
COMMIT;
