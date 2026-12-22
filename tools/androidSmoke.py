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
    # Prefer an exact match. "Restart" must target the button below the
    # "Restart this level?" heading. Board descriptions also support prefixes.
    nodes = list(root.iter('node'))
    for item in nodes:
        if query in (item.get('content-desc'), item.get('text')):
            return item
    for item in nodes:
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
    fraction = .952 if w >= 21 else .912 if w >= 14 else .8
    cell = min((right-left) * fraction/w, (bottom-top)*.945/h, 35*density)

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
    prefix = 'return-' if (out / ('level-' + str(level) + '.xml')).exists() else ''
    picker = dump(prefix + 'levels-' + str(level))
    press(picker, 'Level number')
    time.sleep(.75)
    adb('shell', 'input', 'text', str(level))
    time.sleep(.25)
    press(picker, 'Go to level')
    time.sleep(1)
    result = dump(prefix + 'level-' + str(level))
    find(result, 'Puzzle board, level ' + str(level) + ',')
    return result


time.sleep(6)
screen = dump('opening')
find(screen, '36 arrows remaining')
find(screen, '3 hearts left')
bad, solution = moves(screen, 1)
tap(bad)
time.sleep(.26)
screen = dump('collision')
find(screen, '2 hearts left')
find(screen, '36 arrows remaining')
press(screen, 'Check route')
tap(bad)
screen = dump('ruler')
find(screen, '2 hearts left')
press(screen, 'Hint, 2 left')
hinted = dump('hint')
find(hinted, 'Hint, 1 left')
# The transient label is checked in hint.png because UI Automator can finish after it fades.
tap(solution[0])
find(dump('after-tap'), '35 arrows remaining')
# Capture native rendering stats separately from the idle screens and navigation.
adb('shell', 'dumpsys', 'gfxinfo', 'com.arrowescape', 'reset')
for count, point in enumerate(solution[1:], 2):
    tap(point)
    if count in (3, 5, 9, 18, 27, 33):
        time.sleep(.25)
        (out / f'reaction-{count}.png').write_bytes(adb('exec-out', 'screencap', '-p'))
    if count == 5:
        find(dump('streak'), 'Combo 5')
time.sleep(.98)
(out / 'celebration.png').write_bytes(adb('exec-out', 'screencap', '-p'))
frames = adb('shell', 'dumpsys', 'gfxinfo', 'com.arrowescape', 'framestats')
(out / 'rapid-exits.txt').write_bytes(frames)
print('Emulator rendering stats', [s for s in frames.decode().splitlines()
      if 'frames rendered' in s or 'percentile' in s][:6], flush=True)
time.sleep(1.8)
screen = dump('solved')
find(screen, 'Level Completed!')
find(screen, '2 of 3 stars')
find(screen, 'Time')
find(screen, 'Moves')
find(screen, 'Best combo')
find(screen, '37')
find(screen, 'Legendary streak')
press(screen, 'Next level')
time.sleep(.2)
(out / 'drawing.png').write_bytes(adb('exec-out', 'screencap', '-p'))
time.sleep(1)
screen = dump('second')
find(screen, '41 arrows remaining')
# A long hold should inspect a blocked arrow for free and suppress the up tap.
blocked, _ = moves(screen, 2)
adb('shell', 'input', 'swipe', *blocked, *blocked, '580')
held = dump('held')
find(held, '3 hearts left')
find(held, '41 arrows remaining')
press(screen, 'Settings')
settings = dump('settings')
for option in ('Game sounds', 'Celebration sounds', 'Mascot reactions', 'Haptic feedback', 'Music'):
    find(settings, option)
press(settings, 'Mascot reactions')
press(settings, 'Celebration sounds')
time.sleep(.45)
muted = dump('muted')
for option in ('Celebration sounds', 'Mascot reactions'):
    assert find(muted, option).get('checked') == 'false'
    press(muted, option)
press(settings, 'Resume')
time.sleep(.5)
screen = jump(screen, 6)
find(screen, '72 arrows remaining')
bad, _ = moves(screen, 6)
for _ in range(3):
    tap(bad)
    time.sleep(.6)
