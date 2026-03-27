import { join } from "node:path";
import { Command } from "commander";
import { editImage } from "../client.js";
import { ensureOutputDir, generateFilename, saveImage } from "../utils.js";

export const editCommand = new Command("edit")
  .description("Edit an image using text instructions")
  .argument("<input-image>", "Path to the input image")
  .argument("<prompt>", "Text instructions for editing the image")
  .option("-m, --model <model>", "Model name (default: google/gemini-2.5-flash-image)")
  .option("-o, --output <dir>", "Output directory (default: ~/.musa/cache)")
  .option("-f, --format <fmt>", "Output format (png or jpeg)", "png")
  .action(async (inputImage: string, prompt: string, opts) => {
    const outputDir = ensureOutputDir(opts.output);

    console.log(`Editing "${inputImage}" with prompt: "${prompt}"`);

    try {
      const results = await editImage(inputImage, prompt, {
        model: opts.model,
      });

      for (let i = 0; i < results.length; i++) {
        const result = results[i];
        const filename = generateFilename(`edit-${prompt}`, opts.format, results.length > 1 ? i : undefined);
        const outputPath = join(outputDir, filename);
        saveImage(result.imageUrl, outputPath);
        console.log(`Saved: ${outputPath}`);

        if (result.textContent) {
          console.log(`Model response: ${result.textContent}`);
        }
      }
    } catch (err) {
      console.error("Error editing image:", err instanceof Error ? err.message : err);
      process.exitCode = 1;
    }
  });
