"""用 Python 标准库生成应用图标 (256x256 ICO)"""
import struct
import zlib

SIZE = 256

def make_png():
    """生成 PNG 图像数据：紫蓝渐变背景 + 中心白色四角星"""
    raw = bytearray()
    cx, cy = SIZE // 2, SIZE // 2

    for y in range(SIZE):
        raw.append(0)  # filter type: None
        for x in range(SIZE):
            # 紫蓝渐变背景
            t = (x + y) / (2 * SIZE)
            r = int(99 + (168 - 99) * t)
            g = int(102 + (85 - 102) * t)
            b = int(241 + (247 - 241) * t)

            # 中心四角星 (✦) 的简单几何判断
            dx, dy = abs(x - cx), abs(y - cy)
            # 星形：十字 + 对角线组合
            star_arm = (dx < 12 and dy < 70) or (dy < 12 and dx < 70)
            star_diag = (abs(dx - dy) < 10 and dx < 55 and dy < 55)
            center = dx * dx + dy * dy < 18 * 18

            if star_arm or star_diag or center:
                r, g, b = 255, 255, 255

            raw.extend((r, g, b))

    def chunk(chunk_type, data):
        c = struct.pack('>I', len(data)) + chunk_type + data
        crc = zlib.crc32(chunk_type + data) & 0xffffffff
        return c + struct.pack('>I', crc)

    ihdr = struct.pack('>IIBBBBB', SIZE, SIZE, 8, 2, 0, 0, 0)  # RGB, 8bit
    png = b'\x89PNG\r\n\x1a\n'
    png += chunk(b'IHDR', ihdr)
    png += chunk(b'IDAT', zlib.compress(bytes(raw), 9))
    png += chunk(b'IEND', b'')
    return png

def make_ico(png_data):
    """将 PNG 包装成 ICO 格式"""
    # ICONDIR
    ico = struct.pack('<HHH', 0, 1, 1)  # reserved, type=icon, count=1
    # ICONDIRENTRY
    ico += struct.pack('<BBBBHHII',
        SIZE % 256,  # width (0 means 256)
        SIZE % 256,  # height
        0,           # color count
        0,           # reserved
        1,           # planes
        32,          # bit count
        len(png_data),
        6 + 16       # image offset
    )
    ico += png_data
    return ico

if __name__ == '__main__':
    import os
    png = make_png()
    ico = make_ico(png)
    # 输出到脚本所在目录，避免绝对路径
    out = os.path.join(os.path.dirname(os.path.abspath(__file__)), 'icon.ico')
    with open(out, 'wb') as f:
        f.write(ico)
    print(f'图标已生成: {out} ({len(ico)} bytes)')
