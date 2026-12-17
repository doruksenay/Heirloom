## Headless self-test of the Heirloom character add-on.
##   godot --headless --path <project> --script res://addons/heirloom_character/tests/selftest.gd
## (run_selftest.sh makes a throwaway project and does this). Loads every samples/*.json export, checks the
## version gate, the required fields, and that the rig adapter puts the exact values on a test rig.
## Prints "SELFTEST pass=N fail=M" and exits 1 on any failure.
extends SceneTree

const Data := preload("../character_data.gd")
const Rig := preload("../character_rig.gd")
const RigScene := preload("test_rig.tscn")

var passed := 0
var failed := 0
var stages := {}

func ok(cond: bool, what: String) -> void:
	if cond:
		passed += 1
	else:
		failed += 1
		print("FAIL ", what)

func near(a: float, b: float, eps: float = 0.0015) -> bool:
	return absf(a - b) <= eps

func _initialize() -> void:
	_version_gate()
	var dir := (get_script() as Script).resource_path.get_base_dir().path_join("../samples")
	var files := Array(DirAccess.get_files_at(dir)).filter(func(f): return str(f).ends_with(".json"))
	ok(files.size() > 0, "samples present in " + dir)
	for f in files:
		_sample(dir.path_join(f))
	for st in Data.STAGES:
		ok(stages.has(st), "some sample person is a " + st)
	print("SELFTEST pass=%d fail=%d" % [passed, failed])
	quit(1 if failed > 0 else 0)

func _version_gate() -> void:
	ok(Data.check_version("heirloom.chargodot/1.0") == "", "1.0 accepted")
	ok(Data.check_version("heirloom.chargodot/1.7") == "", "1.7 (newer minor) accepted")
	ok(Data.check_version("heirloom.chargodot/2.0") != "", "2.0 refused")
	ok(Data.check_version("heirloom.chargodot/0.9") != "", "0.9 refused")
	ok(Data.check_version("heirloom.character/1.0") != "", "other schema refused")
	ok(Data.check_version(null) != "", "missing schema refused")
	ok(Data.check_version("heirloom.chargodot/1") != "", "malformed version refused")
	var r := Data.parse_text('{"schema":"heirloom.chargodot/2.0","people":[]}')
	ok(not r.ok and str(r.error).contains("major"), "family with major 2 refused: " + str(r.error))
	r = Data.parse_text('{"schema":"heirloom.chargodot/1.0","people":[{"schema":"heirloom.chargodot/1.0","id":"x"}]}')
	ok(not r.ok and str(r.error).contains("missing"), "person with missing fields refused")

func _sample(path: String) -> void:
	var r := Data.load_file(path)
	ok(r.ok, "%s parses: %s" % [path.get_file(), r.error])
	if not r.ok:
		return
	var heads := {}
	for p in r.family.people:
		stages[p.stage] = true
		_person(path.get_file(), p, heads)
	# baby heads are bigger for their height than adults'
	if heads.has("baby") and heads.has("adult"):
		ok(heads.baby > heads.adult + 0.05, "%s baby head ratio %.3f > adult %.3f" % [path.get_file(), heads.baby, heads.adult])

func _person(file: String, p: Dictionary, heads: Dictionary) -> void:
	var tag := "%s/%s(%s %d)" % [file, p.id, p.stage, int(p.age)]
	var rig: Node3D = RigScene.instantiate()
	rig.build(p.blendShapes.keys())
	root.add_child(rig)
	var smile_i: int = rig.body.find_blend_shape_by_name(&"smile")
	rig.body.set_blend_shape_value(smile_i, 0.37)
	var rep := Rig.apply(p, rig.skel, [rig.body], {"root": rig})
	ok(rep.ok, tag + " apply ok " + str(rep.errors))
	ok(rep.bones_missing.is_empty() and rep.bones_set.size() == 17, tag + " all 17 bones set")
	# bone scales exactly as exported
	var good := true
	for b in p.skeleton.bones:
		var v: Array = p.skeleton.bones[b]
		var s: Vector3 = rig.skel.get_bone_pose_scale(rig.skel.find_bone(b))
		good = good and near(s.x, v[0], 1e-5) and near(s.y, v[1], 1e-5) and near(s.z, v[2], 1e-5)
	ok(good, tag + " bone scales match")
	ok(near(rig.scale.y, float(p.skeleton.rootScale), 1e-5), tag + " root scale")
	# standing height comes out right (chain math of the export)
	var crown: float = rig.crown_height()
	ok(absf(crown - float(p.heightCm) / 100.0) < 0.02, "%s crown %.3f m vs %.3f m" % [tag, crown, float(p.heightCm) / 100.0])
	heads[p.stage] = rig.head_ratio()
	# blend shapes
	var bs_good := true
	for s in p.blendShapes:
		var i: int = rig.body.find_blend_shape_by_name(StringName(s))
		bs_good = bs_good and i >= 0 and near(rig.body.get_blend_shape_value(i), float(p.blendShapes[s]), 1e-4)
	ok(bs_good, tag + " blend shapes match")
	ok(near(rig.body.get_blend_shape_value(smile_i), 0.37, 1e-5), tag + " expression shape untouched")
	# material colours
	var cols := Rig.role_colors(p)
	var mat_good := true
	for k in rig.body.mesh.get_surface_count():
		var role: String = rig.body.mesh.surface_get_name(k)
		var m := rig.body.get_surface_override_material(k) as StandardMaterial3D
		if cols.has(role):
			mat_good = mat_good and m != null and m.albedo_color.is_equal_approx(cols[role])
	ok(mat_good, tag + " material colours")
	ok((rig.body.get_surface_override_material(0) as StandardMaterial3D).albedo_color.to_html(false).to_upper() == str(p.colors.skin).substr(1).to_upper(), tag + " skin hex exact")
	# slots: glasses / facial hair visibility follows the export
	var g_node: Node3D = rig.skel.get_node("glasses_round")
	var g: Variant = p.glasses
	ok(g_node.visible == (typeof(g) == TYPE_DICTIONARY and g.shape == "round"), tag + " glasses_round visibility")
	var beard: Node3D = rig.skel.get_node("facial_hair_beard")
	ok(beard.visible == (p.facialHair == "beard"), tag + " beard visibility")
	var outfit: Node3D = rig.skel.get_node_or_null("outfit_" + str(p.wardrobe.style))
	ok(outfit != null and outfit.visible, tag + " outfit variant shown")
	rig.queue_free()
