-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "inspectedAt" TIMESTAMP(3),
ADD COLUMN     "inspectedEcgMeter" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "inspectedSecurity" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "inspectedWaterFlow" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "inspectionNotes" TEXT;


UPDATE "Room" SET "inspectedEcgMeter" = true, "inspectedWaterFlow" = true, "inspectedSecurity" = true, "inspectedAt" = NOW() WHERE "hostelId" IN (SELECT "id" FROM "Hostel" WHERE "verificationStatus" = 'VERIFIED');
