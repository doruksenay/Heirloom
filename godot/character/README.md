# Heirloom character add-on for Godot 4.8 (`heirloom.chargodot/1.0`)

One character contract for the 2D portrait builder and the Godot 3D scenes. The game writes it
(`src/engine/character/godot-export.ts`, `exportForGodot(state, ids?)`); this folder reads it and puts it on a rig.
Every value is a pure function of the save (`CharacterAt` from `lookAt`): no game RNG, no clock. The same person gives
the same numbers in every export, before and after an heir handover.

```
godot/character/
  character_data.gd      HeirloomCharacterData: parse JSON, version gate, required fields
  character_rig.gd       HeirloomCharacterRig.apply(person, skeleton, meshes, options) -> report
  samples/*.json         family exports from scripts/character/export-godot.ts (real game code, seeded)
  tests/test_rig.gd/.tscn  reference rig (17 bones, every blend shape, role-named surfaces, slot variants)
  tests/selftest.gd      headless self-test; tests/run_selftest.sh runs it in a throwaway project
```

Install: copy the folder to `res://addons/heirloom_character/` (the test scene expects that path). No editor plugin,
no autoload. Make samples: `npx vite-node scripts/character/export-godot.ts [outDir] [families] [seed]`.
Self-test: `godot/character/tests/run_selftest.sh /path/to/godot` (prints `SELFTEST pass=N fail=M`).

## Version rule

`schema` is `heirloom.chargodot/MAJOR.MINOR` on the family and on every person. `check_version` refuses any MAJOR other
than 1 (names or meanings changed) and accepts every 1.x (a MINOR only adds optional fields; readers ignore unknown
fields). Renaming a bone, blend shape, role or slot mesh below = MAJOR bump in `schema.ts`.

## Person fields (1.0)

| field | meaning |
|---|---|
| `id`, `name.{first,last,full}`, `born`, `alive` | from the save |
| `age`, `stage` | age now (or at death); `baby` <3, `child` <13, `teen` <20, `adult` <45, `middle` <65, `old` |
| `gender`, `heightCm`, `build` | height on the growth curve; build 0 slim .. 1 heavy (dna frame moved by fitness) |
| `colors.skin` / `skinTone` | one of the 6 Avatar SKIN tones (`#F3CDB0 #E2B08C #D9A27E #B57A55 #8A5A3C #5E3B27`) |
| `colors.hair` | hair as shown: dye, or natural moved towards grey `#BDB6AE` by `hair.grey` |
| `colors.{hairNatural,brows,facialHair,iris,lips}` | derived colours (brows = hair darkened 25%) |
| `hair.{style,styleBasic,texture,colorName,dyed,grey,loss}` | `styleBasic` = prototype's `short/long/bun/curly/bald` |
| `face.*` | expressed gene options (names from `genes.ts`), `freckles`, `lines` 0..1 |
| `facialHair`, `glasses{shape,frame,color}`, `makeup`, `headwear` | preferences in effect at this age |
| `wardrobe.{style,palette,top,bottom,shoes,accent}` | outfit family + colours (palette from the salon samples) |
| `marks[]` | `{type, at, from, node: "mark_<type>_<anchor>"}` |
| `skeleton` | see below |
| `blendShapes` | every name in the table below, 0..1 |
| `slots` | per PART_SLOT shown: `{mesh, variant, part}` (`part` = pinned 2D part id when the resolver pinned one) |
| `family.{birth,raisedBy}` | birth parents' ids (null = unknown), social parents |

## Skeleton

