/**
 * Intentionally contains no sample records.
 * Add real, verified listings through the app after the production database is ready.
 */
async function main() {
  console.log("No sample data seeded. Add verified production listings through CampusNest.");
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
