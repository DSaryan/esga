// Generates AI 360° views of ITC Maratha Ballroom 1 with Gemini, one at a time.
//
//   node scripts/gemini_360.mjs --list            # show the 14 shots
//   node scripts/gemini_360.mjs --models          # image models this key can use
//   node scripts/gemini_360.mjs <shot-name>       # generate one, e.g. ballroom-1-cluster-standard
//
// The key is read from .env.local (GEMINI_API_KEY=...) and never printed.
// Output: generated/360/raw/<name>.png (as Gemini returned it) and
//         generated/360/<name>.jpg (padded to 2:1 so a 360 viewer accepts it).
// Gemini cannot draw a true equirectangular sphere; these are AI
// representative images, to be replaced by real 360 photos.
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const require = createRequire(process.env.IMGTOOLS ? path.join(process.env.IMGTOOLS, 'x.js') : import.meta.url);
const OUT = path.join(ROOT, 'generated/360');
const REF = path.join(ROOT, 'assets');
const MODEL = process.env.GEMINI_IMAGE_MODEL || 'gemini-3-pro-image-preview';

function apiKey() {
  const env = fs.readFileSync(path.join(ROOT, '.env.local'), 'utf8');
  const m = env.match(/^\s*GEMINI_API_KEY\s*=\s*"?([^"\n]+)"?\s*$/m);
  if (!m) throw new Error('GEMINI_API_KEY not found in .env.local');
  return m[1].trim();
}

// ---------------------------------------------------------------------------
// The room. Taken from the hotel's own Ballroom photos and floor plan.
const ROOM = `ITC Maratha Mumbai, Ballroom 1: a rectangular luxury hotel ballroom, 65 ft long x 37.5 ft wide,
13 ft clear ceiling. Keep the architecture EXACTLY as in the reference photos: patterned beige-gold carpet
with a dark marble border, cream wall panels with crimson inset panels and dark carved wooden pilasters,
recessed coffered ceiling with brass-and-amber glass chandeliers in a row along the centre, warm wall sconces.
At one short end: a low stage (18 x 12 ft, 1.5 ft high) with a wide plain white projection screen and a dark
wooden lectern. At the opposite short end: the double entrance doors. No people.`;

const CAMERA = `Camera: 360 degree equirectangular panorama, shot from the centre of the hall at 5 ft eye height,
level horizon, the stage exactly in the middle of the image, the entrance doors at the far left and far right
edges so the left and right edges join seamlessly. Photorealistic architectural photography, warm event
lighting, sharp, natural perspective, no fisheye bulge in the middle, no text, no logos, no watermark.`;

const THEMES = {
  standard: 'Standard hotel dressing: floor-length crisp white linen, fitted white chair covers, small yellow flower posies, glass water bottles and goblets.',
  'ivory-gold': 'Ivory & Gold theme: ivory floor-length linen, gold charger plates, gold chiavari chairs, tall slender gold stands with white roses and hydrangeas, votive candles.',
  'royal-maroon': 'Royal Maroon theme: deep maroon floor-length tablecloths with metallic gold runners, white chair covers with maroon satin sashes, tall gold centrepiece stands with crimson roses.',
  'pastel-floral': 'Pastel Floral theme: soft blush-pink floor-length linen, white chair covers, low lush arrangements of blush, peach and cream roses with eucalyptus.',
  'marigold-festive': 'Marigold Festive theme: saffron and marigold-yellow floor-length linen, white chair covers with saffron sashes, marigold garlands, brass urlis with floating flowers, lit diyas.',
};

const SETUPS = {
  theatre: { ref: 'Ballroom - Theatre Setup(1).jpg', text: 'Theatre setup for 120 guests: straight rows of banquet chairs in fitted BLACK stretch covers, two blocks with a central aisle, all facing the stage.' },
  classroom: { ref: 'Ballroom - Classroom Setup (1).jpg', text: 'Classroom setup for 56 guests: rows of long tables with BLACK tablecloths and black pleated skirting, white chair covers, notepads, water bottles, glasses and small yellow posies, all facing the stage, central aisle.' },
  'u-shape': { ref: 'Ballroom U Shaped Sitting - Setup (1).jpg', text: 'U-shape setup for 35 guests: tables with white cloths and white pleated skirting arranged in a U open towards the stage, white chair covers on the outside of the U only, gooseneck microphones, flowers.' },
  'board-room': { ref: 'Ballroom U Shaped Sitting - Setup (1).jpg', text: 'Board room setup for 40 guests: one long continuous rectangular conference table in the middle of the hall with white cloth and white pleated skirting, white-covered chairs all around it, table microphones, glassware, low flower runners.' },
  cluster: { ref: 'Ballroom - Cluster Setup(1).jpg', text: 'Cluster (banquet) setup for 60 guests: 10 round tables of 6 spread evenly across the hall, each with 6 chairs around it.' },
  reception: { ref: 'Ballroom - Cluster Setup(2).jpg', text: 'Standing reception for 80 guests: about 12 tall cocktail tables with floor-length linen spread across the hall, a staffed bar counter along one side wall, no seated dining tables.' },
};

