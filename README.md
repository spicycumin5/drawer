# Drawer

Turn outfit photos into a closet that works together.

- `npm run dev` runs the app while developing; `npm run build` then `npm start` runs the finished version. Open http://localhost:3000.
- `npm test`, `npm run typecheck` and `npm run lint` check the code.
- `npm run labels` rebuilds `public/label-embeddings.json`. Run it after editing `src/lib/vision/taxonomy.json`.

Photos are read in the browser by three open models, downloaded from Hugging Face on first use:

- [YOLOS Fashionpedia](https://huggingface.co/valentinafevu/yolos-fashionpedia) (MIT) finds the pieces, using its [ONNX conversion](https://huggingface.co/onnx-community/yolos-fashionpedia-ONNX).
- [SAM 2.1 Tiny](https://huggingface.co/facebook/sam2.1-hiera-tiny) (Apache 2.0) cuts each piece out, using its [ONNX conversion](https://huggingface.co/onnx-community/sam2.1-hiera-tiny-ONNX).
- [Marqo-FashionSigLIP](https://huggingface.co/Marqo/marqo-fashionSigLIP) (Apache 2.0) picks type, pattern and style.

Color is measured from the cut-out fabric. For now, outfits are saved only in the browser that added them.
