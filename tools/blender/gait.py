# 걸음 사이클 계산 (제자리 걷기: 몸은 그대로, 바닥에 디딘 발이 뒤로 미끄러짐 = 러닝머신 방식)
import math


def smooth(t):
    t = max(0.0, min(1.0, t))
    return t * t * (3 - 2 * t)


def leg_cycle(u, beta, sweep, lift, y0, x0=0.0, front=False, peak=0.4):
    """u: 이 다리 위상(0=발 디딤). 반환 (발 이동(x,y,z), 발 각도, 발가락 각도)
    stance: 발볼이 바닥에서 앞(-y)→뒤(+y)로. swing: 들어 올려 앞으로."""
    u %= 1.0
    if u < beta:
        s = u / beta
        y = y0 + sweep * (s - 0.5)
        z = 0.0
        late = smooth((s - 0.65) / 0.35)
        foot = (22 if front else 28) * late       # 발뒤꿈치(손목·발목)가 들림
        toe = 0.0
        if s < 0.12:                              # 디딜 때 살짝 앞꿈치부터
            foot += (-6 if front else -4) * (1 - s / 0.12)
    else:
        s = (u - beta) / (1 - beta)
        e = smooth(s)
        y = y0 + sweep * (0.5 - e)
        sp = s ** 0.8 if s < peak else s
        z = lift * math.sin(math.pi * min(1.0, sp))
        z = max(0.0, z)
        # 앞발: 들 때 손목을 크게 접고, 디디기 전 쭉 폄 / 뒷발: 발목을 접었다 폄
        flex = math.sin(math.pi * min(1.0, s * 1.25)) if s < 0.8 else 0.0
        if front:
            foot = 22 * (1 - smooth(s / 0.25)) + 75 * flex - 8 * smooth((s - 0.7) / 0.3)
            toe = 35 * flex
        else:
            foot = 28 * (1 - smooth(s / 0.3)) + 30 * flex - 6 * smooth((s - 0.7) / 0.3)
            toe = 25 * flex
    return (x0, y, z), foot, toe


def make_fn(N, stride, beta, phases, lifts, base, body):
    """phases: {'HL':0,...}, base: {'HL':(x,y)}, body(t, out) 가 몸·머리·꼬리를 채움"""
    sweep = stride * beta

    def fn(f, out):
        t = (f % N) / N
        for k, ph in phases.items():
            x0, y0 = base[k]
            pos, foot, toe = leg_cycle(t - ph, beta, sweep, lifts[k], y0, x0, front=k[0] == 'F')
            out[k] = pos
            out[k + '_foot'] = (foot,)
            out[k + '_toe'] = (toe,)
        body(t, out)
    return fn
