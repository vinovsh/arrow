"""Run against an empty Android emulator with the test APK in the foreground."""
from pathlib import Path
from subprocess import check_output
import re
import time
from xml.etree import ElementTree

out = Path('checks')
out.mkdir(exist_ok=True)


def adb(*args):
    return check_output(['adb', *args], timeout=25)


def dump(name):
    adb('shell', 'uiautomator', 'dump', '/sdcard/flight.xml')
    data = adb('exec-out', 'cat', '/sdcard/flight.xml')
    (out / (name + '.xml')).write_bytes(data)
    (out / (name + '.png')).write_bytes(adb('exec-out', 'screencap', '-p'))
    root = ElementTree.fromstring(data)
    print(name, [(v.get('content-desc'), v.get('text')) for v in root.iter('node')
                 if v.get('content-desc') or v.get('text')], flush=True)
    return root


def bounds(node):
    return list(map(int, re.findall(r'\d+', node.get('bounds'))))


def find(root, query):
    for item in root.iter('node'):
        if any(query in item.get(k, '') for k in ['content-desc', 'text']):
            return item
    raise AssertionError('Missing ' + query)


time.sleep(6)
screen = dump('opening')
find(screen, '4 arrows remaining')
x0, top, width, height = bounds(next(screen.iter('node')))
density = int(re.findall(r'\d+', adb('shell', 'wm', 'density').decode())[-1]) / 160
cell = int((width / density - 32) / 13) * density
y = round((bounds(find(screen, 'Pause'))[3] + bounds(find(screen, 'Restart level'))[1]) / 2 + 24*density)
# Four vertical practice arrows, with x measured from the board centre.
for column in [2, 4, 7, 9]:
    x = round(width / 2 + (column - 5.5) * cell)
    adb('shell', 'input', 'tap', str(x), str(y))
    if column == 2:
        find(dump('after-tap'), '3 arrows remaining')
time.sleep(3)
button = find(dump('solved'), 'Continue')
left, top, right, bottom = bounds(button)
adb('shell', 'input', 'tap', str((left + right)//2), str((top + bottom)//2))
time.sleep(1)
find(dump('second'), '5 arrows remaining')
print('PASS Android 14 launch, first tap, rapid clears, win and next level')
