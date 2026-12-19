"""Sort an unmodified SHARP PLY back-to-front for the translation-only viewer."""
import argparse
from pathlib import Path

import numpy as np
from plyfile import PlyData


def prepare(source: Path, destination: Path):
    if source.resolve() == destination.resolve():
        raise ValueError("Choose a separate output file to preserve the original.")
    ply = PlyData.read(source)
    vertices = ply["vertex"].data
    fields = ("x", "y", "z", "f_dc_0", "f_dc_1", "f_dc_2", "opacity",
              "scale_0", "scale_1", "scale_2", "rot_0", "rot_1", "rot_2", "rot_3")
    if (ply.text or ply.byte_order == ">" or vertices.dtype.names != fields
            or any(vertices.dtype[name] != np.dtype("<f4") for name in fields)
            or [e.name for e in ply.elements[:4]] != ["vertex", "extrinsic", "intrinsic", "image_size"]):
        raise ValueError("Expected a binary little-endian SHARP PLY with camera data.")
    if not np.all(np.isfinite(vertices["z"]) & (vertices["z"] > 0)):
        raise ValueError("All centers must be in front of the source camera.")

    # No filtering, rescaling, or quantization. Only the row order changes.
    order = np.argsort(-vertices["z"], kind="stable")
    ply["vertex"].data = vertices[order]
    ply.write(destination)
    written = PlyData.read(destination)
    if not np.array_equal(written["vertex"].data.view("V56"), vertices[order].view("V56")):
        raise RuntimeError("Vertex records changed during export.")
    print(f"{destination.name}  {len(vertices):,} complete float32 records verified")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("source", type=Path)
    parser.add_argument("destination", type=Path)
    args = parser.parse_args()
    prepare(args.source, args.destination)
