from app.tools.colors import load_palette, lookup_color, nearest_colors


def test_palette_has_221_colors():
    assert len(load_palette()) == 221


def test_lookup_known_code():
    color = lookup_color("a1")  # 大小写不敏感
    assert color["code"] == "A1"
    assert color["hex"].startswith("#")


def test_lookup_unknown_code():
    assert lookup_color("Z99") is None


def test_nearest_exact_match():
    a1 = lookup_color("A1")
    assert nearest_colors(a1["hex"])[0]["code"] == "A1"
