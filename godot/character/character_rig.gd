## Puts one Heirloom character export (a person Dictionary from HeirloomCharacterData) on a rig:
##   - bone pose scales (skeleton.bones, local, by Heirloom bone name or Godot humanoid-profile name),
##   - root scale to the person's height (skeleton.rootScale; off with {"apply_root": false} when the rig
##     already scales itself to height, as the salon prototype's person.gd does),
##   - blend shapes by name on every given MeshInstance3D (shapes the mesh lacks are skipped; expression
##     shapes smile/down/blink are never touched),
##   - material colours per surface role (surface name, else material resource_name, else options.surface_roles),
##   - slot variants: children named <slot mesh>_<variant> (glasses_round, facial_hair_beard, hair_front_long ...)
##     are shown for the person's variant and hidden otherwise.
## Returns a report Dictionary (what was set, what the rig lacks) so a caller or test can see what attached.
class_name HeirloomCharacterRig
extends RefCounted

const Data := preload("character_data.gd")

const BONES := ["hips", "spine", "chest", "neck", "head", "thigh_l", "shin_l", "foot_l", "thigh_r", "shin_r", "foot_r",
	"upper_l", "fore_l", "hand_l", "upper_r", "fore_r", "hand_r"]
const HUMANOID := {
	"hips": "Hips", "spine": "Spine", "chest": "Chest", "neck": "Neck", "head": "Head",
	"thigh_l": "LeftUpperLeg", "shin_l": "LeftLowerLeg", "foot_l": "LeftFoot",
	"thigh_r": "RightUpperLeg", "shin_r": "RightLowerLeg", "foot_r": "RightFoot",
	"upper_l": "LeftUpperArm", "fore_l": "LeftLowerArm", "hand_l": "LeftHand",
	"upper_r": "RightUpperArm", "fore_r": "RightLowerArm", "hand_r": "RightHand",
}
const EXPRESSION_SHAPES := ["smile", "down", "blink"]
## Surface / material names that mean a role (prototype names on the left).
const ROLE_ALIASES := {"mouth": "lips", "eyes": "iris", "collar": "accent", "beard": "facial_hair", "frame": "glasses_frame"}
const ROLES := ["skin", "lips", "hair", "brows", "facial_hair", "iris", "top", "bottom", "shoes", "accent", "glasses_frame"]
## Slot meshes that have variants (GODOT_SLOTS in godot-export.ts).
const VARIANT_SLOTS := {"hairBack": "hair_back", "hairFront": "hair_front", "facialHair": "facial_hair",
	"glasses": "glasses", "headwear": "headwear", "outfit": "outfit"}

## Colour for each material role.
static func role_colors(p: Dictionary) -> Dictionary:
	var c: Dictionary = p.get("colors", {})
	var w: Dictionary = p.get("wardrobe", {})
	var out := {
		"skin": Color(str(c.get("skin", "#D9A27E"))),
		"lips": Color(str(c.get("lips", "#9A5A4A"))),
		"hair": Color(str(c.get("hair", "#3B2418"))),
		"brows": Color(str(c.get("brows", "#2B1B12"))),
		"facial_hair": Color(str(c.get("facialHair", c.get("hair", "#3B2418")))),
		"iris": Color(str(c.get("iris", "#4A2E1E"))),
		"top": Color(str(w.get("top", "#A8553A"))),
		"bottom": Color(str(w.get("bottom", "#3B2C26"))),
		"shoes": Color(str(w.get("shoes", "#4A2E24"))),
		"accent": Color(str(w.get("accent", "#EFE2C8"))),
	}
	var g: Variant = p.get("glasses")
	if typeof(g) == TYPE_DICTIONARY:
		out["glasses_frame"] = Color(str(g.get("color", "#1C1622")))
	return out

static func find_bone(skel: Skeleton3D, name: String) -> int:
	var i := skel.find_bone(name)
	if i < 0 and HUMANOID.has(name):
		i = skel.find_bone(HUMANOID[name])
	return i

static func _role_of(mi: MeshInstance3D, surface: int, options: Dictionary) -> String:
	var name := ""
	var roles: Dictionary = options.get("surface_roles", {})
	if roles.has(str(mi.name)) and surface < (roles[str(mi.name)] as Array).size():
		name = str(roles[str(mi.name)][surface])
	if name == "" and mi.mesh is ArrayMesh:
		name = str((mi.mesh as ArrayMesh).surface_get_name(surface))
	if name == "":
		var m := mi.mesh.surface_get_material(surface)
		if m != null:
			name = m.resource_name
	name = name.to_lower()
	name = ROLE_ALIASES.get(name, name)
	return name if ROLES.has(name) else ""