Proportions are measured against one adult reference figure 175 cm tall, root at the feet, +Y up, bones with
identity rest rotations (the salon prototype's `person.gd` layout). Reference chain as fractions of height:
ankle 0.04, shin 0.235, thigh 0.235 (hips at 0.51), hips 0.05, spine 0.10, chest 0.16, neck 0.04, head bone to crown
0.14. Per age (keys 0, 3, 8, 13, 18, 65, 90; linear between) the head, legs, neck, arms and chubbiness change: a baby's
head is 0.25 of the height and legs 0.36; adult 0.14 and 0.51. Fractions are renormalised, so factors never change
the height; `rootScale` does.

| key | apply as |
|---|---|
| `skeleton.rootScale` | uniform scale of the person root = heightCm / 175 |
| `skeleton.hipsHeight` | hips bone pose position = rest × (1, hipsHeight, 1) (root bones are not moved by scales) |
| `skeleton.bones.<bone>` | `Skeleton3D.set_bone_pose_scale` (LOCAL: segment ÷ parent segment, since scale is inherited) |
| `skeleton.segments.<bone>` | wanted GLOBAL factor [girth x, length y, depth z] (for rigs that scale differently) |

Bones (Heirloom name → Godot `SkeletonProfileHumanoid` name; the rig tries both):

| Heirloom | humanoid | | Heirloom | humanoid |
|---|---|---|---|---|
| `hips` | Hips | | `upper_l` / `upper_r` | LeftUpperArm / RightUpperArm |
| `spine` | Spine | | `fore_l` / `fore_r` | LeftLowerArm / RightLowerArm |
| `chest` | Chest | | `hand_l` / `hand_r` | LeftHand / RightHand |
| `neck` | Neck | | `thigh_l` / `thigh_r` | LeftUpperLeg / RightUpperLeg |
| `head` | Head | | `shin_l` / `shin_r` | LeftLowerLeg / RightLowerLeg |
| | | | `foot_l` / `foot_r` | LeftFoot / RightFoot |

Girth: build 0..1 widens torso ±18% and limbs ±14%; babies/children are chubbier (1.28 at birth → 1.0 at 13); adult
men +5% shoulders, women +5% hips. The head stays as wide as it is tall.

## Blend shapes

All weights 0..1, 0 = neutral sculpt. A mesh without a shape skips it. The rig never writes the prototype's
expression shapes `smile`, `down`, `blink`.

| group | names | from |
|---|---|---|
| face | `face_round` `face_long` `face_square` `face_heart` | faceShape (square, round, oval = neutral, long) |
| jaw | `jaw_wide` `jaw_narrow` `jaw_strong` `jaw_soft` | jaw (strong, soft, narrow) |
| eyes | `eye_round` `eye_almond` `eye_hooded` `eye_narrow` `eye_upturned` `eye_downturned` | eyeShape (monolid = narrow .6 + hooded .4, almond, round, hooded, downturned) |
| brows | `brow_thick` `brow_thin` `brow_arched` `brow_straight` | brow (thick, arched, straight, thin) |
| nose | `nose_wide` `nose_narrow` `nose_long` `nose_short` `nose_hooked` `nose_button` | nose (wide, aquiline = hooked, straight = narrow .4, button, narrow) |
| mouth | `mouth_full` `mouth_thin` `mouth_wide` `mouth_small` | mouth (full, wide, medium = neutral, thin) |
| ears | `ears_big` `ears_small` `ears_out` | ears (protruding = out, free / attached = neutral) |
| age | `age_baby` `age_lines` `age_sag` | 1 − age/13; `lines` 0..1; sag from 55 |
| body | `body_heavy` `body_slim` | build above / below 0.5 |
| hair | `hair_loss` | hairLoss 0..1 (crown thinning on the hair meshes) |

Under 13 the inherited face shapes are softened (× 1 − 0.6 × age_baby): a baby's face reads as a baby's.
Options are matched by word, so a new gene option such as `wide-flat` maps without code changes; the TS test fails
when a gene option matches no word and is not declared neutral.

## Material roles

A surface's role is its surface name (`ArrayMesh.surface_set_name`), else its material `resource_name`, else
`options.surface_roles[mesh_name][i]`. Prototype names are aliased: `mouth` → `lips`, `eyes` → `iris`, `collar` → `accent`.

| role | colour |
|---|---|
| `skin` | `colors.skin` |
| `lips` | `colors.lips` |
| `hair` | `colors.hair` |
| `brows` | `colors.brows` |
| `facial_hair` | `colors.facialHair` |
| `iris` | `colors.iris` |
| `top` / `bottom` / `shoes` / `accent` | `wardrobe.*` |
| `glasses_frame` | `glasses.color` |

## PART_SLOTS → Godot (one vocabulary for 2D files and 3D nodes)

Variant meshes are children of the Skeleton3D named `<mesh>_<variant>`; the rig shows the person's variant and hides
the rest. 2D parts keep their ids (`eyes.almond.01`); a 3D part names its node in the manifest's `godot.mesh` /
`godot.blendShape`.

| slot | Godot mesh node | blend shapes | material role | variants / note |
|---|---|---|---|---|
| `back` | (none) | | | 2D backdrop only; 3D uses the room |
| `hairBack` | `hair_back` | `hair_loss` | `hair` | `hair_back_long` / `_bun` / `_curly` (none for short/bald) |
| `body` | `body` | `body_*` | `skin` | skinned body; bone scales give height and proportions |
| `outfit` | `outfit` | | `top` `bottom` `shoes` `accent` | `outfit_casual` / `_smart` / `_work` / `_sport` / `_traditional` / `_baby` |
| `neck` | `body` | | `skin` | part of the body mesh (neck bone) |
| `head` | `head` | `face_*` `jaw_*` | `skin` | head base |
| `ears` | `head` | `ears_*` | `skin` | shapes on the head mesh |
| `eyes` | `head` | `eye_*` | `iris` | iris surface recoloured |
| `brows` | `head` | `brow_*` | `brows` | brow surface = hair colour darkened |
| `nose` | `head` | `nose_*` | `skin` | |
| `mouth` | `head` | `mouth_*` (+ expression `smile`) | `lips` | |
| `marks` | `head` | | `skin` | decals `mark_<type>_<anchor>` at manifest anchors |
| `lines` | `head` | `age_lines` `age_sag` `age_baby` | `skin` | (+ normal-map strength = age_lines) |
| `facialHair` | `facial_hair` | | `facial_hair` | `facial_hair_stubble` / `_moustache` / `_beard` |
| `hairFront` | `hair_front` | `hair_loss` | `hair` | `hair_front_short` / `_long` / `_bun` / `_curly` |
| `glasses` | `glasses` | | `glasses_frame` | `glasses_round` / `_rect` |
| `headwear` | `headwear` | | `accent` | `headwear_headscarf` / `_cap` / `_wrap` |

## Using it from the salon prototype's `person.gd` (prototype not changed here)

`person.gd` builds its own 17-bone skeleton with these bone names and one skinned mesh with one surface per colour
role, and already scales the template to height and places the hips by IK. So it applies bones, shapes and colours,
not the root scale or the hips:

```gdscript
const CharData := preload("res://addons/heirloom_character/character_data.gd")
const CharRig := preload("res://addons/heirloom_character/character_rig.gd")

# in setup(), instead of the hard-coded height:  height = float(export_person.heightCm) / 100.0
# in _build(), after each add_surface_from_arrays:  mesh.surface_set_name(mesh.get_surface_count() - 1, r)
# after _build():
var rep := CharRig.apply(export_person, skel, [skin_mi], {"apply_root": false, "apply_hips": false})
hips_pos = rest_pos[HIPS] * Vector3(1, float(export_person.skeleton.hipsHeight), 1)
```

Notes: (1) use one adult template for every age once bone scales are on (the child template `Can.glb` already has
child proportions and would get them twice); (2) `thigh_len`/`shin_len`/`hand_drop` are measured from rest, so
multiply them by the thigh/shin/arm `segments` y factors for the IK; (3) the prototype's `look` hexes map to
`colors.skin`, `colors.hair`, `wardrobe.top/bottom/shoes` (`hair_style` = `hair.styleBasic`).
