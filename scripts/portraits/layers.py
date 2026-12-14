"""Portrait engine data: region masks and face anchors for every pool image (no credits; runs offline).

For src/ui/portraits/img/<id>-<stage>.webp it writes
  src/ui/portraits/masks/<id>-<stage>.webp  lossless, 96 px: R = hair, G = clothes, B = the lighter clothes layer
                                            (a shirt under a jacket), so the device can recolour hair and outfits.
  src/ui/portraits/anchors.json             eye, brow and temple points (0..1 of the image) for drawn glasses.
Uses MediaPipe's selfie multiclass segmenter and face landmarker:
  pip install mediapipe opencv-python-headless pillow numpy   (Linux needs libegl1 libgles2)
  python3 scripts/portraits/layers.py            # all images that have no mask yet
  python3 scripts/portraits/layers.py --all      # redo everything
Run it after adding identities; tests/portrait-engine.test.ts fails when an image has no mask or anchors.
"""
import sys, os, json, glob, urllib.request
import numpy as np, cv2
from PIL import Image, ImageFilter
import mediapipe as mp
from mediapipe.tasks.python import vision, BaseOptions

ROOT = os.path.dirname(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
IMG = os.path.join(ROOT, 'src/ui/portraits/img'); MASKS = os.path.join(ROOT, 'src/ui/portraits/masks')
ANCHORS = os.path.join(ROOT, 'src/ui/portraits/anchors.json')
CACHE = os.path.expanduser('~/.cache/heirloom-portraits')
MODELS = {
    'seg.tflite': 'https://storage.googleapis.com/mediapipe-models/image_segmenter/selfie_multiclass_256x256/float32/latest/selfie_multiclass_256x256.tflite',
    'face.task': 'https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/latest/face_landmarker.task',
}
MASK = 96
POINTS = {'eyeR': 468, 'eyeL': 473, 'eyeRo': 33, 'eyeRi': 133, 'eyeLi': 362, 'eyeLo': 263,
          'browR': 105, 'browL': 334, 'bridge': 168, 'templeR': 127, 'templeL': 356, 'nose': 1, 'chin': 152}

def model(name):
    os.makedirs(CACHE, exist_ok=True); p = os.path.join(CACHE, name)
    if not os.path.exists(p): urllib.request.urlretrieve(MODELS[name], p)
    return p

def fill_holes(m):
    h, w = m.shape; ff = m.copy(); cv2.floodFill(ff, np.zeros((h + 2, w + 2), np.uint8), (0, 0), 1)
    return m | (1 - ff)

def main():
    redo = '--all' in sys.argv
    seg = vision.ImageSegmenter.create_from_options(vision.ImageSegmenterOptions(
        base_options=BaseOptions(model_asset_path=model('seg.tflite')), output_category_mask=True))
    lm = vision.FaceLandmarker.create_from_options(vision.FaceLandmarkerOptions(
        base_options=BaseOptions(model_asset_path=model('face.task')), num_faces=1))
    anchors = json.load(open(ANCHORS)) if os.path.exists(ANCHORS) and not redo else {}
    os.makedirs(MASKS, exist_ok=True); done = 0
    for f in sorted(glob.glob(IMG + '/*.webp')):
        name = os.path.basename(f)[:-5]
        if not redo and name in anchors and os.path.exists(f'{MASKS}/{name}.webp'): continue
        im = Image.open(f).convert('RGBA'); W = 512
        big = im.resize((W, W), Image.LANCZOS)
        bg = Image.new('RGBA', big.size, (128, 128, 128, 255)); bg.alpha_composite(big)
        rgb = np.ascontiguousarray(np.array(bg.convert('RGB')))
        mimg = mp.Image(image_format=mp.ImageFormat.SRGB, data=rgb)
        cat = np.squeeze(seg.segment(mimg).category_mask.numpy_view()).astype(np.uint8)  # 0 bg 1 hair 2 body 3 face 4 clothes 5 other
        alpha = np.array(big)[:, :, 3]; cat[alpha < 20] = 0
        r = lm.detect(mimg)
        if not r.face_landmarks:
            print('no face found:', name); continue
        L = r.face_landmarks[0]
        anchors[name] = {k: [round(L[i].x, 3), round(L[i].y, 3)] for k, i in POINTS.items()}
        eyey = min(L[468].y, L[473].y) * W
        yy = np.arange(W)[:, None].repeat(W, 1)
        hair = ((cat == 1) | ((cat == 5) & (yy < eyey))).astype(np.uint8)
        hair = fill_holes(cv2.morphologyEx(hair, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8)))
        hair[(cat == 2) | (cat == 3) | (cat == 4)] = 0
        clothes = (cat == 4).astype(np.uint8)
        clothes[yy < L[152].y * W] = 0  # clothes never sit above the chin (dark hair is sometimes taken for clothes)
        # the lighter layer: clearly brighter than the clothes' median (a shirt under a jacket), if it is a real part
        lum = rgb.astype(np.float32) @ np.array([0.299, 0.587, 0.114], np.float32) / 255
        light = np.zeros_like(clothes)
        if clothes.sum() > 50:
            med = np.median(lum[clothes > 0]); light = ((lum > med + 0.18) & (clothes > 0)).astype(np.uint8)
            light = cv2.morphologyEx(light, cv2.MORPH_OPEN, np.ones((5, 5), np.uint8))
            if light.sum() < 0.12 * clothes.sum(): light[:] = 0
        ch = [np.array(Image.fromarray(m * 255).resize((MASK, MASK), Image.LANCZOS).filter(ImageFilter.GaussianBlur(0.5)))
              for m in (hair, clothes, light)]
        Image.fromarray(np.dstack(ch), 'RGB').save(f'{MASKS}/{name}.webp', 'WEBP', lossless=True, quality=100, method=6)
        done += 1
    json.dump(dict(sorted(anchors.items())), open(ANCHORS, 'w'), separators=(',', ':'))
    print(f'{done} images processed, {len(anchors)} with anchors')

if __name__ == '__main__':
    main()
