# Original score generated in code (no licensed music): soft piano-like tones.
# 0-10 s sad (A minor), 10-31 s tension (low drone + heartbeat pulses), 31-48 s warm resolution (C major).
import numpy as np, wave
SR = 44100; DUR = 48.0
out = np.zeros(int(SR * DUR) + SR)
def note(freq, start, length, vol=0.18):
    n = int(length * SR); t = np.arange(n) / SR
    env = np.exp(-t * 2.2) * np.minimum(1, t / 0.01)
    w = (np.sin(2*np.pi*freq*t) + 0.45*np.sin(2*np.pi*2*freq*t)*np.exp(-t*3) + 0.2*np.sin(2*np.pi*3*freq*t)*np.exp(-t*5))
    i = int(start * SR); out[i:i+n] += vol * env * w
def pad(freqs, start, length, vol=0.05):
    n = int(length * SR); t = np.arange(n) / SR
    env = np.minimum(1, t / 1.2) * np.minimum(1, (length - t) / 1.2)
    w = sum(np.sin(2*np.pi*f*t) + 0.3*np.sin(2*np.pi*f*1.003*t) for f in freqs)
    i = int(start * SR); out[i:i+n] += vol * env * w / len(freqs)
hz = lambda m: 440 * 2 ** ((m - 69) / 12)
# sad part: Am F C G arpeggios
prog = [[57,60,64],[53,57,60],[48,52,55],[55,59,62]]
t = 0.3
for bar in range(4):
    ch = prog[bar % 4]
    pad([hz(m - 12) for m in ch], t, 2.5, 0.06)
    for k, m in enumerate([ch[0], ch[1], ch[2], ch[1]]): note(hz(m), t + k * 0.6, 1.6, 0.12)
    t += 2.4
melody = [(76, 0.6), (74, 0.6), (72, 1.2), (71, 0.6), (72, 0.6), (69, 1.8), (72, 0.6), (71, 0.6), (67, 1.8)]
t = 0.9
for m, d in melody: note(hz(m), t, d * 1.6, 0.1); t += d
# tension: low drone + pulses
pad([hz(40), hz(47)], 10.0, 21.5, 0.09)
for k in range(30): note(hz(33), 10.2 + k * 0.7, 0.5, 0.15 if 18.5 < 10.2 + k * 0.7 < 20.5 else 0.08)
# resolution: C G Am F, gentle melody
prog2 = [[48,52,55],[43,47,50],[45,48,52],[41,45,48]]
t = 31.2
for bar in range(7):
    ch = prog2[bar % 4]
    pad([hz(m) for m in ch], t, 2.6, 0.07)
    for k, m in enumerate([ch[0]+12, ch[1]+12, ch[2]+12, ch[1]+12]): note(hz(m), t + k * 0.6, 1.6, 0.1)
    t += 2.4
mel2 = [(72,1.2),(74,0.6),(76,1.2),(79,1.2),(76,0.6),(74,1.2),(72,1.8),(76,1.2),(74,1.2),(72,2.4)]
t = 33.6
for m, d in mel2: note(hz(m), t, d * 1.5, 0.1); t += d
out = out[:int(SR * DUR)]
out *= 0.8 / max(1e-9, np.abs(out).max())
with wave.open('music.wav', 'wb') as f:
    f.setnchannels(1); f.setsampwidth(2); f.setframerate(SR); f.writeframes((out * 32767).astype(np.int16).tobytes())
print('music.wav written')