screen = dump('failed')
find(screen, 'Watch ad for 1 heart')
press(screen, 'Try again')
screen = dump('retry')
find(screen, '3 hearts left')
# Reveal two distinct hints. Check the third remains optional and dismiss it.
_, order = moves(screen, 6)
for index in (0, 1):
    press(screen, 'Hint, 2 left')
    time.sleep(.5)
    tap(order[index])
    time.sleep(.4)
screen = dump('used-hints')
find(screen, '70 arrows remaining')
press(screen, 'Hint, 0 left')
offer = dump('offer')
find(offer, 'Watch ad for 1 hint')
press(offer, 'Keep playing')
time.sleep(.4)
screen = jump(screen, 4000)
find(screen, '240 arrows remaining')
press(screen, 'Zoom in')
zoomed = dump('zoomed-crown')
find(zoomed, 'Reset zoom')
left, top, right, bottom = bounds(find(zoomed, 'Puzzle board'))
x, y = (left+right)//2, (top+bottom)//2
adb('shell', 'input', 'swipe', str(x), str(y), str(left+55), str(top+55), '300')
panned = dump('panned-crown')
find(panned, '240 arrows remaining')
find(panned, '3 hearts left')
press(panned, 'Reset zoom')
screen = dump('fitted-crown')
find(screen, 'Zoom in')
_, order = moves(screen, 4000)
tap(order[0])
find(dump('last-tap'), '239 arrows remaining')
adb('shell', 'am', 'force-stop', 'com.arrowescape')
adb('shell', 'am', 'start', '-W', '-n', 'com.arrowescape/.MainActivity')
time.sleep(4)
screen = dump('resumed')
find(screen, 'Puzzle board, level 4000,')
find(screen, '239 arrows remaining')
screen = jump(screen, 6)
find(screen, '70 arrows remaining')
find(screen, 'Hint, 0 left')
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
time.sleep(.8)
adb('shell', 'am', 'start', '-W', '-n', 'com.arrowescape/.MainActivity')
time.sleep(.9)
screen = dump('foreground')
find(screen, '70 arrows remaining')
press(screen, 'Settings')
panel = dump('preferences')
press(panel, 'Midnight board')
time.sleep(.4)
press(panel, 'Resume')
dark = dump('midnight')
find(dark, '70 arrows remaining')
press(dark, 'Settings')
time.sleep(.6)
press(panel, 'Restart level')
confirm = dump('confirm')
press(confirm, 'Restart')
fresh = dump('new-run')
find(fresh, '72 arrows remaining')
find(fresh, 'Hint, 2 left')
# Repeat on a compact 360x720 dp viewport. Keep the original trace for comparison.
adb('shell', 'am', 'force-stop', 'com.arrowescape')
try:
    adb('shell', 'wm', 'size', '720x1440')
    adb('shell', 'wm', 'density', '320')
    time.sleep(1.5)
    adb('shell', 'am', 'start', '-W', '-n', 'com.arrowescape/.MainActivity')
    time.sleep(4)
    compact = dump('compact')
    find(compact, '72 arrows remaining')
    compact = jump(compact, 4000)
    find(compact, '239 arrows remaining')
    _, order = moves(compact, 4000)
    adb('shell', 'dumpsys', 'gfxinfo', 'com.arrowescape', 'reset')
    for point in order[1:25]:
        tap(point)
    time.sleep(.95)
    frames = adb('shell', 'dumpsys', 'gfxinfo', 'com.arrowescape', 'framestats')
    (out / 'crown-rapid.txt').write_bytes(frames)
    compact = dump('compact-crown')
    find(compact, '215 arrows remaining')
    find(compact, '3 hearts left')
    find(compact, 'Combo 25')
    print('PASS compact Android viewport, 24 more rapid crown exits, no unintended collisions')
finally:
    adb('shell', 'wm', 'size', 'reset')
    adb('shell', 'wm', 'density', 'reset')
print('PASS signed app launch, reactions, combo, stars, audio preferences, foreground, collision, ruler, hint, win, next, hold, settings, search, retry, offers, zoom, pan, finale, cold resume, night mode and restart')
