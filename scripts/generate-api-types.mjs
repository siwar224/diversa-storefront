import { access, writeFile } from "node:fs/promises";
import openapiTS, { astToString } from "openapi-typescript";

const contract = new URL("../contracts/openapi.json", import.meta.url);
const output = new URL("../src/lib/api/generated.ts", import.meta.url);

try {
  await access(contract);
} catch (error) {
  if (error.code !== "ENOENT") throw error;
  console.error("Contrat absent. Copiez le fichier OpenAPI révisé de diversa-api dans contracts/openapi.json.");
  process.exit(1);
}

const types = await openapiTS(contract);
await writeFile(output, astToString(types, {
  fileHeader: "// Généré par pnpm contracts:generate. Ne pas modifier manuellement.\n",
}));
