import math
import os
import struct
import zlib


def write_png(path, width, height, pixels):
    """Write an RGBA pixel array (list of rows of (r, g, b, a)) to a PNG file."""
    def chunk(chunk_type, data):
        chunk_len = struct.pack("!I", len(data))
        crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
        return chunk_len + chunk_type + data + struct.pack("!I", crc)

    raw = bytearray()
    for row in pixels:
        raw.append(0)  # Filter type 0 (None)
        for r, g, b, a in row:
            raw.extend((r, g, b, a))

    ihdr = struct.pack("!IIBBBBB", width, height, 8, 6, 0, 0, 0)
    png = b"\x89PNG\r\n\x1a\n"
    png += chunk(b"IHDR", ihdr)
    png += chunk(b"IDAT", zlib.compress(bytes(raw), 9))
    png += chunk(b"IEND", b"")

    with open(path, "wb") as f:
        f.write(png)


def render_icon(size):
    pixels = []
    radius = size * 0.24
    pad = max(0.5, size * 0.04)

    for y in range(size):
        row = []
        for x in range(size):
            px = x + 0.5
            py = y + 0.5

            # Rounded rectangle signed distance
            cx = max(pad + radius, min(px, size - pad - radius))
            cy = max(pad + radius, min(py, size - pad - radius))
            dist = math.hypot(px - cx, py - cy) - radius

            if dist > 0.75:
                row.append((0, 0, 0, 0))
                continue

            alpha = 1.0 if dist <= -0.75 else max(0.0, min(1.0, (0.75 - dist) / 1.5))

            # Gradient background: deep indigo (#4F46E5) -> vibrant violet (#7C3AED)
            t = (px + py) / (2.0 * size)
            r = int(79 + (124 - 79) * t)
            g = int(70 + (58 - 70) * t)
            b = int(229 + (237 - 229) * t)

            nx = px / size
            ny = py / size

            # Draw two crisp rounded subtitle bars (top = white source, bottom = warm amber target)
            # Top bar (English / Source)
            if 0.18 <= nx <= 0.82 and 0.30 <= ny <= 0.44:
                r, g, b = 255, 255, 255
            # Bottom bar (Vietnamese / Translated)
            elif 0.24 <= nx <= 0.76 and 0.56 <= ny <= 0.70:
                r, g, b = 253, 224, 71  # Warm gold (#FDE047)

            row.append((r, g, b, int(alpha * 255)))
        pixels.append(row)
    return pixels


def main():
    out_dir = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "icons")
    os.makedirs(out_dir, exist_ok=True)
    for size in (16, 48, 128):
        path = os.path.join(out_dir, f"icon-{size}.png")
        write_png(path, size, size, render_icon(size))
        print(f"Generated {path} ({size}x{size})")


if __name__ == "__main__":
    main()
