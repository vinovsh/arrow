"""Black-box test using the signed APK on an empty Android emulator."""
from pathlib import Path
from subprocess import check_output
import json
import os
import re
import time
from xml.etree import ElementTree

out = Path('checks')
out.mkdir(exist_ok=True)
packs = Path('src/atlas/boards')


def adb(*args):
    return check_output(['adb', *args], timeout=35)


def dump(name):
    time.sleep(.35)
    adb('shell', 'rm', '-f', '/sdcard/atlas.xml')
    adb('shell', 'uiautomator', 'dump', '/sdcard/atlas.xml')
    (out / (name + '.png')).write_bytes(adb('exec-out', 'screencap', '-p'))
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


def name_input(screen):
    return next(n for n in screen.iter('node') if n.get('class') == 'android.widget.EditText')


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


def sample_reward(screen, label, name):
    # Only close the SDK activity. Never follow links or touch the ad creative.
    press(screen, label)
    time.sleep(17)  # The native bridge has a 15 second loading timeout.
    def sample_visible():
        activity = adb('shell', 'dumpsys', 'activity', 'activities').decode().splitlines()
        return any('com.google.android.gms.ads.AdActivity' in line and
                   ('topResumedActivity=' in line or 'mResumedActivity' in line) for line in activity)

    if sample_visible():
        time.sleep(30)
        if sample_visible():
            popup = dump(name + '-sample')
            close = next((n for n in popup.iter('node') if n.get('clickable') == 'true' and
                          n.get('content-desc', '').lower() in ('close', 'close ad', 'close video')), None)
            if close is not None:
                x, y, r, b = bounds(close)
                tap((str((x+r)//2), str((y+b)//2)))
                time.sleep(1.5)
            if sample_visible():
                adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
                time.sleep(2)
    result = dump(name + '-return')
    if any(n.get('content-desc') == label for n in result.iter('node')):
        assert find(result, label).get('enabled') == 'true'
        print('UNAVAILABLE or closed without reward. Retry remains enabled:', name, flush=True)
        return result, False
    find(result, 'Puzzle board')
    print('Returned to play after sample:', name, flush=True)
    return result, True


def check_samples():
    # Opt-in test run on a fresh emulator. Refuse every APK with a non-sample unit.
    from zipfile import ZipFile
    with ZipFile('ArrowEscape-3.5.0-test.apk') as package:
        units = set()
        for path in package.namelist():
            if path.endswith('.dex'):
                units.update(re.findall(rb'ca-app-pub-[0-9]+/[0-9]+', package.read(path)))
        if units != {b'ca-app-pub-3940256099942544/5224354917'}:
            raise RuntimeError('Sample ad unit required')
    time.sleep(6)
    press(dump('start'), 'Continue')
    time.sleep(1.5)
    hearts = hints = 0
    for level in range(1, 12):
        board = dump(f'board-{level}')
        find(board, f'Puzzle board, level {level},')
        find(board, 'Hint, 3 left' if level <= 10 else 'Hint, 1 left')
        bad, order = moves(board, level)
        if level == 1:
            for _ in range(3):
                tap(bad)
                time.sleep(.8)
            failed = dump('tutorial-fail')
            for i in range(2):
                board, earned = sample_reward(failed, 'Watch ad for 1 heart', f'heart-{i}')
                if earned:
                    find(board, '1 heart left')
                    find(board, '4 arrows remaining')
                    hearts += 1
                    tap(bad)
                    time.sleep(.8)
                failed = dump(f'heart-offer-{i}')
                find(failed, 'Watch ad for 1 heart')
            press(failed, 'Try again')
            time.sleep(1.5)
        if level == 11:
            press(board, 'Hint, 1 left')
            time.sleep(.5)
            tap(order[0])
            time.sleep(.8)
            board = dump('empty-bulb')
            for i in range(2):
                press(board, 'Hint, 0 left')
                offer = dump(f'bulb-offer-{i}')
                board, earned = sample_reward(offer, 'Watch ad for 2 hints', f'hints-{i}')
                if earned:
                    find(board, 'Hint, 2 left')
                    for left in (2, 1):
                        press(board, f'Hint, {left} left')
                        time.sleep(.5)
                        tap(order[1 + 2 * hints + 2 - left])
                        time.sleep(.75)
                        board = dump(f'bulb-{i}-{left}')
                        find(board, f'Hint, {left-1} left')
                    hints += 1
                else:
                    press(board, 'Keep playing')
                    board = dump(f'no-reward-{i}')
                    find(board, 'Hint, 0 left')
            break
        for point in order:
            tap(point)
        time.sleep(2.9)
        press(dump(f'won-{level}'), 'Next level')
        time.sleep(1.3)
    print('PASS free hint allowances and repeated offers. Sample ads rewarded:',
          hearts, 'heart videos and', hints, 'two-hint videos', flush=True)


if os.environ.get('SAMPLE_REWARDS') == 'true':
    check_samples()
    raise SystemExit(0)


time.sleep(.55)
(out / 'launch.png').write_bytes(adb('exec-out', 'screencap', '-p'))
time.sleep(.62)
(out / 'splash.png').write_bytes(adb('exec-out', 'screencap', '-p'))
time.sleep(3)

# A software GPU can queue several frames before displaying the first reaction.
# Capture bursts on demand, without changing timing or injecting events into the app.
bird_check = os.environ.get('BIRD_CHECK') == 'true'


def capture_gesture(name):
    started = time.monotonic()
    for frame in range(10 if bird_check else 1):
        if frame:
            time.sleep(.075)
        suffix = '-' + str(frame) if frame else ''
        (out / (name + suffix + '.png')).write_bytes(adb('exec-out', 'screencap', '-p'))
    print(name, 'capture duration', round(time.monotonic() - started, 2), flush=True)


# The model must render in the signed application with the accessibility tree usable.
home = dump('home')
bird = find(home, 'Home bird')
x, y, r, b = bounds(bird)
cx, cy = str((x+r)//2), str((y+b)//2)
press(home, 'Home bird')
time.sleep(.24)
capture_gesture('bird-hop')
time.sleep(.65)
adb('shell', 'input tap ' + cx + ' ' + cy + ' && input tap ' + cx + ' ' + cy)
time.sleep(.34)
capture_gesture('bird-spin')
time.sleep(.7)
adb('shell', 'input', 'swipe', cx, cy, cx, cy, '730')
capture_gesture('bird-curious')
log = adb('logcat', '-d', '-s', 'ArrowBird')
assert b'3D mesh ready' in log and b'Using illustrated companion' not in log, log[-1200:]
home = dump('after-gestures')
find(home, 'Level 1')
if bird_check:
    press(home, 'Continue')
    time.sleep(1.5)
    opening = dump('opening')
    press(opening, 'Level bird')
    time.sleep(.2)
    capture_gesture('bird-level')
    checked = dump('after-bird')
    for item in ('4 arrows remaining', '3 hearts left', 'Hint, 3 left', 'Tap the blue arrow to let it out'):
        find(checked, item)
    adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
    time.sleep(2)
    adb('shell', 'input', 'swipe', '430', '1600', '430', '210', '400')
    time.sleep(2)
    (out / 'launcher.png').write_bytes(adb('exec-out', 'screencap', '-p'))
    print('PASS 3D renderer, single tap, two taps, hold, resume controls and unchanged tutorial state')
    raise SystemExit(0)

press(home, 'Player profile, SkyDash, Bird')
profile = dump('profile')
for animal in ('Bird', 'Fox', 'Panda', 'Bunny', 'Lion', 'Dragon', 'Cat', 'Owl'):
    find(profile, animal + ' avatar')
assert b'Use photo' not in (out / 'profile.xml').read_bytes()
press(profile, 'Dragon avatar')
time.sleep(.7)
press(profile, 'Suggest a name')
suggested = dump('suggestion')
field = name_input(suggested)
assert field.get('text') and field.get('text') != 'SkyDash'
adb('shell', 'settings', 'put', 'secure', 'show_ime_with_hard_keyboard', '1')
x1, y1, x2, y2 = bounds(field)
tap((str((x1+x2)//2), str((y1+y2)//2)))
time.sleep(.8)
adb('shell', 'input', 'text', 'Orbit')
time.sleep(.65)
(out / 'typing.png').write_bytes(adb('exec-out', 'screencap', '-p'))
if 'mInputShown=true' in adb('shell', 'dumpsys', 'input_method').decode():
    adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
time.sleep(.4)
profile = dump('edited')
assert name_input(profile).get('text') == 'Orbit'
press(profile, 'Save Profile')
home = dump('named')
find(home, 'Player profile, Orbit, Dragon')
press(home, 'Leaderboard')
league = dump('league')
assert 'offline' not in ElementTree.tostring(league, encoding='unicode').lower()
find(league, 'Edit profile, Orbit, Dragon')
find(league, ', Orbit, 0 points, Dragon')
press(league, 'Edit profile, Orbit, Dragon')
edit = dump('edit-from-league')
find(edit, 'Selected avatar, Dragon')
press(edit, 'Cat avatar')
press(edit, 'Back')
league = dump('cancelled')
find(league, ', Orbit, 0 points, Dragon')
adb('shell', 'input', 'keyevent', 'KEYCODE_BACK')
time.sleep(.5)
press(home, 'Levels')
picker = dump('levels')
find(picker, 'Level 1, current')
find(picker, 'Level 2, locked')
press(picker, 'Level 2, locked')
locked = dump('locked')
find(locked, 'Level 2 is locked')
press(locked, 'Level number')
time.sleep(.7)
adb('shell', 'input', 'text', '4000')
time.sleep(.3)
press(locked, 'Go to level')
locked = dump('no-skip')
find(locked, 'Level 4000 is locked')
press(locked, 'Back')
time.sleep(.6)
press(home, 'Continue')
time.sleep(1)
screen = dump('opening')
assert find(screen, 'Next level').get('enabled') == 'false'
find(screen, '4 arrows remaining')
find(screen, 'Puzzle board, level 1, Tutorial')
find(screen, 'Tap the blue arrow to let it out')
find(screen, '3 hearts left')
find(screen, 'Hint, 3 left')
press(screen, 'Level bird')
time.sleep(.24)
(out / 'bird-level.png').write_bytes(adb('exec-out', 'screencap', '-p'))
screen = dump('after-bird')
for item in ('4 arrows remaining', '3 hearts left', 'Hint, 3 left', 'Tap the blue arrow to let it out'):
    find(screen, item)
bad, solution = moves(screen, 1)
tap(bad)
time.sleep(.26)
(out / 'bird-shock.png').write_bytes(adb('exec-out', 'screencap', '-p'))
screen = dump('collision')
find(screen, '2 hearts left')
find(screen, '4 arrows remaining')
press(screen, 'Check route')
tap(bad)
screen = dump('ruler')
find(screen, '2 hearts left')
# Tutorial guidance is free. The third arrow lets the player practice with the bulb.
tap(solution[0])
screen = dump('after-tap')
find(screen, '3 arrows remaining')
find(screen, 'Now the way is clear')
tap(solution[1])
screen = dump('unguided')
find(screen, 'Which arrow has a clear path?')
press(screen, 'Hint, 3 left')
hinted = dump('hint')
find(hinted, 'Hint, 2 left')
tap(solution[2])
screen = dump('streak')
find(screen, 'Combo 3')
tap(solution[3])
time.sleep(.98)
(out / 'celebration.png').write_bytes(adb('exec-out', 'screencap', '-p'))
time.sleep(1.8)
screen = dump('solved')
find(screen, 'Level Completed!')
find(screen, '2 of 3 stars')
find(screen, 'Time')
find(screen, 'Moves')
find(screen, 'Best combo')
find(screen, '5')
find(screen, '4 arrows')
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
# Use the actual unlocked path, with no test-only campaign bypass.
press(screen, 'All levels')
picker = dump('progress')
find(picker, 'Level 1, 2 of 3 stars')
find(picker, 'Level 2, current')
find(picker, 'Level 3, locked')
press(picker, 'Play Level 2')
for level in range(2, 6):
    time.sleep(1)
    active = dump('playing-' + str(level))
    find(active, 'Puzzle board, level ' + str(level) + ',')
    _, order = moves(active, level)
    find(active, 'Hint, 3 left')
    if level == 2:
        adb('shell', 'dumpsys', 'gfxinfo', 'com.arrowescape', 'reset')
    for count, point in enumerate(order, 1):
        tap(point)
        if level == 2 and count == 5:
            find(dump('five-combo'), 'Combo 5')
    if level == 2:
        frames = adb('shell', 'dumpsys', 'gfxinfo', 'com.arrowescape', 'framestats')
        (out / 'rapid-exits.txt').write_bytes(frames)
        print('Emulator rendering stats', [s for s in frames.decode().splitlines()
              if 'frames rendered' in s or 'percentile' in s][:6], flush=True)
    time.sleep(2.7)
    won = dump('clear-' + str(level))
    find(won, '3 of 3 stars')
    if level == 2:
        find(won, 'Legendary streak')
    press(won, 'Next level')
time.sleep(1)
screen = dump('level-6')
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
# Show and dismiss the offer twice at zero without requesting any video.
_, order = moves(screen, 6)
for index in range(3):
    press(screen, 'Hint, 3 left')
    time.sleep(.5)
    tap(order[index])
    time.sleep(.4)
screen = dump('used-hints')
find(screen, '69 arrows remaining')
for attempt in range(2):
    press(screen, 'Hint, 0 left')
    offer = dump('offer-' + str(attempt))
    find(offer, 'Watch ad for 2 hints')
    press(offer, 'Keep playing')
    time.sleep(.5)
press(screen, 'Zoom in')
zoomed = dump('zoomed-heart')
find(zoomed, 'Reset zoom')
left, top, right, bottom = bounds(find(zoomed, 'Puzzle board'))
x, y = (left+right)//2, (top+bottom)//2
adb('shell', 'input', 'swipe', str(x), str(y), str(left+55), str(top+55), '300')
panned = dump('panned-heart')
find(panned, '69 arrows remaining')
find(panned, '3 hearts left')
press(panned, 'Reset zoom')
screen = dump('fitted-heart')
find(screen, 'Zoom in')
press(screen, 'Home')
home = dump('continue-6')
find(home, 'Level 6')
press(home, 'Levels')
picker = dump('five-cleared')
find(picker, 'Level 6, current')
find(picker, 'Level 7, locked')
adb('shell', 'am', 'force-stop', 'com.arrowescape')
adb('shell', 'am', 'start', '-W', '-n', 'com.arrowescape/.MainActivity')
time.sleep(4)
home = dump('restored-profile')
find(home, 'Player profile, Orbit, Dragon')
find(home, 'Level 6')
press(home, 'Continue')
time.sleep(1)
screen = dump('resumed')
find(screen, 'Puzzle board, level 6,')
find(screen, '69 arrows remaining')
find(screen, 'Hint, 0 left')
adb('shell', 'input', 'keyevent', 'KEYCODE_HOME')
time.sleep(.8)
adb('shell', 'input', 'swipe', '400', '1640', '400', '320', '310')
time.sleep(.85)
(out / 'launcher.png').write_bytes(adb('exec-out', 'screencap', '-p'))
adb('shell', 'am', 'start', '-W', '-n', 'com.arrowescape/.MainActivity')
time.sleep(.9)
screen = dump('foreground')
find(screen, '69 arrows remaining')
press(screen, 'Settings')
panel = dump('preferences')
press(panel, 'Midnight board')
time.sleep(.4)
press(panel, 'Resume')
dark = dump('midnight')
find(dark, '69 arrows remaining')
find(dark, 'Level bird')
press(dark, 'Settings')
time.sleep(.6)
press(panel, 'Restart level')
confirm = dump('confirm')
press(confirm, 'Restart')
fresh = dump('new-run')
find(fresh, '72 arrows remaining')
find(fresh, 'Hint, 3 left')
# Repeat on a compact 360x720 dp viewport. Keep the original trace for comparison.
adb('shell', 'am', 'force-stop', 'com.arrowescape')
try:
    adb('shell', 'wm', 'size', '720x1440')
    adb('shell', 'wm', 'density', '320')
    time.sleep(1.5)
    adb('shell', 'am', 'start', '-W', '-n', 'com.arrowescape/.MainActivity')
    time.sleep(4)
    adb('shell', 'settings', 'put', 'global', 'transition_animation_scale', '0')
    time.sleep(.7)
    home = dump('compact-home')
    press(home, 'Continue')
    time.sleep(1)
    compact = dump('compact')
    find(compact, '72 arrows remaining')
    _, order = moves(compact, 6)
    adb('shell', 'dumpsys', 'gfxinfo', 'com.arrowescape', 'reset')
    for point in order[:25]:
        tap(point)
    time.sleep(.95)
    frames = adb('shell', 'dumpsys', 'gfxinfo', 'com.arrowescape', 'framestats')
    (out / 'heart-rapid.txt').write_bytes(frames)
    compact = dump('compact-heart')
    find(compact, '47 arrows remaining')
    find(compact, '3 hearts left')
    find(compact, 'Combo 25')
    print('PASS compact Android viewport, 25 rapid heart exits, no unintended collisions')
finally:
    adb('shell', 'settings', 'put', 'global', 'transition_animation_scale', '1')
    adb('shell', 'wm', 'size', 'reset')
    adb('shell', 'wm', 'density', 'reset')
log = adb('logcat', '-d', '-s', 'ArrowBird')
assert b'Using illustrated companion' not in log, log[-1200:]
print('PASS launch, 3D bird, gestures, avatar, profile, standings, four-arrow tutorial, repeated hint offers, level locks, five sequential solves, reactions, combo, stars, audio preferences, foreground, collision, ruler, hint, win, next, hold, settings, search, retry, offers, zoom, pan, cold resume, night mode and restart')
