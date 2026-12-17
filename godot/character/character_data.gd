## Heirloom character export reader (schema 'heirloom.chargodot/MAJOR.MINOR', written by
## src/engine/character/godot-export.ts). Parses the JSON, checks the version and the required fields.
##
## Version rule: an unknown MAJOR is refused (names or meanings changed); any MINOR of a known MAJOR is accepted
## (a minor version only adds optional fields, which this reader ignores).
class_name HeirloomCharacterData
extends RefCounted

const SCHEMA_PREFIX := "heirloom.chargodot/"
const SUPPORTED_MAJOR := 1
const SUPPORTED_MINOR := 0

## Fields every person carries in 1.x (dotted paths).
const REQUIRED := [
	"schema", "id", "name.full", "born", "age", "alive", "stage", "gender", "heightCm", "build",
	"colors.skin", "colors.hair", "colors.brows", "colors.iris", "colors.lips", "colors.skinTone",
	"hair.styleBasic", "hair.grey", "hair.loss", "face", "facialHair", "makeup", "headwear",
	"wardrobe.style", "wardrobe.top", "wardrobe.bottom", "wardrobe.shoes", "marks",
	"skeleton.rootScale", "skeleton.hipsHeight", "skeleton.bones", "skeleton.segments", "blendShapes", "slots", "family",
]
const STAGES := ["baby", "child", "teen", "adult", "middle", "old"]

## {"ok": bool, "major": int, "minor": int, "error": String}
static func parse_version(schema: Variant) -> Dictionary:
	if typeof(schema) != TYPE_STRING or not str(schema).begins_with(SCHEMA_PREFIX):
		return {"ok": false, "major": -1, "minor": -1, "error": "not a heirloom.chargodot export: %s" % str(schema)}
	var parts := str(schema).substr(SCHEMA_PREFIX.length()).split(".")
	if parts.size() != 2 or not parts[0].is_valid_int() or not parts[1].is_valid_int():
		return {"ok": false, "major": -1, "minor": -1, "error": "bad version: %s" % str(schema)}
	return {"ok": true, "major": int(parts[0]), "minor": int(parts[1]), "error": ""}

## "" when this reader can use the export, else why not.
static func check_version(schema: Variant) -> String:
	var v := parse_version(schema)
	if not v.ok:
		return v.error
	if v.major != SUPPORTED_MAJOR:
		return "unsupported major version %d (this reader knows %d.x): %s" % [v.major, SUPPORTED_MAJOR, schema]
	return ""

static func _get_path(d: Variant, path: String) -> Variant:
	var cur: Variant = d
	for key in path.split("."):
		if typeof(cur) != TYPE_DICTIONARY or not (cur as Dictionary).has(key):
			return null
		cur = cur[key]
	return cur

## Problems with one person (empty = fine).
static func validate_person(p: Variant) -> PackedStringArray:
	var errs := PackedStringArray()
	if typeof(p) != TYPE_DICTIONARY:
		errs.append("person is not an object")
		return errs
	var ver := check_version(p.get("schema"))
	if ver != "":
		errs.append(ver)
	for f in REQUIRED:
		if _get_path(p, f) == null and not (f == "family" and p.has("family")):
			errs.append("%s: missing %s" % [str(p.get("id", "?")), f])
	if not STAGES.has(str(p.get("stage", ""))):
		errs.append("%s: unknown stage %s" % [str(p.get("id", "?")), str(p.get("stage", ""))])
	var bones: Variant = _get_path(p, "skeleton.bones")
	if typeof(bones) == TYPE_DICTIONARY:
		for b in bones:
			var v: Variant = bones[b]
			if typeof(v) != TYPE_ARRAY or (v as Array).size() != 3:
				errs.append("%s: bone %s is not [x, y, z]" % [str(p.get("id", "?")), b])
	return errs

## {"ok": bool, "error": String, "family": Dictionary}. Accepts a family export or a single person export.
static func parse_text(text: String) -> Dictionary:
	var data: Variant = JSON.parse_string(text)
	if typeof(data) != TYPE_DICTIONARY:
		return {"ok": false, "error": "not a JSON object", "family": {}}
	var ver := check_version(data.get("schema"))
	if ver != "":
		return {"ok": false, "error": ver, "family": {}}
	var family: Dictionary = data
	if not data.has("people"):
		family = {"schema": data.schema, "year": null, "playerId": data.get("id", ""), "people": [data]}
	if typeof(family.people) != TYPE_ARRAY:
		return {"ok": false, "error": "people is not a list", "family": {}}
	var errs := PackedStringArray()
	for p in family.people:
		errs.append_array(validate_person(p))
	if not errs.is_empty():
		return {"ok": false, "error": "; ".join(errs), "family": family}
	return {"ok": true, "error": "", "family": family}

static func load_file(path: String) -> Dictionary:
	var f := FileAccess.open(path, FileAccess.READ)
	if f == null:
		return {"ok": false, "error": "cannot open %s" % path, "family": {}}
	return parse_text(f.get_as_text())

## One person by id from a parsed family ({} if absent).
static func person(family: Dictionary, id: String) -> Dictionary:
	for p in family.get("people", []):
		if str(p.get("id", "")) == id:
			return p
	return {}
