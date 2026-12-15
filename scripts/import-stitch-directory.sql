-- Import the original register entries as selectable project options.
-- Keep existing directory records, including their activation status, intact.
BEGIN;
LOCK TABLE "Brands", "Malls" IN SHARE ROW EXCLUSIVE MODE;

INSERT INTO "Brands" ("Id", "Name", "Code", "IsActive", "CreatedAt", "UpdatedAt")
SELECT gen_random_uuid(), b.name, b.code, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (VALUES
    ('L''Oréal Paris', 'LOREAL'),
    ('Lancôme', 'LANCOME'),
    ('Kiehl''s', 'KIEHLS'),
    ('YSL Beauty', 'YSL')
) AS b(name, code)
WHERE NOT EXISTS (
    SELECT 1 FROM "Brands"
    WHERE lower(trim("Name")) = lower(b.name) OR upper(trim("Code")) = b.code
)
RETURNING "Name", "Code", "IsActive";

INSERT INTO "Malls" ("Id", "Name", "City", "Address", "IsActive", "CreatedAt", "UpdatedAt")
SELECT gen_random_uuid(), m.name, m.city, m.address, TRUE, CURRENT_TIMESTAMP, CURRENT_TIMESTAMP
FROM (VALUES
    ('Plaza 66', 'Shanghai', '1266 West Nanjing Rd, Jing''an'),
    ('SKP Beijing', 'Beijing', '11 Jianguomen Outer St, Chaoyang'),
    ('Taikoo Li Chengdu', 'Chengdu', '8 Middle Shamao St, Jinjiang'),
    ('TaiKoo Hui', 'Guangzhou', '383 Tianhe Rd, Tianhe')
) AS m(name, city, address)
WHERE NOT EXISTS (
    SELECT 1 FROM "Malls"
    WHERE lower(trim("Name")) = lower(m.name) AND lower(trim("City")) = lower(m.city)
)
RETURNING "Name", "City", "IsActive";
COMMIT;
