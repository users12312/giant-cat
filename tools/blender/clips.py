# 모든 클립 모음 (이름 = glTF 동작 이름)
import clips_a, clips_b, clips_c, clips_house, clips_climb
import rig_def as _RD
ALL = {c['name']: c for c in clips_a.CLIPS + clips_b.CLIPS + clips_c.CLIPS + clips_house.CLIPS + clips_climb.CLIPS}
# 모델별 클립 바꿔치기(왕냥만 rig_def_king.CLIP_OVERRIDE 로): 이름이 같은 클립을 통째로 교체
for _n, _c in getattr(_RD, 'CLIP_OVERRIDE', {}).items():
    ALL[_n] = dict(_c, name=_n)
