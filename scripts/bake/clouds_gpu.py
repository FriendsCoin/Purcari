"""Makes a body in strokes of light out of a picture of an animal. Needs a video card with
16 GB and a running ComfyUI (https://github.com/comfyanonymous/ComfyUI) with the model Idol
(https://huggingface.co/Comfy-Org/Idol, Apache 2.0) laid out as its page says.

    python clouds_gpu.py COMFY_DIR IN_DIR OUT_DIR [seed ...]

IN_DIR holds `<name>.png`, the animal on a plain ground, and `<name>-mask.png`, white where it
is. The masks are made by hand and not by the model that comes along, which took stumps,
branches and white heads for background. OUT_DIR gets `<name>.npz` for `clouds.py`.

The side the picture does not show is the model's guess.
"""

import json
import sys
import time
import urllib.request
from pathlib import Path

import numpy as np
from PIL import Image

SERVER = "http://127.0.0.1:8188"
STROKES = 262144
#: The model was taught on animals with air round them: cut to the edge it loses their heads.
AIR = 1.24


def ask(path, body=None):
    data = json.dumps(body).encode() if body else None
    head = {"Content-Type": "application/json"}
    with urllib.request.urlopen(urllib.request.Request(SERVER + path, data, head), timeout=60) as r:
        return json.load(r)


def place(comfy, src, name):
    """The picture and its mask, in the middle of a square with air round them."""
    a = Image.open(src / f"{name}.png").convert("RGB")
    m = Image.open(src / f"{name}-mask.png").convert("L")
    w, h = a.size
    side = int(max(w, h) * AIR)
    corner = ((side - w) // 2, (side - h) // 2)
    whole = Image.new("RGB", (side, side), a.getpixel((6, int(h * 0.3))))
    whole.paste(a, corner)
    mask = Image.new("L", (side, side), 0)
    mask.paste(m, corner)
    whole.save(comfy / "input" / f"{name}.png")
    mask.save(comfy / "input" / f"{name}-mask.png")


def graph(name, seed):
    def node(kind, **given):
        return {"class_type": kind, "inputs": given}

    return {
        "1": node("LoadImage", image=f"{name}.png"),
        "2": node("LoadImageMask", image=f"{name}-mask.png", channel="red"),
        "3": node("TripoSplatPreprocessImage", image=["1", 0], mask=["2", 0], erode_radius=1, size=1024),
        "4": node("CLIPVisionLoader", clip_name="dino_v3_vit_h_bf16.safetensors"),
        "5": node("VAELoader", vae_name="flux2-vae.safetensors"),
        "6": node("TripoSplatConditioning", clip_vision=["4", 0], vae=["5", 0], image=["3", 0]),
        "7": node("UNETLoader", unet_name="idol_fp16.safetensors", weight_dtype="default"),
        "8": node(
            "KSampler",
            model=["7", 0],
            positive=["6", 0],
            negative=["6", 1],
            latent_image=["6", 2],
            seed=seed,
            steps=24,
            cfg=3.0,
            sampler_name="dpmpp_2m",
            scheduler="simple",
            denoise=1.0,
        ),
        "9": node("VAELoader", vae_name="idol_decoder_fp16.safetensors"),
        "10": node("VAEDecodeTripoSplat", samples=["8", 0], vae=["9", 0], num_gaussians=STROKES, seed=1),
        "11": node("SplatToFile3D", splat=["10", 0], format="ply"),
        "12": node("SaveGLB", mesh=["11", 0], filename_prefix=f"clouds/{name}_{seed}"),
    }


def strokes(ply):
    """What `clouds.py` reads: places, sizes, turns, colours and how solid each stroke is."""
    raw = ply.read_bytes()
    end = raw.index(b"end_header") + 11
    head = raw[:end].decode()
    count = int(head.split("element vertex ")[1].split()[0])
    names = [line.split()[-1] for line in head.splitlines() if line.startswith("property")]
    rows = np.frombuffer(raw[end:], "<f4").reshape(count, len(names))

    def some(*wanted):
        return np.stack([rows[:, names.index(w)] for w in wanted], 1)

    quat = some("rot_0", "rot_1", "rot_2", "rot_3")
    return {
        "x": some("x", "y", "z"),
        "scale": some("scale_0", "scale_1", "scale_2"),
        "rot": quat / np.linalg.norm(quat, axis=1, keepdims=True),
        "colour": np.clip(some("f_dc_0", "f_dc_1", "f_dc_2") * 0.28209479177387814 + 0.5, 0, 1),
        "alpha": 1 / (1 + np.exp(-some("opacity")[:, 0])),
    }


def main():
    comfy, src, out = (Path(p) for p in sys.argv[1:4])
    seeds = [int(s) for s in sys.argv[4:]] or [46]
    out.mkdir(parents=True, exist_ok=True)
    for mask in sorted(src.glob("*-mask.png")):
        name = mask.name[: -len("-mask.png")]
        place(comfy, src, name)
        for seed in seeds:
            job = ask("/prompt", {"prompt": graph(name, seed)})["prompt_id"]
            while job not in (told := ask(f"/history/{job}")):
                time.sleep(1)
            if not told[job]["status"].get("completed"):
                sys.exit(f"{name}: {told[job]['status']}")
            made = max((comfy / "output" / "clouds").glob(f"{name}_{seed}_*.ply"))
            tail = "" if len(seeds) == 1 else f"-{seed}"
            np.savez(out / f"{name}{tail}.npz", **strokes(made))
            print(name, seed, flush=True)


if __name__ == "__main__":
    main()
