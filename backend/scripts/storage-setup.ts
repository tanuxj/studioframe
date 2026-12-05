import { getStorage } from "../src/server/storage";

// Creates the bucket if missing and applies CORS so the browser can PUT directly. Run: pnpm storage:setup
async function main() {
  const origin = process.env.APP_URL ?? "http://localhost:3000";
  const storage = getStorage();
  await storage.ensureBucket();
  console.log("bucket ready");
  try {
    await storage.configureCors(origin);
    console.log("CORS set for", origin);
  } catch (e) {
    console.warn("Could not set CORS through the API (" + (e as Error).message + "). Set it in the provider dashboard for", origin);
  }
}

main().then(() => process.exit(0), (e) => { console.error(e); process.exit(1); });
