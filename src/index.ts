#!/usr/bin/env node
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { Command } from "commander";
import { generateCommand } from "./commands/generate.js";
import { editCommand } from "./commands/edit.js";
import { restoreCommand } from "./commands/restore.js";

const __dirname = dirname(fileURLToPath(import.meta.url));
const pkg = JSON.parse(readFileSync(join(__dirname, "..", "package.json"), "utf-8"));

const program = new Command();

program
  .name("musa")
  .description("Generate, edit, and restore images via OpenRouter API")
  .version(pkg.version)
  .addCommand(generateCommand)
  .addCommand(editCommand)
  .addCommand(restoreCommand);

program.parse();
