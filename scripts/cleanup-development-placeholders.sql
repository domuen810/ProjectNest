-- Development only. Run inside the migration transaction, before DirectoryAndProjectNumbers.
-- Only the original development seed IDs, matched by name and confirmed project IDs, qualify.
LOCK TABLE "Brands", "Malls", "Stores", "Projects", "SavedContacts", "SurveyWorkOrders", "SurveyVisits"
    IN SHARE ROW EXCLUSIVE MODE;
CREATE TEMP TABLE placeholder_brands ON COMMIT DROP AS
    SELECT "Id" FROM "Brands" WHERE "Id" = 'a1000000-0000-4000-8000-000000000001'
        AND "Name" IN ('Brand A', 'BrandA') AND "Code" = 'BRANDA';
CREATE TEMP TABLE placeholder_malls ON COMMIT DROP AS
    SELECT "Id" FROM "Malls" WHERE "Id" = 'a2000000-0000-4000-8000-000000000001'
        AND "Name" IN ('Mall A', 'MallA') AND "City" = 'Sample City';
CREATE TEMP TABLE placeholder_stores ON COMMIT DROP AS
    SELECT "Id" FROM "Stores" WHERE "BrandId" IN (SELECT * FROM placeholder_brands)
        OR "MallId" IN (SELECT * FROM placeholder_malls);
CREATE TEMP TABLE placeholder_projects ON COMMIT DROP AS
    SELECT "Id" FROM "Projects" WHERE "StoreId" IN (SELECT * FROM placeholder_stores);
CREATE TEMP TABLE placeholder_orders ON COMMIT DROP AS
    SELECT "Id" FROM "SurveyWorkOrders" WHERE "ProjectId" IN (SELECT * FROM placeholder_projects);

DO $$
BEGIN
    IF EXISTS (SELECT FROM placeholder_projects WHERE "Id" NOT IN (
        'd43a3713-51ac-454a-8069-e5d51e135576', '44855cbf-1749-4532-b8d4-85d2ce850fb0',
        '07f9cf18-738b-4a21-8aa2-e2dd95e76c73', '34507224-7bdb-406d-b225-cdeff91d1de7'))
       OR EXISTS (SELECT FROM "SurveyWorkOrders" WHERE "Id" IN (SELECT * FROM placeholder_orders)
                  AND "FinalSurveyReportFileId" IS NOT NULL)
       OR EXISTS (SELECT FROM "SurveyVisits" WHERE "SurveyWorkOrderId" IN (SELECT * FROM placeholder_orders)
                  AND "VisitReportFileId" IS NOT NULL)
       OR EXISTS (SELECT FROM "DrawingRevisions" WHERE "ProjectId" IN (SELECT * FROM placeholder_projects))
       OR EXISTS (SELECT FROM "ProductionOrders" WHERE "ProjectId" IN (SELECT * FROM placeholder_projects))
       OR (SELECT count(*) FROM placeholder_stores) > 11
       OR (SELECT count(*) FROM placeholder_orders) > 2 THEN
        RAISE EXCEPTION 'Placeholder relationships changed. Review them before cleanup.';
    END IF;
END $$;

-- Restrictive FKs also prevent deleting visits with attachments or unreviewed dependents.
DELETE FROM "SurveyVisits" WHERE "SurveyWorkOrderId" IN (SELECT * FROM placeholder_orders);
DELETE FROM "SurveyWorkOrders" WHERE "Id" IN (SELECT * FROM placeholder_orders);
DELETE FROM "SurveyWorkOrderNumberCounters" WHERE "ProjectId" IN (SELECT * FROM placeholder_projects);
DELETE FROM "ProjectAssignments" WHERE "ProjectId" IN (SELECT * FROM placeholder_projects);
DELETE FROM "Projects" WHERE "Id" IN (SELECT * FROM placeholder_projects);
DELETE FROM "Stores" WHERE "Id" IN (SELECT * FROM placeholder_stores);
DELETE FROM "SavedContacts" WHERE ("BrandId" IN (SELECT * FROM placeholder_brands)
    OR "MallId" IN (SELECT * FROM placeholder_malls))
    AND "Id" IN ('70648685-1fd4-49f2-8703-e58d88e7a820', 'e5323dee-0526-4978-808c-8a3ca7eb4e33');
DELETE FROM "Brands" WHERE "Id" IN (SELECT * FROM placeholder_brands);
DELETE FROM "Malls" WHERE "Id" IN (SELECT * FROM placeholder_malls);