## Applies `p` to the rig. options: root (Node3D), apply_root (true), apply_bones (true), apply_hips (true:
## hips pose position = rest * skeleton.hipsHeight; false when the rig places the hips itself), materials (true),
## slots (true), surface_roles ({mesh node name: [role per surface]}).
static func apply(p: Dictionary, skel: Skeleton3D, meshes: Array = [], options: Dictionary = {}) -> Dictionary:
	var rep := {"ok": true, "errors": PackedStringArray(), "bones_set": PackedStringArray(), "bones_missing": PackedStringArray(),
		"shapes_set": PackedStringArray(), "shapes_missing": PackedStringArray(), "materials_set": PackedStringArray(),
		"slots_shown": PackedStringArray(), "slots_hidden": PackedStringArray(), "root_scale": 1.0}
	var errs := Data.validate_person(p)
	if not errs.is_empty():
		rep.ok = false
		rep.errors = errs
		return rep
	var sk: Dictionary = p.skeleton
	# --- bones
	if options.get("apply_bones", true) and skel != null:
		var bones: Dictionary = sk.bones
		for b in bones:
			var i := find_bone(skel, b)
			if i < 0:
				rep.bones_missing.append(b)
				continue
			var v: Array = bones[b]
			skel.set_bone_pose_scale(i, Vector3(float(v[0]), float(v[1]), float(v[2])))
			rep.bones_set.append(b)
		# the root bone is not moved by scales: lift/lower the hips so the scaled legs reach the floor
		var hi := find_bone(skel, "hips")
		if hi >= 0 and options.get("apply_hips", true):
			var rest := skel.get_bone_rest(hi).origin
			skel.set_bone_pose_position(hi, Vector3(rest.x, rest.y * float(sk.get("hipsHeight", 1.0)), rest.z))
	# --- root
	var root: Node3D = options.get("root", null)
	if root != null and options.get("apply_root", true):
		root.scale = Vector3.ONE * float(sk.rootScale)
		rep.root_scale = float(sk.rootScale)
	# --- blend shapes and materials
	var shapes: Dictionary = p.blendShapes
	var cols := role_colors(p)
	var seen := {}
	for m in meshes:
		var mi := m as MeshInstance3D
		if mi == null or mi.mesh == null:
			continue
		for s in shapes:
			if EXPRESSION_SHAPES.has(s):
				continue
			var idx := mi.find_blend_shape_by_name(StringName(s))
			if idx >= 0:
				mi.set_blend_shape_value(idx, float(shapes[s]))
				seen[s] = true
		if options.get("materials", true):
			for sf in mi.mesh.get_surface_count():
				var role := _role_of(mi, sf, options)
				if role == "" or not cols.has(role):
					continue
				var base := mi.get_active_material(sf)
				var mat: StandardMaterial3D = (base.duplicate() as StandardMaterial3D) if base is StandardMaterial3D else StandardMaterial3D.new()
				mat.albedo_color = cols[role]
				mat.resource_name = role
				mi.set_surface_override_material(sf, mat)
				rep.materials_set.append("%s:%d=%s" % [mi.name, sf, role])
	for s in shapes:
		if seen.has(s):
			rep.shapes_set.append(s)
		elif not meshes.is_empty():
			rep.shapes_missing.append(s)
	# --- slot variants
	if options.get("slots", true) and skel != null:
		var slots: Dictionary = p.slots
		var nodes: Array = skel.find_children("*", "Node3D", true, false)
		for slot in VARIANT_SLOTS:
			var prefix: String = VARIANT_SLOTS[slot] + "_"
			var want := ""
			if slots.has(slot):
				want = prefix + str(slots[slot].get("variant", ""))
			for n in nodes:
				var nm := str(n.name)
				if not nm.begins_with(prefix):
					continue
				# hair_back_x vs hair_ (no clash: prefixes are whole slot mesh names)
				var on := nm == want
				(n as Node3D).visible = on
				if on:
					rep.slots_shown.append(nm)
				else:
					rep.slots_hidden.append(nm)
	return rep
