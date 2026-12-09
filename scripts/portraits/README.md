# Painted portraits: production notes

The pool is a list of **identities** (`src/content/portraits/identities.ts`): one fictional person drawn at six
stages (baby, child, teen, adult, middle, old). Images live in `src/ui/portraits/img/<id>-<stage>.webp`
(192 px, transparent, ~7–10 KB). The halo and the ring are CSS (`.portrait` in `src/ui/styles.css`), so one image
works on every theme. The engine picks an identity by gender and exact skin tone (`src/engine/portraits.ts`) and
stores it on the person, so saves keep their faces when the pool grows.

Style is locked (portrait review, Dec 2026). Do not regenerate for perfection.

## Pipeline (one identity ≈ 37 Recraft credits)

1. **Adult anchor**: Recraft `generate_image`, custom style **Heirloom Portrait**
   (`835beffd-73eb-42a2-bc9c-dc56a1508a52`, recraftv4_1_raster), 2 credits. The style bakes a halo circle; keep it.
2. **Other ages**: Recraft `image_edit`, model `nano_banana_2p1` (7 credits), inputs = previous stage + one golden
   style reference (adult→middle: man-65; middle→old: grandpa-78; adult→teen: teen-17; teen→child: girl-9;
   child→baby: baby). Chain: middle and old from the anchor side, teen from the anchor, child from the teen,
   baby from the child. Run calls **one at a time**: parallel calls time out and a timed-out call can still charge.
   Save every result's URL (`img.recraft.ai/...`): the sandbox cannot upload, so a lost URL means a stage cannot be
   edited again.
3. **Cut-out, balance, export**: `scripts/portraits/process.sh <id> <prefix> <ages>` runs `cutout.py` (rembg
   isnet-general-use + alpha hardening), `balance.py` (pulls each stage's skin chroma to the identity median) and
   `export.py` (72 % crop toward the face, 192 px WebP q82).
4. Add the identity to `identities.ts`; `tests/portraits.test.ts` checks files, ids, tones and that every
   gender × skin tone has at least one identity.
5. Look at it: `npm run dev` → `/portraits/` (all themes, sizes, frame kinds, a real family).

## Prompt patterns

Anchor: `Head and shoulders portrait of an original fictional <origin> <man|woman>, <age> years old, front view,
looking at viewer. <face shape>, <nose>, <brows>, <hair>, <build: neck and shoulders>, <mark>. Realistic everyday
person, natural proportions, not a handsome model. Calm neutral expression, mouth closed. <skin> skin. <outfit>.`

Age step: `Same <man|woman> as image 1 at age <N>: <what changes>, same <identity features>, same skin tone,
<mark> on the <left|right> side of the image. Keep framing. Style of image 2. <outfit>.`
Short prompts time out less often than long ones.

Teen: `as a <build> 15-year-old: clearly a young teen, not an adult. Softer unfinished face, no stubble, thin neck,
narrow shoulders…` (the review found 16-year-olds reading as 20+).

## QA list

- Not idealized: vary face shape, nose, brows, build, hair loss, marks (review rule). Ask for "not a handsome model".
- Same identity across stages; marks stay on the same side of the image (write "on the right side of the image").
- Skin tone: compare skin lightness with the palette (`engine/skin.ts`); re-assign the tone index if the render
  lands nearer another step rather than regenerating.
- Celebrity likeness: discard and re-prompt with "original fictional character, not resembling any real person".
- Head angle 0–15°, calm expression, no brush texture, no glossy 3D or clay look.
- Read it at 44 px (`/portraits/`).

## Appearance stat (post-launch)

If the Looks stat ever changes the portrait, do it with grooming, hair, clothes and tiredness layers, never with
skin tone, age or face shape.

## Portrait engine: layers over the identities (Dec 2026)

One painted identity shows as many people: the device draws layers over it (`src/ui/portraits/compose.ts`), and
the game decides them per person (`src/engine/looks.ts`, stored as `Person.presentation`, salted per save).

- **Hair colour** follows the person's lasting looks (`Person.look.hairColor`). A child's looks come from the
  parents' before a face is picked (family resemblance), so a child of two blond parents is drawn blond even on a
  face painted dark-haired. The painting's light and shade and its local tints (amber rim, plum fill) stay; only the
  hue ramp changes. Middle age keeps some grey; old age keeps all of it.
- **Outfit colour**: ten muted colours; a lighter under-layer (a shirt under a jacket) stays a light neutral.
  Babies keep the painted clothes.
- **Glasses**: drawn from the face anchors, tilted and slid with the head turn, far arm hidden, contact shadow.
  Images already painted with glasses are listed in `src/ui/portraits/painted.json` and get no second pair.
- **Facial hair**: a painted layer per image (`src/ui/portraits/layers/<id>-<stage>.beard.webp`, ~5 KB), cut from
  an AI edit of that image by `beard_layer.py` (7 credits each; sources in
  `/mnt/project-files/portraits/engine/kaynak/URLS.md`). Recoloured with the hair. Shown only where a layer exists.
- Two people in the player's circle who must share a face (a gender × tone with few identities) are dressed apart:
  another outfit colour family and the opposite glasses.
- Nothing reads the looks stat. Skin, age and face shape never change.

After adding identities: `python3 scripts/portraits/layers.py` (masks + anchors; free, offline), and add any image
painted with glasses to `painted.json`. `tests/portrait-engine.test.ts` fails if an image has no mask or anchors.
Look at it: `npm run dev` → `/portraits/engine.html` (`?ids=ayla,emre`, `&stage=middle`, or `?family=3`).
