-- The one trial basket at member prices, given to people who signed up at the event.
-- AlterTable
ALTER TABLE "User" ADD COLUMN     "memberPriceTrialAt" TIMESTAMP(3);
