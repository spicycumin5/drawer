// Precomputes text embeddings for every label, so browsers only download the image model.
// Run `npm run labels` after editing src/lib/vision/taxonomy.json.
import fs from "node:fs";
import { AutoTokenizer, SiglipTextModel, env } from "@huggingface/transformers";

if (process.env.MODEL_DIR) env.localModelPath = process.env.MODEL_DIR;

const MODEL = "Marqo/marqo-fashionSigLIP";
const dir = new URL("../src/lib/vision/", import.meta.url);
const tax = JSON.parse(fs.readFileSync(new URL("taxonomy.json", dir), "utf8"));

const tokenizer = await AutoTokenizer.from_pretrained(MODEL);
const model = await SiglipTextModel.from_pretrained(MODEL, { dtype: "q8" });

async function embed(texts) {
  const inputs = tokenizer(texts, { padding: "max_length", max_length: 64, truncation: true });
  const { text_embeds } = await model(inputs);
  const [n, d] = text_embeds.dims;
  return Array.from({ length: n }, (_, i) => {
    // One signed byte per number keeps the file small; the length is restored when it's read.
    const v = text_embeds.data.slice(i * d, (i + 1) * d);
    const top = v.reduce((m, x) => Math.max(m, Math.abs(x)), 0);
    return Buffer.from(Int8Array.from(v, (x) => Math.round((x / top) * 127)).buffer).toString("base64");
  });
}

const out = { types: {}, patterns: {}, styles: {} };
const patterns = Object.entries(tax.patterns);
for (const list of Object.values(tax.types)) {
  const vecs = await embed(list.map((t) => `a photo of ${t}`));
  for (const [i, type] of list.entries()) {
    out.types[type] = vecs[i];
    // "plaid blouse" is recognized far better than "plaid" alone.
    const both = await embed(patterns.map(([, words]) => `${words} ${type}`));
    out.patterns[type] = Object.fromEntries(patterns.map(([name], k) => [name, both[k]]));
  }
}
const styleVecs = await embed(Object.values(tax.styles));
Object.keys(tax.styles).forEach((s, i) => (out.styles[s] = styleVecs[i]));

fs.mkdirSync(new URL("../../../public/", dir), { recursive: true });
const file = new URL("../../../public/label-embeddings.json", dir);
fs.writeFileSync(file, JSON.stringify(out));
console.log(`Wrote ${(fs.statSync(file).size / 1024).toFixed(0)} KB`);