const SHOTS = [
  ['theatre', 'standard'],
  ['classroom', 'standard'],
  ['u-shape', 'standard'],
  ['board-room', 'standard'],
  ...Object.keys(THEMES).map((t) => ['cluster', t]),
  ...Object.keys(THEMES).map((t) => ['reception', t]),
].map(([setup, theme]) => ({ name: `ballroom-1-${setup}-${theme}`, setup, theme }));

function promptFor({ setup, theme }) {
  const themeText =
    theme === 'standard' && (setup === 'theatre' || setup === 'classroom')
      ? '' // these setups are dressed as described in the setup line
      : THEMES[theme];
  return [
    'Create a photorealistic 360 degree panorama of this exact hotel ballroom (see reference photo).',
    ROOM,
    `Furniture: ${SETUPS[setup].text}`,
    themeText && `Decor: ${themeText}`,
    'Only the furniture and decor change; walls, carpet, ceiling, chandeliers and stage stay identical to the reference.',
    CAMERA,
  ]
    .filter(Boolean)
    .join('\n\n');
}

async function call(url, body) {
  const res = await fetch(url, {
    method: body ? 'POST' : 'GET',
    headers: { 'x-goog-api-key': apiKey(), 'Content-Type': 'application/json' },
    body: body && JSON.stringify(body),
  });
  const json = await res.json();
  if (!res.ok) throw new Error(`Gemini ${res.status}: ${json.error?.message ?? JSON.stringify(json).slice(0, 300)}`);
  return json;
}

async function listModels() {
  const json = await call('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200');
  for (const m of json.models ?? []) if (/image/i.test(m.name)) console.log(m.name.replace('models/', ''), '-', m.displayName);
}

async function generate(shot) {
  const sharp = require('sharp');
  const refPath = path.join(REF, SETUPS[shot.setup].ref);
  const ref = await sharp(refPath).resize({ width: 1600 }).jpeg({ quality: 85 }).toBuffer();
  const body = {
    contents: [{ parts: [{ text: promptFor(shot) }, { inline_data: { mime_type: 'image/jpeg', data: ref.toString('base64') } }] }],
    generationConfig: { responseModalities: ['IMAGE'], imageConfig: { aspectRatio: '21:9', imageSize: '4K' } },
  };
  console.log(`Generating ${shot.name} with ${MODEL}…`);
  const json = await call(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, body);
  const part = json.candidates?.[0]?.content?.parts?.find((p) => p.inlineData || p.inline_data);
  if (!part) throw new Error(`No image returned: ${JSON.stringify(json).slice(0, 400)}`);
  const data = Buffer.from((part.inlineData ?? part.inline_data).data, 'base64');

  fs.mkdirSync(path.join(OUT, 'raw'), { recursive: true });
  const rawPath = path.join(OUT, 'raw', `${shot.name}.png`);
  fs.writeFileSync(rawPath, data);

  // Pad to 2:1 for the 360 viewer: stretch the top and bottom rows (ceiling
  // and carpet) into the missing strips so there are no black bands.
  const img = sharp(data);
  const { width, height } = await img.metadata();
  const pad = Math.max(0, Math.round((width / 2 - height) / 2));
  let out = data;
  if (pad > 0) {
    const strip = Math.max(4, Math.round(height * 0.04));
    const top = await sharp(data).extract({ left: 0, top: 0, width, height: strip }).resize(width, pad, { fit: 'fill' }).blur(20).toBuffer();
    const bottom = await sharp(data).extract({ left: 0, top: height - strip, width, height: strip }).resize(width, pad, { fit: 'fill' }).blur(20).toBuffer();
    out = await sharp({ create: { width, height: height + pad * 2, channels: 3, background: '#000' } })
      .composite([
        { input: top, top: 0, left: 0 },
        { input: data, top: pad, left: 0 },
        { input: bottom, top: pad + height, left: 0 },
      ])
      .jpeg({ quality: 88 })
      .toBuffer();
  } else {
    out = await sharp(data).jpeg({ quality: 88 }).toBuffer();
  }
  const jpgPath = path.join(OUT, `${shot.name}.jpg`);
  fs.writeFileSync(jpgPath, out);
  console.log(`Saved ${path.relative(ROOT, rawPath)} (${width}x${height}) and ${path.relative(ROOT, jpgPath)}`);
}

const arg = process.argv[2];
if (!arg || arg === '--list') SHOTS.forEach((s, i) => console.log(String(i + 1).padStart(2), s.name));
else if (arg === '--models') await listModels();
else if (arg === '--prompt') console.log(promptFor(SHOTS.find((s) => s.name === process.argv[3])));
else {
  const shot = SHOTS.find((s) => s.name === arg);
  if (!shot) throw new Error(`Unknown shot ${arg}. Use --list.`);
  await generate(shot);
}
