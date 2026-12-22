"""Original in-game score and cues. Render from the project root with NumPy, SciPy and ffmpeg."""
from pathlib import Path
import subprocess
import numpy as np
from scipy.signal import butter, sosfilt

OUT = Path('android/app/src/main/res/raw')
OUT.mkdir(parents=True, exist_ok=True)
SR = 32000
TAU = 2*np.pi
rng = np.random.default_rng(42)


def encode(name, signal, rms, bitrate='80k'):
    level = np.sqrt(np.mean(signal**2))
    signal = np.tanh(signal * min(rms/level, .88/max(abs(signal))))
    target = OUT / (name+'.m4a')
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '1',
                    '-i', '-', '-c:a', 'aac', '-b:a', bitrate, '-movflags', '+faststart', str(target)],
                   input=signal.astype('<f4').tobytes(), check=True)
    print(name, target.stat().st_size, round(20*np.log10(np.sqrt(np.mean(signal**2))), 1), 'dBFS')


def clock(seconds):
    return np.arange(round(seconds*SR))/SR


def note(key, length=.9, tone='bell'):
    t = clock(length)
    f = 440*2**((key-69)/12)
    p = t*TAU*f
    release = np.minimum(1, (length-t)/.075)
    if tone == 'pad':
        return (np.sin(p)+.45*np.sin(1.002*p)+.21*np.sin(2*p))*np.sin(np.pi*t/length)**1.65
    if tone == 'bass':
        return (.9*np.sin(p)+.31*np.sin(2*p)+.08*np.sin(3*p))*np.exp(-2.3*t)*(1-np.exp(-t/.018))*release
    pluck = np.sin(p+.45*np.sin(2*p)*np.exp(-20*t))+.16*np.sin(2.005*p)*np.exp(-9*t)
    shimmer = .09*np.sin(3.013*p)*np.exp(-12*t)
    return (pluck+shimmer)*(1-np.exp(-t/.0035))*np.exp(-4.4*t/length)*release


def add(track, sec, voice, gain):
    # Fold sustained notes into the first bar to let the last chord resolve into the loop.
    start = round(sec*SR) % len(track)
    n = min(len(track)-start, len(voice))
    track[start:start+n] += voice[:n]*gain
    if n<len(voice):
        track[:len(voice)-n] += voice[n:]*gain


def air(sec, low, high):
    noise = rng.normal(size=len(clock(sec)))
    return sosfilt(butter(2,[low,high],btype='bandpass',fs=SR,output='sos'),noise)


# Sixteen bars at 80 BPM. Soft mallets, felt bass and a sustained upper voice.
track = np.zeros(SR*48)
bars = [(38,54,57,61,64), (33,52,57,59,61), (35,54,57,62,66), (31,50,55,59,62),
        (38,54,57,61,64), (37,52,57,61,64), (28,52,55,59,62), (33,52,57,59,62),
        (35,54,57,62,66), (30,52,54,57,61), (31,50,55,59,62), (38,54,57,61,64),
        (28,52,55,59,64), (35,54,57,62,66), (31,50,55,59,62), (33,52,57,59,61)]
melody = [(69,73,76),(73,71),(69,66,74),(71,), (66,69),(73,76,81),(79,76),(74,73),
          (74,78),(76,73,69),(71,74,79),(78,), (76,71,67),(69,74),(71,69,67),(64,69)]
for bar, chord in enumerate(bars):
    t0 = bar*3
    add(track,t0,note(chord[0],2.28,'bass'),.32)
    add(track,t0+1.86,note(chord[0]+12,1,'bass'),.14)
    for n in chord[1:]:
        add(track,t0,note(n,3.72,'pad'),.053)
    for j,k in enumerate((1,3,2,4,2,3)):
        add(track,t0+(.015,.385,.77,1.51,1.916,2.64)[j], note(chord[k],1.2),.16 if j%3==0 else .105)
    for i,n in enumerate(melody[bar]):
        t = t0+(.38,1.14,2.26)[i]+(.375 if bar%4==3 else 0)
        add(track,t,note(n,1.64),.205-.021*i)
        add(track,t+.558,note(n,1.1),.036)
    for j in [1,3]:
        add(track,t0+j*.75,air(.105,3800,7700)*np.sin(np.pi*clock(.105)/.105)**2,.013)
track += np.roll(track,round(.377*SR))*.09 + np.roll(track,round(.756*SR))*.043
# De-click at the AAC loop seam.
track[:480] *= np.linspace(0,1,480)
track[-480:] *= np.linspace(1,0,480)
encode('ambient_loop',track,.151,'64k')

# Short rounded transient followed by a gentle breath of air under each flight.
t = clock(.36)
pop = np.sin(TAU*(507*t+7.8*(1-np.exp(-t/.014))))*np.exp(-30*t)*(1-np.exp(-t/.002))
encode('arrow_move',pop+.083*air(.36,650,3600)*np.sin(np.pi*t/.36)**2+.18*note(81,.36),.122)
t = clock(.285)
encode('arrow_blocked',np.sin(TAU*(219*t+6*(1-np.exp(-t/.042))))*np.sin(np.pi*t/.285)**.72*np.exp(-9*t),.145)
encode('ui_click',note(79,.102),.102)


def motif(name, keys, interval, sustain, rms=.115):
    out = np.zeros(round(SR*(interval*(len(keys)-1)+sustain+.04)))
    for i,n in enumerate(keys):
        add(out,interval*i,note(n,sustain),.86**(i*.42))
    encode(name,out,rms)


for name, pitch in zip(['three','five','eight','ten','fifteen'],[69,73,76,78,81]):
    motif('combo_'+name,[pitch,pitch+7],.069,.265,.103)
motif('glint',[86,90,93],.054,.35,.091)
motif('halfway',[74,78,81,85,86],.086,.485)
motif('reward',[81,85,88,93],.092,.62,.097)
motif('level_complete',[62,69,74,78,81,78,81,86],.115,1.06,.144)
