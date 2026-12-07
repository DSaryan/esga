// Photo flower heads for the 3D decor, generated with Gemini on a chroma-green
// background so they can be cut out (scripts/flower_atlas.py builds the atlas).
//
//   node scripts/gemini_flowers.mjs              # all flower types and views
//   node scripts/gemini_flowers.mjs red-rose-top # just one
//
// The key is read from .env.local (GEMINI_API_KEY=...) and never printed.
// Output: generated/flowers/raw/<name>.png
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const OUT = path.join(ROOT, 'generated/flowers/raw');
const MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3-pro-image-preview';

function apiKey() {
  const env = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8');
  const m = env.match(/^\s*GEMINI_API_KEY\s*=\s*"?([^"\n]+)"?\s*$/m);
  if (!m) throw new Error('GEMINI_API_KEY not found in .env.local');
  return m[1].trim();
}

const FLOWERS = {
  'red-rose': 'fresh deep red garden roses, fully open blooms with velvety petals, a tight spiral heart and outer petal edges rolled back',
  'white-rose': 'fresh pure white roses, fully open blooms with soft petals, a tight spiral heart and outer petal edges rolled back',
  'marigold-orange': 'fresh bright orange African marigold (Tagetes erecta) flower heads, dense ruffled pompoms of many small petals',
  'marigold-yellow': 'fresh golden yellow African marigold (Tagetes erecta) flower heads, dense ruffled pompoms of many small petals',
};
const VIEWS = {
  top: 'every head photographed straight from above, face-on, so its centre faces the camera',
  side: 'every head photographed from the side at a three-quarter angle, showing the cup shape of the bloom and a little green calyx at the base',
};

const prompt = (flower, view) =>
  [
    `Studio photograph of exactly nine separate ${FLOWERS[flower]}.`,
    `${VIEWS[view][0].toUpperCase()}${VIEWS[view].slice(1)}.`,
    'Cut flower heads only: no stems, no leaves, no vase. Arrange them in a neat three by three grid with wide gaps,',
    'so no head touches another head or the edge of the image. All heads roughly the same size.',
    'Background: perfectly flat, uniform pure chroma-key green (#00FF00), with no gradient, no shadow, no reflection and no green spill on the petals.',
    'Photorealistic macro photography, soft even diffused light, sharp focus on every head, natural true colours. No text, no watermark.',
  ].join(' ');

async function generate(flower, view) {
  const name = `${flower}-${view}`;
  const file = path.join(OUT, `${name}.png`);
  if (fs.existsSync(file) && !process.env.FORCE) return console.log(`skip ${name} (exists)`);
  const body = {
    contents: [{ parts: [{ text: prompt(flower, view) }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '1:1', imageSize: '2K' } },
  };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: 'POST',
    headers: { 'x-goog-api-key': apiKey(), 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${json.error?.message ?? JSON.stringify(json).slice(0, 300)}`);
  const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data);
  if (!part) throw new Error(`${name}: no image in the reply`);
  fs.mkdirSync(OUT, { recursive: true });
  fs.writeFileSync(file, Buffer.from((part.inlineData ?? part.inline_data).data, 'base64'));
  console.log(`ok ${name}`);
}

const only = process.argv[2];
for (const flower of Object.keys(FLOWERS))
  for (const view of Object.keys(VIEWS)) {
    if (only && only !== `${flower}-${view}`) continue;
    try {
      await generate(flower, view);
    } catch (e) {
      console.error(`fail ${flower}-${view}: ${e.message}`);
    }
  }
