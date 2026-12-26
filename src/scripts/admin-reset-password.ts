import { resetAdminPassword } from "../auth/reset-admin-password.js";
import { runCredentialsScript } from "./run-credentials-script.js";

await runCredentialsScript("New password", async (db, username, password) => {
  await resetAdminPassword(db, username, password);
  console.log("Password changed. All sessions of this Admin have ended.");
});
