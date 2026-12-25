# Drawer

Turn outfit photos into a closet that works together.

- `npm run dev` runs the app while developing; `npm run build` then `npm start` runs the finished version. Open http://localhost:3000.
- `npm test`, `npm run typecheck` and `npm run lint` check the code.
- `npm run labels` rebuilds `public/label-embeddings.json`. Run it after editing `src/lib/vision/taxonomy.json`.

Drawer is a personal app that runs on your own PC. Claude names the pieces in each photo you add, through [Claude Code](https://claude.com/claude-code) signed in with your own plan, so photos are sent to Anthropic. Install Claude Code and sign in once before starting. The app answers only on this PC, because a personal plan can't be used for other people.

If Claude isn't available, the photo is read in the browser instead. Open models, downloaded from Hugging Face on first use, do that and all of the cutting out:

- [YOLOS Fashionpedia](https://huggingface.co/valentinafevu/yolos-fashionpedia) (MIT) finds the pieces, using its [ONNX conversion](https://huggingface.co/onnx-community/yolos-fashionpedia-ONNX).
- [SAM 2.1 Tiny](https://huggingface.co/facebook/sam2.1-hiera-tiny) (Apache 2.0) cuts each piece out, using its [ONNX conversion](https://huggingface.co/onnx-community/sam2.1-hiera-tiny-ONNX).
- [Marqo-FashionSigLIP](https://huggingface.co/Marqo/marqo-fashionSigLIP) (Apache 2.0) picks type, pattern and style.

Color is measured from the cut-out fabric.

## Accounts

Without any setup, everything is saved in the browser that added it. If this ever becomes a shared app, accounts can be turned on, which also turns Claude off. Use a free [Supabase](https://supabase.com) project:

1. In the project's SQL Editor, paste in `supabase/setup.sql` and run it.
2. In the Authentication settings, turn off **Allow new users to sign up**. This is what makes Drawer invite-only.
3. In the Authentication email templates, add `{{ .Token }}` to the **Magic Link** template, so the email shows the sign-in code.
4. Under Authentication, Users, invite yourself with **Add user**, then **Send invitation**. Open the emailed link once to confirm.
5. Copy `.env.example` to `.env.local` and fill in the project URL and publishable key. Then rebuild and start the app.

Supabase's built-in email only reaches members of the project's own team, two messages an hour. Connect an email service under its SMTP settings before inviting anyone else.

`supabase/setup.test.ts` checks that one person can't reach another's data. `supabase/fake.ts` is a stand-in server used only by the tests.
