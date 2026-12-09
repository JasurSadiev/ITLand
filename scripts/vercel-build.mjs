// Nitro's Vercel preset does not copy vercel.json cron declarations into the
// Build Output API config. Preserve Nitro's routes and add the scheduled job.
import { readFile, writeFile } from "node:fs/promises";

const outputPath = ".vercel/output/config.json";
const output = JSON.parse(await readFile(outputPath, "utf8"));
const project = JSON.parse(await readFile("vercel.json", "utf8"));
output.crons = project.crons;
await writeFile(outputPath, `${JSON.stringify(output, null, 2)}\n`);
