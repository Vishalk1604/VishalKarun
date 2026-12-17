"""Estimate portrait geometry offline with a local MoGe-2 checkpoint.

Run in an environment with MoGe and PyTorch installed. Only relative distances
in cutout pixels are used. No model, weights or intermediate maps ship to the web.
"""
import argparse
from pathlib import Path

import numpy as np
from PIL import Image
import torch
from moge.model.v2 import MoGeModel


ROOT = Path(__file__).resolve().parents[1]


@torch.inference_mode()
def estimate(model, rgb, tokens):
    h, w, _ = rgb.shape
    image = torch.as_tensor(rgb, device=model.device).permute(2, 0, 1)
    estimates = []
    for flip in (False, True):
        prediction = model.infer(image.flip(2) if flip else image, num_tokens=tokens,
                                 apply_mask=False, use_fp16=model.device.type == 'cuda')
        depth = prediction['depth']
        origin = depth[h // 2, w // 2]
        scale = prediction['intrinsics'][0, 0] * w / origin
        z = (origin - depth) * scale
        estimates.append((z.flip(1) if flip else z).cpu().numpy())
    return np.mean(estimates, axis=0)


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('checkpoint', type=Path)
    parser.add_argument('--output', type=Path, default=ROOT / '.preview' / 'geometry.npz')
    args = parser.parse_args()
    device = torch.device('cuda' if torch.cuda.is_available() else 'cpu')
    model = MoGeModel.from_pretrained(args.checkpoint).to(device).eval()
    rgba = np.asarray(Image.open(ROOT / 'assets/img/portrait-cutout.webp'), dtype=np.float32) / 255
    rgb = rgba[:, :, :3] * rgba[:, :, 3:] + 0.6 * (1 - rgba[:, :, 3:])
    # A second pass on the head preserves the bridge of the nose, lips and brow.
    body = estimate(model, rgb, 3600)
    head = estimate(model, rgb[:510, 190:700], 2500)
    args.output.parent.mkdir(exist_ok=True, parents=True)
    np.savez_compressed(args.output, body=body, head=head)
    print(f'Estimated geometry on {device} in {args.output}')


if __name__ == '__main__':
    main()
