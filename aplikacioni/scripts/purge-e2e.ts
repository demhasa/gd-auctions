import { config } from "dotenv";
import { purgeE2EListings } from "../tests/e2e/cleanup";
config({ path: ".env.local", quiet: true });
purgeE2EListings().then((n) => console.log(`Removed ${n} e2e listing(s).`));
