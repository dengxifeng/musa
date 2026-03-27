import { join } from "node:path";
import { Command } from "commander";
import { generateImage } from "../client.js";
import { ensureOutputDir, generateFilename, saveImage } from "../utils.js";

export const generateCommand = new Command("generate")
  .description("Generate images from text prompts")
  .argument("<prompt>", "Text description of the image to generate")
  .option("-m, --model <model>", "Model name (default: google/gemini-2.5-flash-image)")
  .option("-n, --count <n>", "Number of images to generate", "1")
  .option("--aspect-ratio <ratio>", "Aspect ratio (e.g. 16:9, 1:1)")
  .option("--size <size>", "Image size (e.g. 1024x1024)")
  .option("-o, --output <dir>", "Output directory (default: ~/.musa/cache)")
  .option("-f, --format <fmt>", "Output format (png or jpeg)", "png")
  .action(async (prompt: string, opts) => {
    const count = parseInt(opts.count, 10);
    const outputDir = ensureOutputDir(opts.output);
    const format = opts.format;

    console.log(`Generating ${count} image(s) with prompt: "${prompt}"`);

    for (let i = 0; i < count; i++) {
      try {
        const results = await generateImage(prompt, {
          model: opts.model,
          aspectRatio: opts.aspectRatio,
          size: opts.size,
        });

        for (let j = 0; j < results.length; j++) {
          const result = results[j];
          const filename = generateFilename(prompt, format, count > 1 || results.length > 1 ? i * results.length + j : undefined);
          const outputPath = join(outputDir, filename);
          saveImage(result.imageUrl, outputPath);
          console.log(`Saved: ${outputPath}`);

          if (result.textContent) {
            console.log(`Model response: ${result.textContent}`);
          }
        }
      } catch (err) {
        console.error(`Error generating image ${i + 1}:`, err instanceof Error ? err.message : err);
        process.exitCode = 1;
      }
    }
  });
