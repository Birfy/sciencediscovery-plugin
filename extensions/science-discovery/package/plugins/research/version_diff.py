"""Line comparison compatible with SD Desktop evolve/text-diff.ts (44ce4080)."""


def changes(before, after):
    """Yield kind, old line, new line and unmodified text. Missing lines are None."""
    left = before.split("\n") if before else []
    right = after.split("\n") if after else []
    i = j = 0
    width = len(right)
    if max(len(left), width) <= 3000:
        # Bit-parallel LCS on reversed suffixes. A set bit denotes an
        # increment in LCS length. Store one integer per row instead of
        # millions of Python objects on every redraw.
        masks = {}
        for index, line in enumerate(reversed(right)):
            masks[line] = masks.get(line, 0) | (1 << index)
        lengths = [0] * (len(left) + 1)
        for pos in range(len(left) - 1, -1, -1):
            prev = lengths[pos + 1]
            union = prev | masks.get(left[pos], 0)
            lengths[pos] = union & ~(union - ((prev << 1) | 1))
        while i < len(left) and j < width:
            if left[i] == right[j]:
                yield "context", i + 1, j + 1, left[i]
                i += 1
                j += 1
                continue
            # Desktop breaks ties by removing from the older version first.
            mask = (1 << (width - j)) - 1
            if (lengths[i + 1] & mask).bit_count() >= (lengths[i] & (mask >> 1)).bit_count():
                yield "removed", i + 1, None, left[i]
                i += 1
            else:
                yield "added", None, j + 1, right[j]
                j += 1
    for pos in range(i, len(left)):
        yield "removed", pos + 1, None, left[pos]
    for pos in range(j, width):
        yield "added", None, pos + 1, right[pos]


def compact(rows):
    """Keep up to three unchanged lines around each edit, as in Desktop."""
    keep = set()
    for pos, (kind, *_) in enumerate(rows):
        if kind != "context":
            keep.update(range(pos - 3, pos + 4))
    return [row for pos, row in enumerate(rows) if pos in keep]


def pages(rows, count=10):
    # Bound the native component tree even for a single 50k-character line.
    parts = []
    for kind, old, new, line in rows:
        for start in range(0, max(1, len(line)), 240):
            parts.append((kind, old, new, line[start:start + 240], bool(start)))
    return [parts[start:start + count] for start in range(0, len(parts), count)]
