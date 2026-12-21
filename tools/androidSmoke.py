"""Black-box test using the signed APK on an empty Android emulator."""
from pathlib import Path
from subprocess import check_output
import json
import re
import time
from xml.etree import ElementTree

out = Path('checks')
out.mkdir(exist_ok=True)
packs = Path('src/atlas/boards')


def adb(*args):
    return check_output(['adb', *args], timeout=25)


def dump(name):
    time.sleep(.35)
    (out / (name + '.png')).write_bytes(adb('exec-out', 'screencap', '-p'))
    adb('shell', 'uiautomator', 'dump', '/sdcard/atlas.xml')
    data = adb('exec-out', 'cat', '/sdcard/atlas.xml')
    (out / (name + '.xml')).write_bytes(data)
    root = ElementTree.fromstring(data)
    print(name, [v.get('content-desc') or v.get('text') for v in root.iter('node')
                 if v.get('content-desc') or v.get('text')][:16], flush=True)
    return root


def bounds(node):
    return list(map(int, re.findall(r'\d+', node.get('bounds'))))


def find(root, query):
    for item in root.iter('node'):
        if any(query in item.get(k, '') for k in ['content-desc', 'text']):
            return item
    raise AssertionError('Missing ' + query)


def tap(point):
    adb('shell', 'input', 'tap', *point)


def press(root, name):
    x, y, r, b = bounds(find(root, name))
    tap((str((x+r)//2), str((y+b)//2)))


def moves(screen, level):
    # Independently reconstruct each occupied cell and trace the first free ray.
    board = json.loads(sorted(packs.glob('*.json'))[(level-1)//200].read_text())[(level-1) % 200]
    w, h, _, _, code = board
    dirs = dict(R=(1, 0), L=(-1, 0), D=(0, 1), U=(0, -1))
    occ = {}
    paths = []
    for i, path in enumerate(code.split('.')):
        x, y = ord(path[0])-65, ord(path[1])-65
        occ[x, y] = i
        for direction in path[2:]:
            dx, dy = dirs[direction]
            x += dx
            y += dy
            occ[x, y] = i
        paths.append((x, y, dx, dy))
    left, top, right, bottom = bounds(find(screen, 'Puzzle board'))
    density = int(re.findall(r'\d+', adb('shell', 'wm', 'density').decode())[-1]) / 160
    fraction = .912 if w >= 21 else .872 if w >= 14 else .78
    cell = min((right-left) * fraction/w, (bottom-top)*.9/h, 35*density)

    def point(index):
        x, y = paths[index][:2]
        return (str(round((left+right)/2+(x-(w-1)/2)*cell)),
                str(round((top+bottom)/2+(y-(h-1)/2)*cell)))

    def free(index):
        x, y, dx, dy = paths[index]
        while True:
            x += dx
            y += dy
            if not (0 <= x < w and 0 <= y < h):
                return True
            if occ.get((x, y)) in remaining:
                return False

    remaining = set(range(len(paths)))
    blocked = point(next(i for i in sorted(remaining) if not free(i)))
    order = []
    while remaining:
        index = next(i for i in sorted(remaining) if free(i))
        remaining.remove(index)
        order.append(point(index))
    return blocked, order


def jump(screen, level):
    press(screen, 'All levels')
    picker = dump('levels-' + str(level))
    press(picker, 'Level number')
    time.sleep(.75)
    adb('shell', 'input', 'text', str(level))
    time.sleep(.25)
    press(picker, 'Go to level')
    time.sleep(1)
    result = dump('level-' + str(level))
    find(result, 'Puzzle board, level ' + str(level) + ',')
    return result


time.sleep(6)
screen = dump('opening')
find(screen, '17 arrows remaining')
find(screen, '3 hearts left')
bad, solution = moves(screen, 1)
tap(bad)
screen = dump('collision')
find(screen, '2 hearts left')
find(screen, '17 arrows remaining')
press(screen, 'Check route')
tap(bad)
screen = dump('ruler')
find(screen, '2 hearts left')
press(screen, 'Hint, 2 left')
find(dump('hint'), 'Hint, 1 left')
tap(solution[0])
find(dump('after-tap'), '16 arrows remaining')
for point in solution[1:]:
    tap(point)
time.sleep(2)
screen = dump('solved')
find(screen, 'Level complete')
press(screen, 'Next level')
time.sleep(.9)
screen = dump('second')
find(screen, '21 arrows remaining')
press(screen, 'Settings')
settings = dump('settings')
press(settings, 'Resume')
time.sleep(.5)
screen = jump(screen, 6)
find(screen, '40 arrows remaining')
bad, _ = moves(screen, 6)
for _ in range(3):
    tap(bad)
    time.sleep(.6)
screen = dump('failed')
find(screen, 'Watch ad for 1 heart')
press(screen, 'Try again')
screen = dump('retry')
find(screen, '3 hearts left')
screen = jump(screen, 4000)
find(screen, '120 arrows remaining')
_, order = moves(screen, 4000)
tap(order[0])
find(dump('last-tap'), '119 arrows remaining')
adb('shell', 'am', 'force-stop', 'com.arrowescape')
adb('shell', 'am', 'start', '-W', '-n', 'com.arrowescape/.MainActivity')
time.sleep(4)
screen = dump('resumed')
find(screen, 'Puzzle board, level 4000,')
find(screen, '119 arrows remaining')
print('PASS signed app launch, collision, ruler, hint, win, next, settings, search, retry, finale and cold resume')
