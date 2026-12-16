-- AlterTable
ALTER TABLE "Booking" ADD COLUMN     "payoutStatus" TEXT,
ADD COLUMN     "refundReason" TEXT,
ADD COLUMN     "refundReference" TEXT,
ADD COLUMN     "refundRequestedAt" TIMESTAMP(3),
ADD COLUMN     "refundStatus" TEXT,
ADD COLUMN     "refundedAt" TIMESTAMP(3),
ADD COLUMN     "transferReference" TEXT;

-- AlterTable
ALTER TABLE "Hostel" ADD COLUMN     "bankAccountName" TEXT,
ADD COLUMN     "bankAccountNumber" TEXT,
ADD COLUMN     "bankCode" TEXT,
ADD COLUMN     "momoAccountName" TEXT,
ADD COLUMN     "momoNetwork" TEXT,
ADD COLUMN     "momoNumber" TEXT,
ADD COLUMN     "paystackBankRecipient" TEXT,
ADD COLUMN     "paystackMomoRecipient" TEXT;

-- AlterTable
ALTER TABLE "Room" ADD COLUMN     "availableBeds" INTEGER NOT NULL DEFAULT 1;


UPDATE "Room" SET "availableBeds" = CASE WHEN "availabilityStatus" = 'AVAILABLE' THEN "capacity" ELSE 0 END;
