# Original 30 s score generated in code (no licensed music).
# 0-13.5 s tender/sad (A minor), 13.5-20.5 s tension (drone + pulses), 20.5-30 s warm resolution (C major).
import numpy as np, wave
SR = 44100; DUR = 30.0
out = np.zeros(int(SR * (DUR + 3)))
def note(f, s, l, v=0.12):
    n = int(l * SR); t = np.arange(n) / SR; env = np.exp(-t * 2.4) * np.minimum(1, t / 0.008)
    w = np.sin(2*np.pi*f*t) + 0.4*np.sin(4*np.pi*f*t)*np.exp(-t*3) + 0.15*np.sin(6*np.pi*f*t)*np.exp(-t*5)
    i = int(s * SR); out[i:i+n] += v * env * w
def pad(fs, s, l, v=0.05):
    n = int(l * SR); t = np.arange(n) / SR; env = np.minimum(1, t / 1.0) * np.minimum(1, (l - t) / 1.0)
    w = sum(np.sin(2*np.pi*f*t) + 0.3*np.sin(2*np.pi*f*1.004*t) for f in fs) / len(fs)
    i = int(s * SR); out[i:i+n] += v * env * w
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
prog = [[57,60,64],[53,57,60],[48,52,55],[55,59,62]]
t = 0.2
for bar in range(6):
    ch = prog[bar % 4]; pad([hz(m - 12) for m in ch], t, 2.4, 0.06)
    for k, m in enumerate([ch[0], ch[1], ch[2], ch[1]]): note(hz(m), t + k * 0.55, 1.5, 0.1)
    t += 2.2
mel = [(76,.55),(74,.55),(72,1.1),(71,.55),(72,.55),(69,1.65),(72,.55),(71,.55),(67,1.65),(69,1.1),(72,1.1),(71,2.2)]
t = 2.4
for m, d in mel:
    if t > 13.2: break
    note(hz(m), t, d * 1.6, 0.09); t += d
pad([hz(40), hz(47)], 13.5, 7.2, 0.1)
for k in range(14): note(hz(33), 13.7 + k * 0.5, 0.45, 0.16 if k > 7 else 0.09)
prog2 = [[48,52,55],[43,47,50],[45,48,52],[41,45,48]]
t = 20.5
for bar in range(5):
    ch = prog2[bar % 4]; pad([hz(m) for m in ch], t, 2.4, 0.08)
    for k, m in enumerate([ch[0]+12, ch[1]+12, ch[2]+12, ch[1]+12]): note(hz(m), t + k * 0.5, 1.5, 0.1)
    t += 2.0
mel2 = [(72,1.0),(74,.5),(76,1.0),(79,1.0),(76,.5),(74,1.0),(72,1.5),(76,1.0),(74,.5),(72,2.0)]
t = 21.0
for m, d in mel2: note(hz(m), t, d * 1.5, 0.1); t += d
out = out[:int(SR * DUR)]; out *= 0.8 / max(1e-9, np.abs(out).max())
with wave.open('music.wav', 'wb') as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((out * 32767).astype(np.int16).tobytes())
