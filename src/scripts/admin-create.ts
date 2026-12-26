import { createAdmin } from "../auth/create-admin.js";
import { runCredentialsScript } from "./run-credentials-script.js";

await runCredentialsScript("Password", async (db, username, password) => {
  const admin = await createAdmin(db, username, password);
  console.log(`Admin "${admin.username}" created.`);
});
