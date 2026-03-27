import { OpenRouter } from "@openrouter/sdk";
import { readImageAsDataUrl, getImageSize } from "./utils.js";

const DEFAULT_MODEL = "google/gemini-2.5-flash-image";

export interface ImageOptions {
  model?: string;
  aspectRatio?: string;
  size?: string;
}

export interface ImageResult {
  imageUrl: string;
  textContent?: string;
}

type Modality = "text" | "image";

interface ModelArchitecture {
  output_modalities?: Modality[];
}

interface ModelInfo {
  id: string;
  architecture?: ModelArchitecture;
}

interface ModelsResponse {
  data: ModelInfo[];
}

let imageModelsLoaded = false;
const modelModalitiesCache = new Map<string, Modality[]>();

async function loadImageModels(): Promise<void> {
  if (imageModelsLoaded) return;
  const res = await fetch(
    `https://openrouter.ai/api/v1/models?output_modalities=image`,
  );
  if (!res.ok) {
    throw new Error(
      `Failed to fetch model list from OpenRouter (HTTP ${res.status})`,
    );
  }
  const json = (await res.json()) as ModelsResponse;
  for (const m of json.data) {
    const modalities = m.architecture?.output_modalities ?? ["image"];
    modelModalitiesCache.set(m.id, modalities);
  }
  imageModelsLoaded = true;
}

async function getOutputModalities(model: string): Promise<Modality[]> {
  await loadImageModels();

  const modalities = modelModalitiesCache.get(model);
  if (modalities) return modalities;

  const supported = [...modelModalitiesCache.keys()].sort().join("\n  ");
  throw new Error(
    `Model "${model}" does not support image output.\n` +
      `Supported models:\n  ${supported}`,
  );
}

function getClient(): OpenRouter {
  const apiKey = process.env.OPENROUTER_API_KEY;
  if (!apiKey) {
    throw new Error(
      "OPENROUTER_API_KEY environment variable is required.\n" +
        "Get your key at https://openrouter.ai/keys",
    );
  }
  return new OpenRouter({ apiKey, httpReferer: "https://github.com/dengxifeng/musa", xTitle: "musa" });
}

function getModel(optionModel?: string): string {
  return optionModel || process.env.MUSA_MODEL || DEFAULT_MODEL;
}

function buildImageConfig(
  options: ImageOptions,
): Record<string, string> | undefined {
  const config: Record<string, string> = {};
  if (options.aspectRatio) {
    config.aspect_ratio = options.aspectRatio;
  }
  if (options.size) {
    config.image_size = options.size;
  }
  return Object.keys(config).length > 0 ? config : undefined;
}

const STANDARD_RATIOS: [number, number, string][] = [
  [1, 1, "1:1"],
  [2, 3, "2:3"],
  [3, 2, "3:2"],
  [3, 4, "3:4"],
  [4, 3, "4:3"],
  [4, 5, "4:5"],
  [5, 4, "5:4"],
  [9, 16, "9:16"],
  [16, 9, "16:9"],
  [21, 9, "21:9"],
  [1, 4, "1:4"],
  [4, 1, "4:1"],
  [1, 8, "1:8"],
  [8, 1, "8:1"],
];

function nearestAspectRatio(width: number, height: number): string {
  const ratio = width / height;
  let best = STANDARD_RATIOS[0][2];
  let bestDiff = Infinity;
  for (const [w, h, label] of STANDARD_RATIOS) {
    const diff = Math.abs(ratio - w / h);
    if (diff < bestDiff) {
      bestDiff = diff;
      best = label;
    }
  }
  return best;
}

function extractImages(response: {
  choices: Array<{
    message: {
      content?: string | Array<unknown> | unknown | null;
      images?: Array<{ imageUrl: { url: string } }>;
    };
  }>;
}): ImageResult[] {
  const results: ImageResult[] = [];
  for (const choice of response.choices) {
    const msg = choice.message;
    const textContent =
      typeof msg.content === "string" ? msg.content : undefined;

    if (msg.images && msg.images.length > 0) {
      for (const img of msg.images) {
        results.push({ imageUrl: img.imageUrl.url, textContent });
      }
    }
  }
  return results;
}

export async function generateImage(
  prompt: string,
  options: ImageOptions = {},
): Promise<ImageResult[]> {
  const client = getClient();
  const model = getModel(options.model);
  const imageConfig = buildImageConfig(options);
  const modalities = await getOutputModalities(model);

  const response = await client.chat.send({
    chatGenerationParams: {
      model,
      messages: [{ role: "user", content: prompt }],
      modalities,
      ...(imageConfig && { imageConfig }),
    },
  });

  if ("choices" in response) {
    return extractImages(response);
  }

  throw new Error("Unexpected response format from API");
}

export async function editImage(
  inputImagePath: string,
  prompt: string,
  options: ImageOptions = {},
): Promise<ImageResult[]> {
  const client = getClient();
  const model = getModel(options.model);
  const imageDataUrl = readImageAsDataUrl(inputImagePath);
  const modalities = await getOutputModalities(model);

  // Preserve input aspect ratio unless explicitly overridden
  let imageConfig = buildImageConfig(options);
  if (!options.aspectRatio && !options.size) {
    const { width, height } = getImageSize(inputImagePath);
    imageConfig = { aspect_ratio: nearestAspectRatio(width, height), ...imageConfig };
  }

  const response = await client.chat.send({
    chatGenerationParams: {
      model,
      messages: [
        {
          role: "user",
          content: [
            {
              type: "image_url" as const,
              imageUrl: { url: imageDataUrl },
            },
            {
              type: "text" as const,
              text: prompt,
            },
          ],
        },
      ],
      modalities,
      ...(imageConfig && { imageConfig }),
    },
  });

  if ("choices" in response) {
    return extractImages(response);
  }

  throw new Error("Unexpected response format from API");
}

export async function restoreImage(
  inputImagePath: string,
  prompt = "Restore and enhance this image. Improve clarity, remove artifacts, and enhance details.",
  options: ImageOptions = {},
): Promise<ImageResult[]> {
  return editImage(inputImagePath, prompt, options);
}
