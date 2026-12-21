import io

from PIL import Image

from app.tools.pattern import image_to_pattern


def _png(color, size=(100, 80)):
    buf = io.BytesIO()
    Image.new("RGB", size, color).save(buf, format="PNG")
    return buf.getvalue()


def test_solid_color_pattern():
    result = image_to_pattern(_png((255, 0, 0)), size=29, max_colors=24)
    assert result["size"] == 29
    assert result["total_beads"] == 29 * 29
    assert result["color_count"] == 1
    assert len(result["grid"]) == 29 and len(result["grid"][0]) == 29


def test_transparent_is_empty():
    buf = io.BytesIO()
    Image.new("RGBA", (50, 50), (0, 0, 0, 0)).save(buf, format="PNG")
    result = image_to_pattern(buf.getvalue(), size=10)
    assert result["total_beads"] == 0
