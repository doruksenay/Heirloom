## Test rig: a reference adult (1.75 m, feet at the origin, +Y up, -Z forward) with the 17 Heirloom bones in the
## salon prototype's layout, one body mesh whose surfaces are named by material role and that carries every
## blend shape of the export (+ the prototype's expression shapes), and empty variant meshes for the slots.
## Open test_rig.tscn in the editor to look at it; the self-test builds one per person.
extends Node3D

const REF_H := 1.75
## Model-space rest positions as fractions of the reference height (godot-export.ts REF_SEGMENTS).
const REST := {
	"hips": Vector3(0, 0.51, 0), "spine": Vector3(0, 0.56, 0), "chest": Vector3(0, 0.66, 0), "neck": Vector3(0, 0.82, 0),
	"head": Vector3(0, 0.86, 0),
	"thigh_l": Vector3(0.055, 0.51, 0), "shin_l": Vector3(0.055, 0.275, 0), "foot_l": Vector3(0.055, 0.04, 0),
	"thigh_r": Vector3(-0.055, 0.51, 0), "shin_r": Vector3(-0.055, 0.275, 0), "foot_r": Vector3(-0.055, 0.04, 0),
	"upper_l": Vector3(0.11, 0.8, 0), "fore_l": Vector3(0.11, 0.63, 0), "hand_l": Vector3(0.11, 0.48, 0),
	"upper_r": Vector3(-0.11, 0.8, 0), "fore_r": Vector3(-0.11, 0.63, 0), "hand_r": Vector3(-0.11, 0.48, 0),
}
const PARENT := {"hips": "", "spine": "hips", "chest": "spine", "neck": "chest", "head": "neck",
	"thigh_l": "hips", "shin_l": "thigh_l", "foot_l": "shin_l", "thigh_r": "hips", "shin_r": "thigh_r", "foot_r": "shin_r",
	"upper_l": "chest", "fore_l": "upper_l", "hand_l": "fore_l", "upper_r": "chest", "fore_r": "upper_r", "hand_r": "fore_r"}
const HEAD_TOP := 0.14   # head bone to crown, fraction of height
const ROLES := ["skin", "lips", "hair", "brows", "facial_hair", "iris", "top", "bottom", "shoes", "accent", "glasses_frame"]
const VARIANTS := {
	"hair_back": ["long", "bun", "curly"], "hair_front": ["short", "long", "bun", "curly"],
	"facial_hair": ["stubble", "moustache", "beard"], "glasses": ["round", "rect"],
	"headwear": ["headscarf", "cap", "wrap"], "outfit": ["casual", "smart", "work", "sport", "traditional", "baby"],
}

var skel: Skeleton3D
var body: MeshInstance3D

func _ready() -> void:
	if skel == null:
		build(["face_round", "jaw_wide", "age_lines"])

## Builds the rig under this node. `shapes` = blend shape names for the body mesh.
func build(shapes: Array) -> void:
	skel = Skeleton3D.new()
	skel.name = "skeleton"
	add_child(skel)
	var order: Array = REST.keys()
	for b in order:
		skel.add_bone(b)
	for b in order:
		var i := skel.find_bone(b)
		var par: String = PARENT[b]
		var off: Vector3 = REST[b] * REF_H
		if par != "":
			skel.set_bone_parent(i, skel.find_bone(par))
			off -= REST[par] * REF_H
		skel.set_bone_rest(i, Transform3D(Basis(), off))
	skel.reset_bone_poses()
	var mesh := ArrayMesh.new()
	var all := shapes.duplicate()
	for e in ["smile", "down", "blink"]:
		if not all.has(e):
			all.append(e)
	for s in all:
		mesh.add_blend_shape(StringName(s))
	mesh.blend_shape_mode = Mesh.BLEND_SHAPE_MODE_RELATIVE
	for k in ROLES.size():
		var v := PackedVector3Array([Vector3(k * 0.01, 1.0, 0), Vector3(k * 0.01 + 0.01, 1.0, 0), Vector3(k * 0.01, 1.01, 0)])
		var arr := []
		arr.resize(Mesh.ARRAY_MAX)
		arr[Mesh.ARRAY_VERTEX] = v
		var bs := []
		for s in all:
			var sa := []
			sa.resize(Mesh.ARRAY_MAX)
			sa[Mesh.ARRAY_VERTEX] = PackedVector3Array([Vector3(0, 0.001, 0), Vector3.ZERO, Vector3.ZERO])
			bs.append(sa)
		mesh.add_surface_from_arrays(Mesh.PRIMITIVE_TRIANGLES, arr, bs)
		mesh.surface_set_name(k, ROLES[k])
		var m := StandardMaterial3D.new()
		m.albedo_color = Color.MAGENTA
		mesh.surface_set_material(k, m)
	body = MeshInstance3D.new()
	body.name = "body"
	body.mesh = mesh
	skel.add_child(body)
	for slot in VARIANTS:
		for v in VARIANTS[slot]:
			var n := MeshInstance3D.new()
			n.name = "%s_%s" % [slot, v]
			skel.add_child(n)

## Crown height in metres after bone scales and the root scale.
func crown_height() -> float:
	var h := skel.find_bone("head")
	var g := skel.get_bone_global_pose(h)
	return (g * Vector3(0, HEAD_TOP * REF_H, 0)).y * scale.y

## Head height (crown - head bone) over standing height.
func head_ratio() -> float:
	var h := skel.find_bone("head")
	var g := skel.get_bone_global_pose(h)
	var crown := (g * Vector3(0, HEAD_TOP * REF_H, 0)).y
	return (crown - g.origin.y) / crown
