"""Fit upstream chart components to a narrow reader. Only edits the build copy."""
from pathlib import Path
import sys
root=Path(sys.argv[1])/"src/views/evolve"

def change(file,edits):
    p=root/(file+".tsx")
    s=p.read_text()
    for a,b in edits:
        if a not in s:raise ValueError((file,a))
        s=s.replace(a,b)
    p.write_text(s)

change('EvolveTree',[
    ('const ROW = 200;', 'const ROW = 138;'),
    ('height: PAD * 2 + RADIUS * 2 + maxDepth * ROW,','width: PAD * 2 + RADIUS * 2 + maxDepth * ROW,'),
    ('width: PAD * 2 + RADIUS * 2 + (columns - 1) * COLUMN,','height: PAD * 2 + RADIUS * 2 + (columns - 1) * COLUMN,'),
    ('x1 = x(from.x);','x1 = y(from.depth) + RADIUS;'),
    ('y1 = y(from.depth) + RADIUS;','y1 = x(from.x);'),
    ('x2 = x(to.x);','x2 = y(to.depth) - RADIUS - 2;'),
    ('y2 = y(to.depth) - RADIUS - 2;','y2 = x(to.x);'),
    ('const cx = x(node.x);','const cx = y(node.depth);'),
    ('const cy = y(node.depth);','const cy = x(node.x);'),
    ('#{candidate.nodeIndex}', '#{candidate.nodeIndex+1}'),
])
change('ScoreChart',[
    ('const HEIGHT = 280;', 'const HEIGHT = 218;'),
    ('>\n            {index}\n','>\n            {index+1}\n'),
    ('#${point.index}', '#${point.index+1}'),
    ('#${bestNode.nodeIndex}', '#${bestNode.nodeIndex+1}'),
    ('#${index}', '#${index+1}'),
])

for component in ("EvolveTree", "EvolveNodeList", "ScoreChart"):
    path = root / (component + ".tsx")
    path.write_text(path.read_text().replace("../../text.js", "../../chartText.js"))
